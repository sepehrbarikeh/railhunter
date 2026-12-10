package server

import (
	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"railhunter/internal/model"
	"strings"
)

type rajaAccountRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
	Phone    string `json:"phone"`
	IsActive *bool  `json:"is_active"`
}

func accountResponse(a model.RajaAccount) fiber.Map {
	return fiber.Map{"id": a.ID, "username": a.Username, "phone": a.Phone, "is_active": a.IsActive, "in_use": a.InUse, "last_used_at": a.LastUsedAt, "created_at": a.CreatedAt, "updated_at": a.UpdatedAt}
}
func (s *Server) listRajaAccounts(c *fiber.Ctx) error {
	accounts, err := s.accounts.List(c.UserContext())
	if err != nil {
		return err
	}
	out := make([]fiber.Map, 0, len(accounts))
	for _, a := range accounts {
		out = append(out, accountResponse(a))
	}
	return c.JSON(out)
}
func (s *Server) createRajaAccount(c *fiber.Ctx) error {
	var req rajaAccountRequest
	if err := c.BodyParser(&req); err != nil {
		return fiber.ErrBadRequest
	}
	if strings.TrimSpace(req.Username) == "" || req.Password == "" || strings.TrimSpace(req.Phone) == "" {
		return fiber.ErrBadRequest
	}
	a := &model.RajaAccount{ID: uuid.New(), Username: strings.TrimSpace(req.Username), Password: req.Password, Phone: strings.TrimSpace(req.Phone), IsActive: true}
	if req.IsActive != nil {
		a.IsActive = *req.IsActive
	}
	if err := s.accounts.Create(c.UserContext(), a); err != nil {
		return err
	}
	return c.Status(201).JSON(accountResponse(*a))
}
func (s *Server) updateRajaAccount(c *fiber.Ctx) error {
	id, err := parseUUIDParam(c, "id")
	if err != nil {
		return err
	}
	a, err := s.accounts.GetByID(c.UserContext(), id)
	if err != nil {
		return err
	}
	var req rajaAccountRequest
	if err := c.BodyParser(&req); err != nil {
		return fiber.ErrBadRequest
	}
	if strings.TrimSpace(req.Username) != "" {
		a.Username = strings.TrimSpace(req.Username)
	}
	if req.Password != "" {
		a.Password = req.Password
	}
	if strings.TrimSpace(req.Phone) != "" {
		a.Phone = strings.TrimSpace(req.Phone)
	}
	if req.IsActive != nil {
		a.IsActive = *req.IsActive
	}
	if err := s.accounts.Update(c.UserContext(), a); err != nil {
		return err
	}
	return c.JSON(accountResponse(*a))
}
func (s *Server) deleteRajaAccount(c *fiber.Ctx) error {
	id, err := parseUUIDParam(c, "id")
	if err != nil {
		return err
	}
	if err := s.accounts.Delete(c.UserContext(), id); err != nil {
		return err
	}
	return c.SendStatus(204)
}
