package server

import (
	"errors"
	"time"

	"railhunter/internal/botswitch"

	"github.com/gofiber/fiber/v2"
)

// setBotRequest sets the bot-wide shutdown timer. Exactly one field is used:
//   - shutdown_in_minutes: switch off after this many minutes (0 = now)
//   - shutdown_at: switch off at this moment (RFC3339, or Tehran local time)
//   - clear: remove the timer, the bot runs until a new timer is set
type setBotRequest struct {
	ShutdownInMinutes *int    `json:"shutdown_in_minutes"`
	ShutdownAt        *string `json:"shutdown_at"`
	Clear             bool    `json:"clear"`

	// Daily window (Tehran "HH:MM"): the bot is off from daily_off_time until
	// daily_on_time every day (may cross midnight, e.g. 23:00 -> 06:00).
	// Send both, or clear_daily to remove it. Independent of the fields above.
	DailyOffTime *string `json:"daily_off_time"`
	DailyOnTime  *string `json:"daily_on_time"`
	ClearDaily   bool    `json:"clear_daily"`
}

func (s *Server) getBot(c *fiber.Ctx) error {
	if s.bot == nil {
		return fiber.ErrServiceUnavailable
	}
	return c.JSON(s.bot.Status())
}

func (s *Server) setBot(c *fiber.Ctx) error {
	if s.bot == nil {
		return fiber.ErrServiceUnavailable
	}

	var req setBotRequest
	if err := c.BodyParser(&req); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "invalid body")
	}

	dailyUsed := 0
	if req.DailyOffTime != nil || req.DailyOnTime != nil {
		if req.DailyOffTime == nil || req.DailyOnTime == nil {
			return fiber.NewError(fiber.StatusBadRequest, "send both daily_off_time and daily_on_time")
		}
		dailyUsed++
	}
	if req.ClearDaily {
		dailyUsed++
	}
	if dailyUsed > 1 {
		return fiber.NewError(fiber.StatusBadRequest, "send either daily_off_time+daily_on_time or clear_daily")
	}

	used := 0
	if req.ShutdownInMinutes != nil {
		used++
	}
	if req.ShutdownAt != nil {
		used++
	}
	if req.Clear {
		used++
	}
	if used > 1 || used+dailyUsed == 0 {
		return fiber.NewError(fiber.StatusBadRequest, "send one of shutdown_in_minutes, shutdown_at, clear and/or the daily fields")
	}

	ctx := c.UserContext()

	// the daily window first, then (optionally) the one-off timer below
	if dailyUsed == 1 {
		off, on := "", ""
		if !req.ClearDaily {
			off, on = *req.DailyOffTime, *req.DailyOnTime
		}
		if _, err := s.bot.SetDaily(ctx, off, on); err != nil {
			if errors.Is(err, botswitch.ErrInvalidDaily) {
				return fiber.NewError(fiber.StatusBadRequest, err.Error())
			}
			return err
		}
		if used == 0 {
			return c.JSON(s.bot.Status())
		}
	}

	switch {
	case req.Clear:
		st, err := s.bot.Set(ctx, nil)
		if err != nil {
			return err
		}
		return c.JSON(st)

	case req.ShutdownInMinutes != nil:
		if *req.ShutdownInMinutes < 0 || *req.ShutdownInMinutes > 60*24*365 {
			return fiber.NewError(fiber.StatusBadRequest, "shutdown_in_minutes is out of range")
		}
		st, err := s.bot.In(ctx, time.Duration(*req.ShutdownInMinutes)*time.Minute)
		if err != nil {
			return err
		}
		return c.JSON(st)

	default:
		at, err := parseTime(*req.ShutdownAt)
		if err != nil || at.IsZero() {
			return fiber.NewError(fiber.StatusBadRequest, "invalid shutdown_at")
		}
		st, err := s.bot.Set(ctx, &at)
		if err != nil {
			return err
		}
		return c.JSON(st)
	}
}
