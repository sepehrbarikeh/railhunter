package server

import (
	"context"
	"github.com/gofiber/fiber/v2"
	"railhunter/internal/metrics"
	"time"
)

func (s *Server) health(c *fiber.Ctx) error {
	return c.JSON(fiber.Map{"status": "ok", "service": "railhunter", "time": time.Now()})
}
func (s *Server) readyHandler(c *fiber.Ctx) error {
	ctx, cancel := context.WithTimeout(c.UserContext(), 2*time.Second)
	defer cancel()
	if s.readyCheck == nil {
		return c.Status(503).JSON(fiber.Map{"status": "not_ready", "checks": fiber.Map{}, "time": time.Now()})
	}
	checks, err := s.readyCheck(ctx)
	status := "ready"
	for _, ok := range checks {
		if !ok {
			status = "not_ready"
			break
		}
	}
	code := fiber.StatusOK
	if status != "ready" || err != nil {
		code = fiber.StatusServiceUnavailable
	}
	return c.Status(code).JSON(fiber.Map{"status": status, "checks": checks, "metrics": s.metrics != nil, "time": time.Now()})
}
func metricsHandler(m *metrics.Metrics) fiber.Handler { return metrics.Handler(m) }
