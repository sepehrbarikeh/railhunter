package worker

import (
	"context"
	"errors"
	"log/slog"
	"sync"
	"time"

	"github.com/google/uuid"
	"railhunter/internal/metrics"
)

var ErrPoolClosed = errors.New("worker pool is closed")

var ErrPoolNotStarted = errors.New("worker pool is not started")

var ErrQueueFull = errors.New("worker queue is full")

type Pool struct {
	logger  *slog.Logger
	handler JobHandler
	limiter *Limiter

	jobs        chan Job
	completions chan Completion

	workers int
	metrics *metrics.Metrics

	ctx    context.Context
	cancel context.CancelFunc

	wg sync.WaitGroup

	mu      sync.RWMutex
	closed  bool
	started bool
}

func NewPool(
	logger *slog.Logger,
	workers int,
	queueSize int,
	handler JobHandler,
	limiter *Limiter,
	metrics *metrics.Metrics,
) *Pool {
	if workers <= 0 {
		workers = 1
	}

	if queueSize <= 0 {
		queueSize = workers
	}

	return &Pool{
		logger:      logger,
		handler:     handler,
		limiter:     limiter,
		jobs:        make(chan Job, queueSize),
		completions: make(chan Completion, queueSize),
		workers:     workers,
		metrics:     metrics,
	}
}

func (p *Pool) Ready() bool {
	p.mu.RLock()
	defer p.mu.RUnlock()
	return p.started && !p.closed
}

func (p *Pool) Start(ctx context.Context) {
	p.mu.Lock()
	defer p.mu.Unlock()

	if p.started || p.closed {
		return
	}

	p.ctx, p.cancel = context.WithCancel(ctx)
	p.started = true

	for i := 0; i < p.workers; i++ {
		w := NewWorker(
			i+1,
			p.logger,
			p.handler,
			p.limiter,
			p.completions,
			p.metrics,
		)

		p.wg.Add(1)
		go w.Run(p.ctx, p.jobs, &p.wg)
	}
}

func (p *Pool) Submit(job Job) error {
	p.mu.RLock()
	defer p.mu.RUnlock()

	if p.closed {
		return ErrPoolClosed
	}

	if !p.started || p.ctx == nil {
		return ErrPoolNotStarted
	}

	select {
	case p.jobs <- job:
		if p.metrics != nil {
			p.metrics.WorkerQueueSize.Inc()
		}
		return nil
	default:
		// Never block while holding the read lock: the scheduler retries
		// on its next tick, and the registry prevents duplicates.
		return ErrQueueFull
	}
}

func (p *Pool) Completions() <-chan Completion {
	return p.completions
}

func (p *Pool) NewJob(targetID uuid.UUID, searchDate time.Time) Job {
	return Job{
		ID:         uuid.New(),
		TargetID:   targetID,
		SearchDate: searchDate,
	}
}

// Shutdown stops accepting new jobs, drains queued jobs, and waits for
// running jobs to finish. If the supplied context expires, running workers
// are cancelled and Shutdown returns the context error.
func (p *Pool) Shutdown(ctx context.Context) error {
	p.mu.Lock()

	if p.closed {
		p.mu.Unlock()
		return nil
	}

	p.closed = true
	cancel := p.cancel
	started := p.started

	if started {
		close(p.jobs)
	}

	p.mu.Unlock()

	if !started {
		return nil
	}

	done := make(chan struct{})
	go func() {
		p.wg.Wait()
		close(done)
	}()

	for {
		select {
		case <-done:
			if cancel != nil {
				cancel()
			}
			return nil

		case <-p.completions:
			// The scheduler has already stopped consuming completions. Drain
			// them so workers can finish without blocking during graceful shutdown.

		case <-ctx.Done():
			if cancel != nil {
				cancel()
			}
			<-done
			return ctx.Err()
		}
	}
}
