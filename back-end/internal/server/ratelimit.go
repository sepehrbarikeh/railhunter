package server

import (
	"encoding/json"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/limiter"
)

// loginLimiter slows down password guessing: at most 8 attempts per minute for one phone number
// (the web app talks to this API through its own server, so the client IP alone would be shared by everyone).
func loginLimiter() fiber.Handler {
	return limiter.New(limiter.Config{
		Max:        8,
		Expiration: time.Minute,
		KeyGenerator: func(c *fiber.Ctx) string {
			var body struct {
				Phone string `json:"phone"`
			}
			if json.Unmarshal(c.Body(), &body) == nil && strings.TrimSpace(body.Phone) != "" {
				return "phone:" + strings.TrimSpace(body.Phone)
			}
			return "ip:" + c.IP()
		},
		LimitReached: func(c *fiber.Ctx) error {
			return c.Status(fiber.StatusTooManyRequests).JSON(fiber.Map{"error": fiber.Map{
				"code":    "TOO_MANY_ATTEMPTS",
				"message": "تلاش‌های ورود زیاد بود؛ یک دقیقه بعد دوباره امتحان کن",
			}})
		},
	})
}
