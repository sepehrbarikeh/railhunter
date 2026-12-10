package server

import (
	"fmt"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"railhunter/internal/model"
	targetservice "railhunter/internal/service/target_service"
	"railhunter/pkg/jalali"
)

type targetRequest struct {
	OriginName      string              `json:"origin_name"`
	DestinationName string              `json:"destination_name"`
	SearchFrom      string              `json:"search_from"`
	SearchTo        string              `json:"search_to"`
	PassengerType   model.PassengerType `json:"passenger_type"`
	CharterCoupe    bool                `json:"charter_coupe"`
	WagonTypes      []string            `json:"wagon_types"`
	MaxPrice        float64             `json:"max_price"`
	CompanyIDs      []uuid.UUID         `json:"company_ids"`
	StartAt         string              `json:"start_at"` // optional; empty = start now
	Passengers      []passengerRequest  `json:"passengers"`
}

func (r targetRequest) input() (targetservice.TargetInput, error) {
	from, err := parseTime(r.SearchFrom)
	if err != nil {
		return targetservice.TargetInput{}, err
	}
	to, err := parseTime(r.SearchTo)
	if err != nil {
		return targetservice.TargetInput{}, err
	}
	var startAt *time.Time
	if strings.TrimSpace(r.StartAt) != "" {
		t, err := parseTime(r.StartAt)
		if err != nil {
			return targetservice.TargetInput{}, err
		}
		startAt = &t
	}
	return targetservice.TargetInput{
		OriginName:      strings.TrimSpace(r.OriginName),
		DestinationName: strings.TrimSpace(r.DestinationName),
		SearchFrom:      from, SearchTo: to,
		PassengerType: r.PassengerType,
		CharterCoupe:  r.CharterCoupe,
		WagonTypes:    r.WagonTypes,
		MaxPrice:      r.MaxPrice,
		CompanyIDs:    r.CompanyIDs,
		StartAt:       startAt,
	}, nil
}

// timeLayouts are the accepted date-time formats. RFC 3339 carries its own
// UTC offset; the layouts without one are read as Tehran time.
var timeLayouts = []string{
	time.RFC3339,
	"2006-01-02T15:04:05",
	"2006-01-02T15:04",
	"2006-01-02 15:04",
}

func parseTime(value string) (time.Time, error) {
	value = strings.TrimSpace(value)
	if value == "" {
		return time.Time{}, nil
	}
	for _, layout := range timeLayouts {
		if t, err := time.ParseInLocation(layout, value, jalali.Tehran()); err == nil {
			return t, nil
		}
	}
	return time.Time{}, fmt.Errorf("invalid time")
}

