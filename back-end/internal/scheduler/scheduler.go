package scheduler

import (
	"context"
	"errors"
	"log/slog"
	"math/rand"
	"railhunter/internal/safe"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"

	"railhunter/internal/botswitch"
	"railhunter/internal/model"
	"railhunter/internal/repository"
	executionservice "railhunter/internal/service/execution_service"
	"railhunter/internal/worker"
	"railhunter/pkg/jalali"
)

type Scheduler struct {
	logger *slog.Logger

	targetRepository repository.TargetRepository
	workerPool       *worker.Pool
	registry         *Registry

	interval time.Duration
	wg       sync.WaitGroup

	// capacity returns how many search jobs may run at once; nil = no limit.
	capacity func(ctx context.Context) (int, error)

	// reservationBusy reports targets whose reservation continues outside the worker pool.
	reservationBusy func(uuid.UUID) bool

	// onExpired is called after a target was stopped because its search
	// window is over (optional).
	onExpired func(target model.Target)

	// gate tells whether the bot may work now (shutdown timer); nil = always.
	gate       func() bool
	onShutdown func()
	wasOff     bool

	backoff int // 1 = normal; doubles (up to maxBackoff) while the site refuses us

	mu      sync.RWMutex
	started bool
	stopped bool
}

func New(
	logger *slog.Logger,
	targetRepository repository.TargetRepository,
	workerPool *worker.Pool,
	interval time.Duration,
) *Scheduler {
	if interval <= 0 {
		interval = 10 * time.Second
	}

	return &Scheduler{
		logger:           logger,
		targetRepository: targetRepository,
		workerPool:       workerPool,
		registry:         NewRegistry(),
		interval:         interval,
	}
}

// SetCapacity limits the running jobs to what fn returns (the number of free
// Raja accounts). Call it before Start.
func (s *Scheduler) SetCapacity(fn func(ctx context.Context) (int, error)) {
	s.capacity = fn
}

// SetReservationCheck prevents a target from being searched again while its
// detached reservation is waiting for captcha/payment, without consuming a worker.
func (s *Scheduler) SetReservationCheck(fn func(uuid.UUID) bool) {
	s.reservationBusy = fn
}

// OnExpired registers a callback for targets whose search window is over.
// Call it before Start.
func (s *Scheduler) OnExpired(fn func(target model.Target)) {
	s.onExpired = fn
}

// SetGate connects the bot-wide shutdown timer. While gate() is false no job
// is planned. onShutdown (optional) runs once each time the bot turns off.
// Call it before Start.
func (s *Scheduler) SetGate(gate func() bool, onShutdown func()) {
	s.gate = gate
	s.onShutdown = onShutdown
}

func (s *Scheduler) Start(ctx context.Context) {
	s.mu.Lock()
	if s.started {
		s.mu.Unlock()
		return
	}
	s.started = true
	s.mu.Unlock()

	s.wg.Add(1)
	go s.run(ctx)
}

func (s *Scheduler) Ready() bool {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.started && !s.stopped
}

func (s *Scheduler) Wait() {
	s.wg.Wait()
}

func (s *Scheduler) run(ctx context.Context) {
	defer s.wg.Done()
	defer func() {
		s.mu.Lock()
		s.stopped = true
		s.mu.Unlock()
	}()

	completionCtx, cancel := context.WithCancel(ctx)
	defer cancel()

	s.wg.Add(1)
	go func() {
		defer s.wg.Done()
		s.consumeCompletions(completionCtx)
	}()

	timer := time.NewTimer(0)
	defer timer.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-timer.C:
			s.safeScan(ctx)
			timer.Reset(s.nextDelay())
		}
	}
}

// maxBackoff caps how many times longer than the base interval the scheduler waits after blocks.
const maxBackoff = 8

// nextDelay is the base interval with ±25% random jitter (no fixed rhythm), stretched while
// the site keeps refusing us (see noteResult).
func (s *Scheduler) nextDelay() time.Duration {
	s.mu.RLock()
	factor := s.backoff
	s.mu.RUnlock()
	if factor < 1 {
		factor = 1
	}
	base := float64(s.interval) * float64(factor)
	return time.Duration(base * (0.75 + rand.Float64()*0.5))
}

// noteResult slows the scheduler down when the site refuses requests (403/429/blocked/too many)
// and speeds it up again step by step after successful runs.
func (s *Scheduler) noteResult(err error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.backoff < 1 {
		s.backoff = 1
	}
	if err != nil && looksBlocked(err) {
		if s.backoff < maxBackoff {
			s.backoff *= 2
			s.logger.Warn("site seems to refuse requests, slowing down", "factor", s.backoff)
		}
		return
	}
	if err == nil && s.backoff > 1 {
		s.backoff /= 2
	}
}

func looksBlocked(err error) bool {
	msg := strings.ToLower(err.Error())
	for _, k := range []string{"429", "403", "too many requests", "access denied", "forbidden", "blocked"} {
		if strings.Contains(msg, k) {
			return true
		}
	}
	return false
}

// safeScan keeps the scheduler loop alive when one scan panics.
func (s *Scheduler) safeScan(ctx context.Context) {
	defer safe.Recover(s.logger, "scheduler scan")
	s.scan(ctx)
}

