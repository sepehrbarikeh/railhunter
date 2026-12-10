package main

import (
	"context"
	"errors"
	"fmt"
	"os"
	"os/signal"
	"railhunter/internal/safe"
	"strconv"
	"syscall"
	"time"

	"railhunter/internal/auth"
	"railhunter/internal/botswitch"
	"railhunter/internal/config"
	"railhunter/internal/db/postgres"
	"railhunter/internal/db/seeder"
	"railhunter/internal/handoff"
	"railhunter/internal/logger"
	"railhunter/internal/metrics"
	"railhunter/internal/model"
	"railhunter/internal/proxy"
	"railhunter/internal/raja"
	"railhunter/internal/repository"
	"railhunter/internal/scheduler"
	"railhunter/internal/server"
	accountservice "railhunter/internal/service/account_service"
	executionservice "railhunter/internal/service/execution_service"
	"railhunter/internal/service/monitor"
	"railhunter/internal/service/notification"
	reservationservice "railhunter/internal/service/reservation_service"
	"railhunter/internal/service/sms"
	targetservice "railhunter/internal/service/target_service"
	userservice "railhunter/internal/service/user_service"
	"railhunter/internal/worker"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}

	logger := logger.New(cfg.Log.Level)
	appMetrics := metrics.New()

	db, err := postgres.New(cfg.Database)
	if err != nil {
		logger.Error("failed to connect to database", "error", err)
		os.Exit(1)
	}

	if err := postgres.Migrate(db); err != nil {
		logger.Error("database migration failed", "error", err)
		_ = closeDatabase(db)
		os.Exit(1)
	}

	if err := seeder.Run(db); err != nil {
		logger.Error("database seeding failed", "error", err)
		_ = closeDatabase(db)
		os.Exit(1)
	}

	targetRepo := repository.NewGormTargetRepository(db)
	// Expire reservation/payment windows independently of frontend activity.
	// The payment endpoint also checks the expiry synchronously, so this ticker
	// is for keeping persisted target status in sync.
	go func() {
		ticker := time.NewTicker(15 * time.Second)
		defer ticker.Stop()
		expire := func() {
			defer safe.Recover(logger, "expire reservations")
			ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer cancel()
			count, expireErr := targetRepo.ExpireReservations(ctx, time.Now())
			if expireErr != nil {
				logger.Error("failed to expire payment reservations", "error", expireErr)
			} else if count > 0 {
				logger.Info("expired payment reservations", "count", count)
			}
		}
		expire()
		for range ticker.C {
			expire()
		}
	}()
	companyRepo := repository.NewGormCompanyRepository(db)
	passengerRepo := repository.NewGormTargetPassengerRepository(db)
	accountRepo := repository.NewGormRajaAccountRepository(db)
	userRepo := repository.NewGormUserRepository(db)
	notificationRepo := repository.NewGormNotificationRepository(db)

	// Recover accounts left "in use" by a previous crash (single instance).
	if err := accountRepo.ReleaseAll(context.Background()); err != nil {
		logger.Error("failed to reset Raja accounts", "error", err)
		_ = closeDatabase(db)
		os.Exit(1)
	}

	accountSvc := accountservice.NewAccountService(accountRepo, appMetrics)
	reservationSvc := reservationservice.NewReservationService(logger)
	authSvc := auth.NewService(userRepo, cfg.Auth.Secret)
	userSvc := userservice.NewUserService(userRepo)
	notificationSvc := notification.NewService(notificationRepo)
	var smsSender sms.Sender = sms.DisabledSender{}
	smsCfg := sms.MelipayamakConfig{Username: cfg.SMS.Username, Password: cfg.SMS.Password, From: cfg.SMS.From, BaseURL: cfg.SMS.BaseURL}
	if smsCfg.Enabled() {
		smsSender = sms.NewMelipayamakSender(smsCfg)
		logger.Info("SMS enabled (Melipayamak)")
	}
	smsSvc := sms.NewService(smsSender)

	proxyList, err := proxy.ParseURLs(cfg.Proxy.URLs)
	if err != nil {
		logger.Error("failed to parse proxies", "error", err)
		_ = closeDatabase(db)
		os.Exit(1)
	}

	proxyPool := proxy.NewPool(proxyList, appMetrics)

	// Playwright runs in the browser service (./browser); the backend only talks to it.
	rajaProvider := raja.NewBrowserClient(cfg.Browser.ServiceURL, cfg.Browser.ServiceToken)

	// A browser service that is not up yet must not stop the backend: jobs
	// fail (and are retried) until it answers, /ready shows raja_provider=false.
	if err := rajaProvider.Start(); err != nil {
		logger.Warn("browser service is not reachable yet; start it with `cd browser && npm start`", "url", cfg.Browser.ServiceURL, "error", err)
	}

	// Stations: download Raja's station.json through the browser on the first
	// start (or when seeder.RefreshStations is true), store it in the database,
	// then load every active station into the resolver that serves GET /stations
	// and validates targets. seeder.ExtraStations are manual defaults.
	stationRepo := repository.NewGormStationRepository(db)

	seedCtx, cancelSeed := context.WithTimeout(context.Background(), 2*time.Minute)
	stored, skipped, seedErr := seeder.SeedStations(
		seedCtx,
		stationRepo,
		func(ctx context.Context) ([]raja.RajaStation, error) {
			selectedProxy, acquireErr := proxyPool.Acquire(ctx)
			if acquireErr != nil {
				return nil, acquireErr
			}
			proxyConfig := &raja.ProxyConfig{
				Server:   selectedProxy.Server(),
				Username: selectedProxy.Username,
				Password: selectedProxy.Password,
			}
			return rajaProvider.FetchStations(ctx, proxyConfig)
		},
		logger,
		seeder.RefreshStations,
	)
	cancelSeed()

	if seedErr != nil {
		logger.Warn("station seeding failed, using the stations already in the database", "error", seedErr)
	} else if stored > 0 {
		logger.Info("stations seeded", "stored", stored, "skipped", skipped)
	}

	stationExtras := seeder.ExtraStations()

	dbStations, err := stationRepo.ListActive(context.Background())
	if err != nil {
		logger.Warn("failed to load stations from the database", "error", err)
	}
	for _, station := range dbStations {
		stationExtras = append(stationExtras, stationFromModel(station))
	}

	stationResolver := raja.NewStationResolver(stationExtras)
	targetSvc := targetservice.NewTargetService(targetRepo, companyRepo, passengerRepo, stationResolver)
	handoffStore := handoff.NewStore(10 * time.Minute)
	executionSvc := executionservice.NewExecutionService(
		logger,
		targetRepo,
		companyRepo,
		passengerRepo,
		accountSvc,
		proxyPool,
		rajaProvider,
		reservationSvc,
		appMetrics,
		notificationSvc,
		handoffStore,
	)
	executionSvc.SetSMS(smsSvc, userRepo)
	executionSvc.SetSMSPatterns(cfg.SMS.PatternReserved, cfg.SMS.PatternCaptcha)

	// WORKER_CONCURRENCY is the number of targets that run at the same time.
	workers := cfg.Worker.Concurrency
	logger.Info("workers", "concurrency", workers)

	handler := worker.NewExecutionHandler(logger, executionSvc)
	limiter := worker.NewLimiter(workers)
	pool := worker.NewPool(
		logger,
		workers,
		cfg.Worker.QueueSize,
		handler,
		limiter,
		appMetrics,
	)

	// Bot-wide shutdown timer (stored in the database).
	bot := botswitch.New(botswitch.NewGormStore(db))
	if err := bot.Load(context.Background()); err != nil {
		logger.Error("failed to load the bot shutdown settings", "error", err)
		_ = closeDatabase(db)
		os.Exit(1)
	}
	if st := bot.Status(); st.ShutdownAt != nil || st.DailyOffTime != "" {
		logger.Info("bot shutdown timer", "shutdown_at", st.ShutdownAt, "daily_off", st.DailyOffTime, "daily_on", st.DailyOnTime, "running", st.Running)
	}
	executionSvc.SetGate(bot.Allowed)

	sched := scheduler.New(
		logger,
		targetRepo,
		pool,
		cfg.Scheduler.Interval,
	)

	// WORKER_CONCURRENCY targets run at the same time; they share the active
	// Raja accounts equally. Without any active account nothing can run.
	sched.SetCapacity(func(ctx context.Context) (int, error) {
		n, err := accountSvc.CountActive(ctx)
		if err != nil || n == 0 {
			return 0, err
		}
		return workers, nil
	})
	sched.SetReservationCheck(executionSvc.IsReserving)
	sched.SetGate(bot.Allowed, func() {
		users, err := userSvc.List(context.Background())
		if err != nil {
			logger.Error("failed to list users for the shutdown notification", "error", err)
			return
		}
		for _, u := range users {
			if !u.IsAdmin {
				continue
			}
			if err := notificationSvc.Create(context.Background(), &model.Notification{
				UserID:  u.ID,
				Type:    "BOT_SHUTDOWN",
				Title:   "ربات خاموش شد",
				Message: "زمان خاموشی ربات رسید؛ جستجوی جدیدی انجام نمی‌شود. (خاموشی روزانه خودکار روشن می‌شود؛ تایمر یک‌باره را باید حذف یا تغییر دهید.)",
			}); err != nil {
				logger.Error("failed to create notification", "type", "BOT_SHUTDOWN", "error", err)
			}
		}
	})

	// Tell the user when a target stopped because its search window is over.
	sched.OnExpired(func(t model.Target) {
		if err := notificationSvc.Create(context.Background(), &model.Notification{
			UserID:  t.UserID,
			Type:    "TARGET_EXPIRED",
			Title:   "بازه‌ی جستجو تمام شد",
			Message: "تارگت " + t.OriginName + " به " + t.DestinationName + " بلیت مناسبی پیدا نکرد و متوقف شد. برای ادامه، تاریخ و ساعت آن را ویرایش و دوباره فعال کنید.",
		}); err != nil {
			logger.Error("failed to create notification", "type", "TARGET_EXPIRED", "error", err)
		}
	})

	monitorSvc := monitor.NewService(targetRepo, appMetrics, func(ctx context.Context) error { return db.WithContext(ctx).Exec("SELECT 1").Error }, pool.Ready, sched.Ready, rajaProvider.Ready)

	apiServer := server.NewServer(
		logger,
		authSvc,
		targetSvc,
		companyRepo,
		accountSvc,
		userSvc,
		notificationSvc,
		smsSvc,
		monitorSvc,
		stationResolver,
		appMetrics,
		func(ctx context.Context) (map[string]bool, error) {
			checks := map[string]bool{
				"database":      db.WithContext(ctx).Exec("SELECT 1").Error == nil,
				"worker":        pool.Ready(),
				"scheduler":     sched.Ready(),
				"raja_provider": rajaProvider.Ready(),
			}
			for _, ok := range checks {
				if !ok {
					return checks, errors.New("one or more dependencies are not ready")
				}
			}
			return checks, nil
		},
		handoffStore,
	)

	apiServer.SetSavedPassengers(repository.NewGormSavedPassengerRepository(db))
	apiServer.SetBotSwitch(bot)
	apiServer.SetTargetCanceller(executionSvc.CancelTarget)

	ctx, stop := signal.NotifyContext(
		context.Background(),
		syscall.SIGINT,
		syscall.SIGTERM,
	)
	defer stop()

	// The worker pool owns its own lifecycle so a shutdown signal stops new
	// scheduling first and lets already accepted jobs drain gracefully.
	pool.Start(context.Background())
	sched.Start(ctx)

	go func() {
		if err := apiServer.Listen(os.Getenv("APP_HOST") + ":" + strconv.Itoa(cfg.App.Port)); err != nil && !errors.Is(err, fiber.ErrServiceUnavailable) {
			logger.Error("http server error", "error", err)
			stop()
		}
	}()

	<-ctx.Done()

	if err := apiServer.Shutdown(); err != nil {
		logger.Error("http server shutdown failed", "error", err)
	}

	sched.Wait()

	shutdownCtx, cancel := context.WithTimeout(
		context.Background(),
		30*time.Second,
	)
	defer cancel()

	if err := pool.Shutdown(shutdownCtx); err != nil {
		logger.Error("worker pool shutdown failed", "error", err)
	}

	if err := rajaProvider.Close(); err != nil {
		logger.Error("failed to close Raja provider", "error", err)
	}

	if err := closeDatabase(db); err != nil {
		logger.Error("failed to close database", "error", err)
	}
}

func closeDatabase(db *gorm.DB) error {
	sqlDB, err := db.DB()
	if err != nil {
		return err
	}
	return sqlDB.Close()
}

func stationFromModel(station model.Station) raja.Station {
	return raja.Station{
		Name:        station.Name,
		RajaCode:    station.RajaCode,
		EnglishName: station.EnglishName,
		Group:       station.GroupName,
		TelCode:     station.TelCode,
		IsCarTicket: station.IsCarTicket,
		IsExclusion: station.IsExclusion,
	}
}
