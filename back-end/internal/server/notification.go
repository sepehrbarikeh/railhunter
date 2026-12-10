package server

import (
	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"railhunter/internal/model"
)

func (s *Server) listNotifications(c *fiber.Ctx) error {
	uid, err := userID(c)
	if err != nil {
		return err
	}
	n, err := s.notifications.List(c.UserContext(), uid)
	if err != nil {
		return err
	}
	return c.JSON(n)
}
func (s *Server) readNotification(c *fiber.Ctx) error {
	uid, err := userID(c)
	if err != nil {
		return err
	}
	id, e := uuid.Parse(c.Params("id"))
	if e != nil || id == uuid.Nil {
		return fiber.ErrBadRequest
	}
	if err := s.notifications.MarkRead(c.UserContext(), uid, id); err != nil {
		return err
	}
	return c.SendStatus(204)
}

var _ = model.Notification{}
