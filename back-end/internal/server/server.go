package server

import (
	"context"
	"log/slog"
	"railhunter/internal/auth"
	"railhunter/internal/botswitch"
	"railhunter/internal/handoff"
	"railhunter/internal/metrics"
	"railhunter/internal/raja"
	"railhunter/internal/repository"
	accountservice "railhunter/internal/service/account_service"
	"railhunter/internal/service/dashboard"
	monitorsvc "railhunter/internal/service/monitor"
	"railhunter/internal/service/notification"
	smssvc "railhunter/internal/service/sms"
	targetservice "railhunter/internal/service/target_service"
	userservice "railhunter/internal/service/user_service"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
)

type Server struct {
	app           *fiber.App
	logger        *slog.Logger
	auth          *auth.Service
	targets       *targetservice.TargetService
	companies     repository.CompanyRepository
	accounts      *accountservice.AccountService
	users         *userservice.UserService
	notifications *notification.Service
	sms           *smssvc.Service
	monitor       *monitorsvc.Service
	stations      *raja.StationResolver
	metrics       *metrics.Metrics
	readyCheck    func(context.Context) (map[string]bool, error)
	bot           *botswitch.Switch
	handoffs      *handoff.Store
	cancelTarget  func(uuid.UUID)
	latency       *dashboard.Latency
	saved         savedPassengerStore
}

func NewServer(logger *slog.Logger, authService *auth.Service, targets *targetservice.TargetService, companies repository.CompanyRepository, accounts *accountservice.AccountService, users *userservice.UserService, notifications *notification.Service, sms *smssvc.Service, monitor *monitorsvc.Service, stations *raja.StationResolver, m *metrics.Metrics, ready func(context.Context) (map[string]bool, error), handoffs *handoff.Store) *Server {
	app := fiber.New(fiber.Config{ErrorHandler: errorHandler, ReadTimeout: 30 * time.Second, WriteTimeout: 90 * time.Second, IdleTimeout: 2 * time.Minute, BodyLimit: 2 * 1024 * 1024})
	s := &Server{app: app, logger: logger, auth: authService, targets: targets, companies: companies, accounts: accounts, users: users, notifications: notifications, sms: sms, monitor: monitor, stations: stations, metrics: m, readyCheck: ready, handoffs: handoffs, latency: dashboard.NewLatency(2000)}
	s.configureMiddleware()
	s.registerRoutes()
	return s
}

// SetBotSwitch connects the bot-wide shutdown timer (admin API).
func (s *Server) SetBotSwitch(b *botswitch.Switch)          { s.bot = b }
func (s *Server) SetTargetCanceller(cancel func(uuid.UUID)) { s.cancelTarget = cancel }
func (s *Server) App() *fiber.App                           { return s.app }
func (s *Server) Listen(a string) error                     { return s.app.Listen(a) }
func (s *Server) Shutdown() error                           { return s.app.Shutdown() }