func (s *Scheduler) scan(ctx context.Context) {

	if s.gate != nil {
		if !s.gate() {
			if !s.wasOff {
				s.wasOff = true
				s.logger.Warn("bot shutdown time reached, no new jobs are planned")
				if s.onShutdown != nil {
					s.onShutdown()
				}
			}
			return
		}
		if s.wasOff {
			s.wasOff = false
			s.logger.Info("bot is switched on again")
		}
	}

	now := time.Now()

	// Targets planned for a start time become active when it comes.
	if _, err := s.targetRepository.ActivateScheduled(ctx, now); err != nil {
		s.logger.Error("failed to activate scheduled targets", "error", err)
	}

	targets, err := s.targetRepository.ListActive(ctx)
	if err != nil {
		s.logger.Error("failed to load active targets", "error", err)
		return
	}

	free := int(^uint(0) >> 1)
	if s.capacity != nil {
		limit, err := s.capacity(ctx)
		if err != nil {
			s.logger.Error("failed to read the number of Raja accounts", "error", err)
			return
		}
		free = limit - s.registry.Running()
	}

	// The target that waited longest goes first.
	sort.SliceStable(targets, func(i, j int) bool {
		return s.registry.LastStart(targets[i].ID).Before(s.registry.LastStart(targets[j].ID))
	})

	for _, target := range targets {
		if ctx.Err() != nil {
			return
		}

		if s.reservationBusy != nil && s.reservationBusy(target.ID) {
			continue
		}

		// The last moment of the search window has passed: stop the target.
		if !target.SearchTo.After(now) {
			s.expire(ctx, target)
			continue
		}

		if free <= 0 {
			continue
		}

		dates := searchDates(target, now)
		if len(dates) == 0 {
			continue
		}

		// One execution per target at a time; its dates take turns.
		if !s.registry.TryStart(target.ID) {
			continue
		}

		searchDate := dates[s.registry.DateIndex(target.ID, len(dates))]

		job := s.workerPool.NewJob(target.ID, searchDate)
		if err := s.workerPool.Submit(job); err != nil {
			s.registry.Finish(target.ID)
			if errors.Is(err, worker.ErrQueueFull) {
				// Queue is full, continue on the next tick.
				return
			}
			s.logger.Error(
				"failed to submit execution job",
				"target_id", target.ID,
				"search_date", searchDate.Format("2006-01-02"),
				"error", err,
			)
			continue
		}

		s.registry.AdvanceDate(target.ID)
		free--
	}
}

// expire stops a target whose search window is over.
func (s *Scheduler) expire(ctx context.Context, target model.Target) {
	if err := s.targetRepository.UpdateStatus(ctx, target.ID, model.TargetStopped); err != nil {
		s.logger.Error("failed to stop expired target", "target_id", target.ID, "error", err)
		return
	}

	s.logger.Info("target search window is over, target stopped", "target_id", target.ID)

	if s.onExpired != nil {
		s.onExpired(target)
	}
}

// searchDates lists the travel days of the target that are still worth
// searching at the given moment, oldest first: the days of the window
// [SearchFrom, SearchTo] from "now" on.
func searchDates(target model.Target, now time.Time) []time.Time {
	from := target.SearchFrom
	if from.Before(now) {
		from = now
	}

	last := startOfDay(target.SearchTo)

	var dates []time.Time
	for day := startOfDay(from); !day.After(last); day = startOfDay(day.AddDate(0, 0, 1)) {
		dates = append(dates, day)
	}

	return dates
}

func (s *Scheduler) consumeCompletions(ctx context.Context) {
	completions := s.workerPool.Completions()

	for {
		select {
		case <-ctx.Done():
			return
		case completion := <-completions:
			s.handleCompletion(completion)
		}
	}
}

func (s *Scheduler) handleCompletion(completion worker.Completion) {
	defer safe.Recover(s.logger, "scheduler completion")
	// The target must be freed even if logging below fails.
	defer s.registry.Finish(completion.Job.TargetID)

	if errors.Is(completion.Err, botswitch.ErrBotStopped) {
		return
	}
	if completion.Err == nil || !isBenign(completion.Err) {
		s.noteResult(completion.Err)
	}

	if completion.Err != nil && !isBenign(completion.Err) &&
		!errors.Is(completion.Err, repository.ErrNoAvailableAccount) {
		s.logger.Error(
			"target execution failed",
			"target_id", completion.Job.TargetID,
			"job_id", completion.Job.ID,
			"search_date", completion.Job.SearchDate.Format("2006-01-02"),
			"error", completion.Err,
		)
	}
}

// isBenign tells errors that only mean "the target changed while the job
// waited" (paused, resumed, edited, deleted): they are not failures, so they
// are not logged as errors.
func isBenign(err error) bool {
	return errors.Is(err, context.Canceled) ||
		errors.Is(err, executionservice.ErrTargetInactive) ||
		errors.Is(err, executionservice.ErrDateOutsideTarget) ||
		errors.Is(err, executionservice.ErrSearchWindowOver)
}

func startOfDay(value time.Time) time.Time {
	return jalali.StartOfDay(value)
}
