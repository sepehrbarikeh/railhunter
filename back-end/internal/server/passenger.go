package server

import (
	targetservice "railhunter/internal/service/target_service"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"railhunter/internal/model"
)

type passengerRequest struct {
	PassengerType model.PassengerType `json:"passenger_type"`
	NationalID    string              `json:"national_id"`
	BirthDate     string              `json:"birth_date"`
	IsForeign     bool                `json:"is_foreign"`
	FirstName     string              `json:"first_name"`
	LastName      string              `json:"last_name"`
}

func (r passengerRequest) model() (model.TargetPassenger, error) {
	d, err := time.Parse("2006-01-02", strings.TrimSpace(r.BirthDate))
	if err != nil {
		return model.TargetPassenger{}, err
	}
	passengerType := r.PassengerType
	if passengerType == "" {
		passengerType = model.PassengerNormal
	}
	return model.TargetPassenger{
		PassengerType: passengerType,
		NationalID:    targetservice.NormalizePassengerID(r.NationalID),
		BirthDate:     d,
		IsForeign:     r.IsForeign,
		FirstName:     strings.TrimSpace(r.FirstName),
		LastName:      strings.TrimSpace(r.LastName),
	}, nil
}

func (s *Server) decodePassenger(c *fiber.Ctx) (model.TargetPassenger, error) {
	var req passengerRequest
	if err := c.BodyParser(&req); err != nil {
		return model.TargetPassenger{}, fiber.ErrBadRequest
	}
	passenger, err := req.model()
	if err != nil {
		return model.TargetPassenger{}, fiber.ErrBadRequest
	}
	return passenger, nil
}

func (s *Server) listPassengers(c *fiber.Ctx) error {
	uid, err := s.targetUserID(c)
	if err != nil {
		return err
	}
	tid, err := parseUUIDParam(c, "id")
	if err != nil {
		return err
	}
	out, err := s.targets.ListPassengers(c.UserContext(), uid, tid)
	if err != nil {
		return err
	}
	return c.JSON(out)
}
func (s *Server) createPassenger(c *fiber.Ctx) error {
	uid, err := s.targetUserID(c)
	if err != nil {
		return err
	}
	tid, err := parseUUIDParam(c, "id")
	if err != nil {
		return err
	}
	passenger, err := s.decodePassenger(c)
	if err != nil {
		return err
	}
	out, err := s.targets.CreatePassenger(c.UserContext(), uid, tid, passenger)
	if err != nil {
		return err
	}
	s.rememberPassengers(uid, *out)
	if s.cancelTarget != nil {
		s.cancelTarget(tid)
	}
	return c.Status(fiber.StatusCreated).JSON(out)
}
func (s *Server) getPassenger(c *fiber.Ctx) error {
	uid, err := s.targetUserID(c)
	if err != nil {
		return err
	}
	tid, err := parseUUIDParam(c, "id")
	if err != nil {
		return err
	}
	pid, err := parseUUIDParam(c, "passengerID")
	if err != nil {
		return err
	}
	out, err := s.targets.GetPassenger(c.UserContext(), uid, tid, pid)
	if err != nil {
		return err
	}
	return c.JSON(out)
}
func (s *Server) updatePassenger(c *fiber.Ctx) error {
	uid, err := s.targetUserID(c)
	if err != nil {
		return err
	}
	tid, err := parseUUIDParam(c, "id")
	if err != nil {
		return err
	}
	pid, err := parseUUIDParam(c, "passengerID")
	if err != nil {
		return err
	}
	passenger, err := s.decodePassenger(c)
	if err != nil {
		return err
	}
	out, err := s.targets.UpdatePassenger(c.UserContext(), uid, tid, pid, passenger)
	if err != nil {
		return err
	}
	s.rememberPassengers(uid, *out)
	if s.cancelTarget != nil {
		s.cancelTarget(tid)
	}
	return c.JSON(out)
}
func (s *Server) deletePassenger(c *fiber.Ctx) error {
	uid, err := s.targetUserID(c)
	if err != nil {
		return err
	}
	tid, err := parseUUIDParam(c, "id")
	if err != nil {
		return err
	}
	pid, err := parseUUIDParam(c, "passengerID")
	if err != nil {
		return err
	}
	if err := s.targets.DeletePassenger(c.UserContext(), uid, tid, pid); err != nil {
		return err
	}
	if s.cancelTarget != nil {
		s.cancelTarget(tid)
	}
	return c.SendStatus(fiber.StatusNoContent)
}