func (s *Server) listTargets(c *fiber.Ctx) error {
	uid, err := userID(c)
	if err != nil {
		return err
	}
	out, err := s.targets.List(c.UserContext(), uid)
	if err != nil {
		return err
	}
	return c.JSON(out)
}
func (s *Server) createTarget(c *fiber.Ctx) error {
	uid, err := userID(c)
	if err != nil {
		return err
	}
	var req targetRequest
	if err := c.BodyParser(&req); err != nil {
		return fiber.ErrBadRequest
	}
	input, err := req.input()
	if err != nil {
		return fiber.ErrBadRequest
	}
	passengers := make([]model.TargetPassenger, 0, len(req.Passengers))
	for _, pr := range req.Passengers {
		p, err := pr.model()
		if err != nil {
			return fiber.ErrBadRequest
		}
		passengers = append(passengers, p)
	}
	out, err := s.targets.Create(c.UserContext(), uid, input, passengers)
	if err != nil {
		return err
	}
	s.rememberPassengers(uid, passengers...)
	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"targets": out})
}
func (s *Server) getTarget(c *fiber.Ctx) error {
	uid, err := s.targetUserID(c)
	if err != nil {
		return err
	}
	id, err := parseUUIDParam(c, "id")
	if err != nil {
		return err
	}
	out, err := s.targets.Get(c.UserContext(), uid, id)
	if err != nil {
		return err
	}
	return c.JSON(out)
}
func (s *Server) updateTarget(c *fiber.Ctx) error {
	uid, err := s.targetUserID(c)
	if err != nil {
		return err
	}
	id, err := parseUUIDParam(c, "id")
	if err != nil {
		return err
	}
	var req targetRequest
	if err := c.BodyParser(&req); err != nil {
		return fiber.ErrBadRequest
	}
	input, err := req.input()
	if err != nil {
		return fiber.ErrBadRequest
	}
	out, err := s.targets.Update(c.UserContext(), uid, id, input)
	if err != nil {
		return err
	}
	// Cancel any old search or detached reservation after persisting the edit.
	// The active target is eligible again on the next scheduler scan.
	if s.cancelTarget != nil {
		s.cancelTarget(id)
	}
	return c.JSON(out)
}
func (s *Server) deleteTarget(c *fiber.Ctx) error {
	uid, err := s.targetUserID(c)
	if err != nil {
		return err
	}
	id, err := parseUUIDParam(c, "id")
	if err != nil {
		return err
	}
	if err := s.targets.Delete(c.UserContext(), uid, id); err != nil {
		return err
	}
	return c.SendStatus(fiber.StatusNoContent)
}
func (s *Server) pauseTarget(c *fiber.Ctx) error {
	uid, err := s.targetUserID(c)
	if err != nil {
		return err
	}
	id, err := parseUUIDParam(c, "id")
	if err != nil {
		return err
	}
	if err := s.targets.Pause(c.UserContext(), uid, id); err != nil {
		return err
	}
	if s.cancelTarget != nil {
		s.cancelTarget(id)
	}
	return c.SendStatus(fiber.StatusNoContent)
}
func (s *Server) resumeTarget(c *fiber.Ctx) error {
	uid, err := s.targetUserID(c)
	if err != nil {
		return err
	}
	id, err := parseUUIDParam(c, "id")
	if err != nil {
		return err
	}
	if err := s.targets.Resume(c.UserContext(), uid, id); err != nil {
		return err
	}
	return c.SendStatus(fiber.StatusNoContent)
}

// getPaymentHandoff returns the ten-minute browser state only to the target owner.
func (s *Server) getPaymentHandoff(c *fiber.Ctx) error {
	uid, err := userID(c)
	if err != nil {
		return err
	}
	id, err := parseUUIDParam(c, "id")
	if err != nil {
		return err
	}
	target, err := s.targets.Get(c.UserContext(), uid, id)
	if err != nil {
		return err
	}
	if target.Status != model.TargetReserved || target.PaymentURL == "" || target.PaymentExpiresAt == nil || !target.PaymentExpiresAt.After(time.Now()) {
		return fiber.ErrNotFound
	}
	if s.handoffs == nil {
		return fiber.ErrNotFound
	}
	payload, err := s.handoffs.Get(id, uid)
	if err != nil {
		return fiber.ErrNotFound
	}
	c.Set(fiber.HeaderCacheControl, "no-store, private")
	c.Set("Pragma", "no-cache")
	return c.JSON(payload)
}

// completePaymentHandoff is intentionally non-destructive: the user may reopen
// the same reservation in Chrome more than once during its ten-minute validity.
// The handoff expires automatically with the reservation.
func (s *Server) completePaymentHandoff(c *fiber.Ctx) error {
	uid, err := userID(c)
	if err != nil {
		return err
	}
	id, err := parseUUIDParam(c, "id")
	if err != nil {
		return err
	}
	target, err := s.targets.Get(c.UserContext(), uid, id)
	if err != nil {
		return err
	}
	if target.Status != model.TargetReserved || target.PaymentExpiresAt == nil || !target.PaymentExpiresAt.After(time.Now()) {
		return fiber.ErrNotFound
	}
	return c.SendStatus(fiber.StatusNoContent)
}
