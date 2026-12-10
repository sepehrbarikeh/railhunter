package executionservice

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"railhunter/internal/safe"
	"strings"
	"sync"
	"time"

	"railhunter/internal/botswitch"
	"railhunter/internal/handoff"
	"railhunter/internal/metrics"
	"railhunter/internal/model"
	"railhunter/internal/proxy"
	"railhunter/internal/raja"
	"railhunter/internal/repository"
	"railhunter/internal/service/notification"
	reservationservice "railhunter/internal/service/reservation_service"
	"railhunter/internal/service/sms"

	"railhunter/pkg/jalali"

	"github.com/google/uuid"
)

type ExecutionService struct {
	logger *slog.Logger

	targetRepository    repository.TargetRepository
	companyRepository   repository.CompanyRepository
	passengerRepository repository.TargetPassengerRepository
	accountService      AccountService
	proxyPool           *proxy.Pool
	rajaProvider        raja.Provider
	reservationService  *reservationservice.ReservationService
	metrics             *metrics.Metrics
	handoffs            *handoff.Store
	notifications       *notification.Service

	// SMS (optional): text message to the target owner's phone.
	sms          *sms.Service
	users        repository.UserRepository
	captchaSMS   sync.Map // target ID -> time of the last "captcha waiting" SMS
	running      sync.Map // target ID -> context.CancelFunc for the search phase
	reservations sync.Map // target ID -> *runningExecution for detached reservations

	// gate tells whether the bot may work (shutdown timer); nil = always.
	gate func() bool

	smsPatternReserved string
	smsPatternCaptcha  string
}

type runningExecution struct {
	cancel context.CancelFunc
}

// SetSMS enables text messages to the owner of a target (captcha waiting,
// ticket reserved). A nil service leaves SMS off.
func (s *ExecutionService) SetSMS(svc *sms.Service, users repository.UserRepository) {
	s.sms, s.users = svc, users
}

// SetSMSPatterns sets the Melipayamak pattern codes (الگو) of the two texts.
// An empty code switches that text off.
func (s *ExecutionService) SetSMSPatterns(reserved, captcha string) {
	s.smsPatternReserved, s.smsPatternCaptcha = strings.TrimSpace(reserved), strings.TrimSpace(captcha)
}

// SetGate connects the bot-wide shutdown timer: a job that has not started
// yet is dropped while the gate is closed.
func (s *ExecutionService) SetGate(gate func() bool) { s.gate = gate }

type AccountService interface {
	Claim(ctx context.Context) (*model.RajaAccount, error)
	Release(ctx context.Context, accountID uuid.UUID) error
}

func NewExecutionService(
	logger *slog.Logger,
	targetRepository repository.TargetRepository,
	companyRepository repository.CompanyRepository,
	passengerRepository repository.TargetPassengerRepository,
	accountService AccountService,
	proxyPool *proxy.Pool,
	rajaProvider raja.Provider,
	reservationService *reservationservice.ReservationService,
	metrics *metrics.Metrics,
	notifications *notification.Service,
	handoffs *handoff.Store,
) *ExecutionService {
	return &ExecutionService{
		logger:              logger,
		targetRepository:    targetRepository,
		companyRepository:   companyRepository,
		passengerRepository: passengerRepository,
		accountService:      accountService,
		proxyPool:           proxyPool,
		rajaProvider:        rajaProvider,
		reservationService:  reservationService,
		metrics:             metrics,
		handoffs:            handoffs,
		notifications:       notifications,
	}
}

func (s *ExecutionService) CancelTarget(targetID uuid.UUID) {
	if value, ok := s.running.Load(targetID); ok {
		if entry, ok := value.(*runningExecution); ok {
			entry.cancel()
		}
	}
	if value, ok := s.reservations.Load(targetID); ok {
		if entry, ok := value.(*runningExecution); ok {
			entry.cancel()
		}
	}
}

// IsReserving reports whether a detached reservation is still in progress.
func (s *ExecutionService) IsReserving(targetID uuid.UUID) bool {
	_, ok := s.reservations.Load(targetID)
	return ok
}

