package server

import (
	"github.com/gofiber/fiber/v2"
	"strings"
)

type loginRequest struct {
	Phone    string `json:"phone"`
	Password string `json:"password"`
}

func (s *Server) login(c *fiber.Ctx) error {
	var req loginRequest
	if err := c.BodyParser(&req); err != nil {
		return fiber.ErrBadRequest
	}
	if strings.TrimSpace(req.Phone) == "" || req.Password == "" {
		return fiber.ErrBadRequest
	}
	token, user, err := s.auth.Login(c.UserContext(), req.Phone, req.Password)
	if err != nil {
		return fiber.ErrUnauthorized
	}
	return c.JSON(fiber.Map{"token": token, "user": user})
}
func (s *Server) logout(c *fiber.Ctx) error { return c.SendStatus(fiber.StatusNoContent) }
func (s *Server) me(c *fiber.Ctx) error {
	id, err := userID(c)
	if err != nil {
		return err
	}
	u, err := s.auth.User(c.UserContext(), id)
	if err != nil {
		return err
	}
	return c.JSON(u)
}
