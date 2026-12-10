package server

import (
	"fmt"
	"os"
	"runtime/debug"
	"strings"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/cors"
	"github.com/google/uuid"
)

const userIDLocalKey = "user_id"

func (s *Server) configureMiddleware() {
	s.app.Use(s.recoverPanics)
	// The web app calls this API from its own server, so browsers never need CORS.
	// Set CORS_ORIGINS (comma separated) only when another site must call the API directly.
	if origins := strings.TrimSpace(os.Getenv("CORS_ORIGINS")); origins != "" && origins != "*" {
		s.app.Use(cors.New(cors.Config{
			AllowOrigins: origins,
			AllowHeaders: "Origin, Content-Type, Accept, Authorization",
			AllowMethods: "GET, POST, PUT, PATCH, DELETE, OPTIONS",
		}))
	}
	s.app.Use(s.recordLatency)
}

func (s *Server) authRequired(c *fiber.Ctx) error {
	raw := strings.TrimSpace(c.Get(fiber.HeaderAuthorization))
	scheme, token, ok := strings.Cut(raw, " ")
	if !ok || !strings.EqualFold(scheme, "Bearer") || strings.TrimSpace(token) == "" {
		return authForbidden(c)
	}

	claims, err := s.auth.ParseToken(strings.TrimSpace(token))
	if err != nil {
		return authForbidden(c)
	}

	// A token of a user an admin has deleted must stop working at once.
	if _, err := s.auth.User(c.UserContext(), claims.UserID); err != nil {
		return authForbidden(c)
	}

	c.Locals(userIDLocalKey, claims.UserID)
	return c.Next()
}

func authForbidden(c *fiber.Ctx) error {
	return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
		"error": fiber.Map{
			"code":    "AUTH_REQUIRED",
			"message": "a valid bearer token is required",
		},
	})
}

func userID(c *fiber.Ctx) (uuid.UUID, error) {
	id, ok := c.Locals(userIDLocalKey).(uuid.UUID)
	if !ok || id == uuid.Nil {
		return uuid.Nil, fiber.ErrUnauthorized
	}
	return id, nil
}

func parseUUIDParam(c *fiber.Ctx, name string) (uuid.UUID, error) {
	id, err := uuid.Parse(c.Params(name))
	if err != nil || id == uuid.Nil {
		return uuid.Nil, fiber.ErrBadRequest
	}
	return id, nil
}

func (s *Server) adminRequired(c *fiber.Ctx) error {
	id, err := userID(c)
	if err != nil {
		return err
	}
	user, err := s.auth.User(c.UserContext(), id)
	if err != nil {
		return err
	}
	if !user.IsAdmin {
		return fiber.ErrForbidden
	}
	return c.Next()
}

// targetUserID is the user whose data a target/passenger request works on:
// the caller, or, for an admin, the real owner of the target in :id, so an
// admin can view and manage every user's targets through the normal routes.
func (s *Server) targetUserID(c *fiber.Ctx) (uuid.UUID, error) {
	uid, err := userID(c)
	if err != nil {
		return uuid.Nil, err
	}
	tid, err := uuid.Parse(c.Params("id"))
	if err != nil || tid == uuid.Nil {
		return uid, nil // handlers report the bad id themselves
	}
	user, err := s.auth.User(c.UserContext(), uid)
	if err != nil || !user.IsAdmin {
		return uid, nil
	}
	owner, err := s.targets.OwnerID(c.UserContext(), tid)
	if err != nil {
		return uid, nil // unknown target: the normal not-found path
	}
	return owner, nil
}

// recoverPanics turns a panic inside a handler into a 500 answer instead of a dead process.
func (s *Server) recoverPanics(c *fiber.Ctx) (err error) {
	defer func() {
		if r := recover(); r != nil {
			s.logger.Error("panic in request handler", "method", c.Method(), "path", c.Path(), "panic", fmt.Sprint(r), "stack", string(debug.Stack()))
			err = fiber.ErrInternalServerError
		}
	}()
	return c.Next()
}