func (s *ExecutionService) Execute(ctx context.Context, targetID uuid.UUID, searchDate time.Time) (*raja.ExecutionResult, error) {
	ctx, cancel := context.WithCancel(ctx)
	entry := &runningExecution{cancel: cancel}

	s.running.Store(targetID, entry)
	transferred := false
	var account *model.RajaAccount
	var selectedProxy *proxy.Proxy
	var session *raja.Session

	cleanup := func() {
		if session != nil {
			if closeErr := session.Close(); closeErr != nil {
				s.logger.Error("failed to close Raja session", "target_id", targetID, "error", closeErr)
			}
		}
		if account != nil {
			if releaseErr := s.accountService.Release(context.Background(), account.ID); releaseErr != nil {
				s.logger.Error("failed to release Raja account", "account_id", account.ID, "target_id", targetID, "error", releaseErr)
			}
		}
	}
	defer func() {
		s.running.CompareAndDelete(targetID, entry)
		if !transferred {
			cancel()
			cleanup()
		}
	}()

	started := time.Now()
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	if s.gate != nil && !s.gate() {
		return nil, botswitch.ErrBotStopped
	}

	var executionStatus = "error"
	defer func() {
		if s.metrics != nil {
			s.metrics.ExecutionDuration.Observe(time.Since(started).Seconds())
			s.metrics.ExecutionTotal.WithLabelValues(executionStatus).Inc()
		}
	}()

	target, err := s.targetRepository.GetByID(ctx, targetID)
	if err != nil {
		return nil, fmt.Errorf("get target: %w", err)
	}

	if target.Status != model.TargetActive {
		return nil, fmt.Errorf("%w: %s", ErrTargetInactive, target.ID)
	}

	date := startOfDay(searchDate)
	from := startOfDay(target.SearchFrom)
	to := startOfDay(target.SearchTo)

	if date.Before(from) || date.After(to) {
		return nil, ErrDateOutsideTarget
	}

	// Nothing left to search once the last moment of the window has passed.
	if !target.SearchTo.After(time.Now()) {
		return nil, ErrSearchWindowOver
	}

	passengers, err := s.passengerRepository.ListByTargetID(ctx, target.ID)
	if err != nil {
		return nil, fmt.Errorf("get target passengers: %w", err)
	}

	if len(passengers) != target.PassengerCount {
		return nil, fmt.Errorf("%w: target=%s actual=%d expected=%d", ErrPassengerCountMatch, target.ID, len(passengers), target.PassengerCount)
	}

	companies, err := s.companyRepository.GetByTargetID(ctx, target.ID)
	if err != nil {
		return nil, fmt.Errorf("get target companies: %w", err)
	}

	companyNames := make(map[string]struct{}, len(companies))
	for _, company := range companies {
		companyNames[company.Name] = struct{}{}
	}

	account, err = s.accountService.Claim(ctx)
	if err != nil {
		return nil, fmt.Errorf("claim Raja account: %w", err)
	}

	if s.proxyPool == nil {
		return nil, proxy.ErrNoProxyConfigured
	}
	selectedProxy, err = s.proxyPool.Acquire(ctx)
	if err != nil {
		return nil, fmt.Errorf("acquire proxy: %w", err)
	}

	var proxyConfig *raja.ProxyConfig
	if selectedProxy != nil {
		proxyConfig = &raja.ProxyConfig{
			Server:   selectedProxy.Server(),
			Username: selectedProxy.Username,
			Password: selectedProxy.Password,
		}
	}

	session, err = s.rajaProvider.NewSession(
		ctx,
		rajaAccount(account),
		proxyConfig,
	)
	if err != nil {
		return nil, fmt.Errorf("create Raja session: %w", err)
	}

	filter := raja.TrainFilter{
		MaxPrice:        target.MaxPrice,
		CompanyNames:    companyNames,
		FilterByCompany: len(companies) > 0,
		WagonTypes:      target.WagonTypes,
		Date:            date,
		DepartFrom:      target.SearchFrom,
		DepartTo:        target.SearchTo,
	}

	execution := raja.NewExecution(
		target,
		mapPassengers(passengers, target.PassengerType),
		session,
		filter,
		date,
	)

	s.logger.Info(
		"execution started",
		"target_id", target.ID,
		"search_date", date.Format("2006-01-02"),
	)

	if err := execution.Login(ctx, s.logger); err != nil {
		return nil, err
	}

	searchStarted := time.Now()
	result, err := execution.Search(ctx, s.logger)
	searchDuration := time.Since(searchStarted).Seconds()
	if err != nil {
		if s.metrics != nil {
			s.metrics.SearchDuration.Observe(searchDuration)
			s.metrics.SearchTotal.WithLabelValues("error").Inc()
		}
		return nil, fmt.Errorf("execute search: %w", err)
	}
	if s.metrics != nil {
		s.metrics.SearchDuration.Observe(searchDuration)
		s.metrics.SearchTotal.WithLabelValues("success").Inc()
	}

	if result.Train == nil {
		result.Status = raja.ExecutionStatusNoTrain

		if s.metrics != nil {
			s.metrics.TrainNotFoundTotal.Inc()
		}

		s.logger.Info(
			"no matching train found",
			"target_id", target.ID,
			"search_date", date.Format("2006-01-02"),
		)
		executionStatus = "no_train"
		return result, nil
	}

	if s.metrics != nil {
		s.metrics.TrainFoundTotal.Inc()
	}

	s.logger.Info(
		"matching train found",
		"target_id", target.ID,
		"search_date", date.Format("2006-01-02"),
		"train_number", result.Train.TrainNumber,
	)

	if s.reservationService == nil {
		return result, nil
	}

	reservationCtx, reservationCancel := context.WithCancel(ctx)
	reservationEntry := &runningExecution{cancel: reservationCancel}
	s.reservations.Store(target.ID, reservationEntry)
	transferred = true
	executionStatus = "reservation_started"

	go func() {
		defer safe.Recover(s.logger, "reservation")
		defer s.reservations.CompareAndDelete(target.ID, reservationEntry)
		defer reservationCancel()
		defer cancel()
		defer cleanup()
		s.runReservation(reservationCtx, target, passengers, session, result.Train, date)
	}()

	return result, nil
}

