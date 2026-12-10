package server

import (
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"railhunter/internal/model"
	"railhunter/internal/service/dashboard"
)

// dashboardStats returns the numbers of the web dashboard. Admins get the whole system, everyone else only their own targets.
func (s *Server) dashboardStats(c *fiber.Ctx) error {
	uid, err := userID(c)
	if err != nil {
		return err
	}
	user, err := s.auth.User(c.UserContext(), uid)
	if err != nil {
		return err
	}
	var list []model.Target
	scope := "personal"
	if user.IsAdmin {
		scope = "system"
		list, err = s.targets.ListAll(c.UserContext())
	} else {
		list, err = s.targets.List(c.UserContext(), uid)
	}
	if err != nil {
		return err
	}
	rows := make([]dashboard.Row, 0, len(list))
	for _, t := range list {
		rows = append(rows, dashboard.Row{UserID: t.UserID.String(), Status: string(t.Status), Passengers: t.PassengerCount, CreatedAt: t.CreatedAt, UpdatedAt: t.UpdatedAt})
	}
	now := time.Now()
	st := dashboard.Compute(rows, now)
	st.AvgResponseMS, st.ResponseSeries = s.latency.Summary(now)
	return c.JSON(fiber.Map{"scope": scope, "stats": st})
}

// recordLatency feeds the dashboard's response-time card with real server-side durations.
func (s *Server) recordLatency(c *fiber.Ctx) error {
	start := time.Now()
	err := c.Next()
	if p := c.Path(); strings.HasPrefix(p, "/api/v1/") && !strings.Contains(p, "captcha") {
		s.latency.Add(time.Since(start), start)
	}
	return err
}
