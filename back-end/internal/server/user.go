package server

import (
	"railhunter/internal/auth"
	"railhunter/internal/model"
	"railhunter/internal/service/sms"
	"strings"

	"github.com/gofiber/fiber/v2"
)

type createUserRequest struct {
	FirstName string `json:"first_name"`
	LastName  string `json:"last_name"`
	Phone     string `json:"phone"`
	Password  string `json:"password"`
	IsAdmin   bool   `json:"is_admin"`
}

func publicUser(u model.User) fiber.Map {
	return fiber.Map{"id": u.ID, "first_name": u.FirstName, "last_name": u.LastName, "phone": u.Phone, "is_admin": u.IsAdmin, "created_at": u.CreatedAt, "updated_at": u.UpdatedAt}
}
func (s *Server) listUsers(c *fiber.Ctx) error {
	users, err := s.users.List(c.UserContext())
	if err != nil {
		return err
	}
	out := make([]fiber.Map, 0, len(users))
	for _, u := range users {
		out = append(out, publicUser(u))
	}
	return c.JSON(out)
}
func (s *Server) createUser(c *fiber.Ctx) error {
	var req createUserRequest
	if err := c.BodyParser(&req); err != nil {
		return fiber.ErrBadRequest
	}
	firstName, lastName := strings.TrimSpace(req.FirstName), strings.TrimSpace(req.LastName)
	if firstName == "" || lastName == "" || strings.TrimSpace(req.Phone) == "" || len(req.Password) < 8 {
		return fiber.ErrBadRequest
	}
	u, err := s.users.Create(c.UserContext(), firstName, lastName, strings.TrimSpace(req.Phone), auth.HashPassword(req.Password), req.IsAdmin)
	if err != nil {
		return err
	}
	return c.Status(201).JSON(publicUser(*u))
}

// deleteUser lets an admin remove a user and everything they own.
func (s *Server) deleteUser(c *fiber.Ctx) error {
	actor, err := userID(c)
	if err != nil {
		return err
	}
	id, err := parseUUIDParam(c, "id")
	if err != nil {
		return err
	}
	if err := s.users.Delete(c.UserContext(), actor, id); err != nil {
		return err
	}
	return c.SendStatus(fiber.StatusNoContent)
}

type smsTestRequest struct {
	To   string `json:"to"`
	Text string `json:"text"`
}

// sendTestSMS lets an admin check the Melipayamak settings.
func (s *Server) sendTestSMS(c *fiber.Ctx) error {
	var req smsTestRequest
	if err := c.BodyParser(&req); err != nil {
		return fiber.ErrBadRequest
	}
	to := sms.NormalizePhone(req.To)
	text := strings.TrimSpace(req.Text)
	if text == "" {
		text = "ریل‌هانتر: پیامک آزمایشی"
	}
	if !s.sms.Enabled() {
		return fiber.NewError(fiber.StatusServiceUnavailable, "SMS is not configured (set MELIPAYAMAK_USERNAME, MELIPAYAMAK_PASSWORD, MELIPAYAMAK_FROM)")
	}
	if len(to) != 11 {
		return fiber.ErrBadRequest
	}
	if err := s.sms.Send(c.UserContext(), to, text); err != nil {
		s.logger.Error("test sms failed", "error", err)
		return fiber.NewError(fiber.StatusBadGateway, "sms provider error: "+err.Error())
	}
	return c.SendStatus(fiber.StatusNoContent)
}

// adminTargets lists the targets of all users with their owner (admin view).
// Optional query: ?user_id=<uuid> limits it to one user.
func (s *Server) adminTargets(c *fiber.Ctx) error {
	targets, err := s.targets.ListAll(c.UserContext())
	if err != nil {
		return err
	}
	users, err := s.users.List(c.UserContext())
	if err != nil {
		return err
	}
	owners := make(map[string]fiber.Map, len(users))
	for _, u := range users {
		owners[u.ID.String()] = fiber.Map{"id": u.ID, "first_name": u.FirstName, "last_name": u.LastName, "phone": u.Phone}
	}
	filter := strings.TrimSpace(c.Query("user_id"))
	out := make([]fiber.Map, 0, len(targets))
	for _, t := range targets {
		if filter != "" && t.UserID.String() != filter {
			continue
		}
		out = append(out, fiber.Map{"target": t, "user": owners[t.UserID.String()]})
	}
	return c.JSON(out)
}