// runReservation owns the session/account/proxy after Execute has returned.
// Waiting for a human captcha answer must never occupy a search worker.
func (s *ExecutionService) runReservation(
	ctx context.Context,
	target *model.Target,
	passengers []model.TargetPassenger,
	session *raja.Session,
	train *raja.Train,
	date time.Time,
) {
	reservationStarted := time.Now()
	reservationResult, err := s.reservationService.Reserve(
		ctx,
		session,
		target,
		mapPassengers(passengers, target.PassengerType),
		train,
		raja.ReserveHooks{
			OnCaptcha: func(string) {
				if ctx.Err() != nil {
					return
				}
				if last, ok := s.captchaSMS.Load(target.ID); ok && recentTime(last, 3*time.Minute) {
					return
				}
				s.captchaSMS.Store(target.ID, time.Now())
				// Pattern: «برای مسیر {0} به شهر {1} بلیت پیدا شد و کپچا منتظر شماست…»
				s.sendPatternSMS(target.UserID, s.smsPatternCaptcha, target.OriginName, target.DestinationName)
			},
			OnHandoff: func(_ string, value *raja.PaymentHandoff) {
				if ctx.Err() != nil {
					return
				}
				if value != nil && s.handoffs != nil {
					s.handoffs.Save(target.ID, target.UserID, value)
				}
			},
			OnPayment: func(paymentURL string) {
				// A target edit cancels this reservation. Never let a late callback
				// from the old run overwrite the ACTIVE status of the edited target.
				if ctx.Err() != nil {
					return
				}
				s.markReserved(target.ID, target.UpdatedAt, paymentURL)
				s.notify(target.UserID, "PAYMENT_READY", "رزرو انجام شد، پرداخت کنید",
					"بلیت رزرو شد. برای پرداخت، دکمه‌ی پرداخت روی کارت تارگت را بزنید.")
				// Pattern: «بلیت {0} به شهر {1} در تاریخ {2} ساعت {3} رزرو شد…»
				s.sendPatternSMS(target.UserID, s.smsPatternReserved, target.OriginName, target.DestinationName,
					jalali.FromTime(date).String(), departureClock(train.ExitTime))
			},
		},
	)
	if ctx.Err() != nil {
		return
	}
	duration := time.Since(reservationStarted).Seconds()
	if s.metrics != nil {
		s.metrics.ReservationDuration.Observe(duration)
	}

	if err != nil {
		// Editing or pausing a target cancels its detached reservation. That
		// cancellation must not stop the updated target or count as a failure.
		if ctx.Err() != nil || errors.Is(err, context.Canceled) {
			return
		}
		var captchaErr *raja.CaptchaRequiredError
		if errors.As(err, &captchaErr) {
			if s.metrics != nil {
				s.metrics.ReservationTotal.WithLabelValues("captcha_required").Inc()
			}
			s.logger.Warn("captcha was not solved in time; target remains active for the next scheduler scan",
				"target_id", target.ID)
			return
		}
		if s.metrics != nil {
			s.metrics.ReservationTotal.WithLabelValues("error").Inc()
			s.metrics.ReservationFailureTotal.Inc()
		}
		s.logger.Error("reservation failed", "target_id", target.ID, "train_number", train.TrainNumber, "error", err)
		return
	}

	if s.metrics != nil {
		s.metrics.ReservationTotal.WithLabelValues("success").Inc()
		s.metrics.ReservationSuccessTotal.Inc()
	}
	paymentURL := ""
	if reservationResult != nil {
		paymentURL = reservationResult.PaymentURL
	}
	// This write is revision-guarded: a successful but stale reservation
	// cannot overwrite a newer target edit and put it back into RESERVED.
	s.markReserved(target.ID, target.UpdatedAt, paymentURL)
}

