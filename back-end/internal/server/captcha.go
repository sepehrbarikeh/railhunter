package server

import (
	"errors"

	"github.com/gofiber/fiber/v2"
	"railhunter/internal/raja"
)

// listCaptchas returns the reservations that wait for a person to solve the
// picture captcha: the caller's own, or all of them for an admin.
func (s *Server) listCaptchas(c *fiber.Ctx) error {
	uid, err := userID(c)
	if err != nil {
		return err
	}
	user, err := s.auth.User(c.UserContext(), uid)
	if err != nil {
		return err
	}
	pending := raja.ActiveCaptchas.Pending()
	out := make([]raja.CaptchaInfo, 0, len(pending))
	for _, p := range pending {
		if user.IsAdmin || p.UserID == uid {
			out = append(out, p)
		}
	}
	c.Set(fiber.HeaderCacheControl, "no-store")
	return c.JSON(out)
}

// getCaptcha returns the current picture challenge of a target (instruction and
// tiles as data URIs). Query `known=<id>` leaves the pictures out when the
// caller already has that challenge.
func (s *Server) getCaptcha(c *fiber.Ctx) error {
	session, err := s.captchaSession(c)
	if err != nil {
		return err
	}
	raw, err := session.CaptchaView(c.UserContext(), c.Query("known"))
	if err != nil {
		return captchaError(err)
	}
	c.Set(fiber.HeaderCacheControl, "no-store, private")
	c.Type("json")
	return c.Send(raw)
}

type captchaAnswerRequest struct {
	ChallengeID string `json:"challenge_id"`
	Selected    []int  `json:"selected"`
}

// solveCaptcha sends the tiles the person picked; the browser clicks them and confirms.
func (s *Server) solveCaptcha(c *fiber.Ctx) error {
	session, err := s.captchaSession(c)
	if err != nil {
		return err
	}
	var req captchaAnswerRequest
	if err := c.BodyParser(&req); err != nil || req.ChallengeID == "" {
		return fiber.ErrBadRequest
	}
	if err := session.SolveCaptcha(c.UserContext(), req.ChallengeID, req.Selected); err != nil {
		return captchaError(err)
	}
	return c.SendStatus(fiber.StatusAccepted)
}

// captchaSession checks that the caller may act on the target (owner or admin)
// and finds its browser session.
func (s *Server) captchaSession(c *fiber.Ctx) (*raja.Session, error) {
	uid, err := s.targetUserID(c)
	if err != nil {
		return nil, err
	}
	id, err := parseUUIDParam(c, "id")
	if err != nil {
		return nil, err
	}
	if _, err := s.targets.Get(c.UserContext(), uid, id); err != nil {
		return nil, err
	}
	session, ok := raja.ActiveCaptchas.Session(id)
	if !ok {
		return nil, fiber.NewError(fiber.StatusNotFound, "no captcha is waiting for this target")
	}
	return session, nil
}

func captchaError(err error) error {
	var apiErr *raja.APIError
	if errors.As(err, &apiErr) {
		switch apiErr.Status {
		case fiber.StatusConflict:
			return fiber.NewError(fiber.StatusConflict, "this captcha challenge is no longer current")
		case fiber.StatusBadRequest:
			return fiber.ErrBadRequest
		case fiber.StatusNotFound:
			return fiber.NewError(fiber.StatusNotFound, "no captcha is waiting for this target")
		}
	}
	return fiber.NewError(fiber.StatusBadGateway, "browser service error")
}