func rajaAccount(account *model.RajaAccount) raja.Account {
	return raja.Account{
		Username: account.Username,
		Password: account.Password,
		Phone:    account.Phone,
	}
}

func mapPassengers(passengers []model.TargetPassenger, kind model.PassengerType) []raja.Passenger {
	result := make([]raja.Passenger, 0, len(passengers))

	for _, passenger := range passengers {
		result = append(result, raja.Passenger{
			Type:       kind,
			NationalID: passenger.NationalID,
			BirthDate:  passenger.BirthDate,
			Foreign:    passenger.IsForeign,
			FirstName:  passenger.FirstName,
			LastName:   passenger.LastName,
		})
	}

	return result
}

func startOfDay(value time.Time) time.Time {
	return jalali.StartOfDay(value)
}

func (s *ExecutionService) notify(userID uuid.UUID, typ, title, message string) {
	if s.notifications == nil {
		return
	}
	if err := s.notifications.Create(context.Background(), &model.Notification{
		UserID:  userID,
		Type:    typ,
		Title:   title,
		Message: message,
	}); err != nil {
		s.logger.Error("failed to create notification", "type", typ, "error", err)
	}
}

func (s *ExecutionService) markReserved(id uuid.UUID, expectedUpdatedAt time.Time, paymentURL string) {
	if err := s.targetRepository.MarkReserved(context.Background(), id, expectedUpdatedAt, paymentURL); err != nil {
		s.logger.Error("failed to mark target reserved", "target_id", id, "error", err)
	}
}

// sendPatternSMS texts the user through a panel pattern in the background. An
// empty pattern code means the text is switched off.
func (s *ExecutionService) sendPatternSMS(userID uuid.UUID, bodyID string, args ...string) {
	if s.sms == nil || s.users == nil || bodyID == "" {
		return
	}
	go func() {
		defer safe.Recover(s.logger, "sms")
		ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
		defer cancel()
		user, err := s.users.GetByID(ctx, userID)
		if err != nil {
			s.logger.Error("sms: cannot load user", "user_id", userID, "error", err)
			return
		}
		if err := s.sms.SendPattern(ctx, user.Phone, bodyID, args...); err != nil {
			s.logger.Error("sms: send failed", "user_id", userID, "error", err)
		}
	}()
}

// departureClock turns Raja's ExitTime ("06:30", possibly with Persian digits)
// into HH:MM; anything unreadable is returned trimmed.
func departureClock(exit string) string {
	r := []rune(strings.TrimSpace(exit))
	if len(r) >= 5 {
		r = r[:5]
	}
	return string(r)
}

// recentTime reports whether v is a time.Time younger than d (a wrong type counts as "not recent").
func recentTime(v any, d time.Duration) bool {
	t, ok := v.(time.Time)
	return ok && time.Since(t) < d
}
