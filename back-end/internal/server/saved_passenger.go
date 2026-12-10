package server

import (
	"context"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"railhunter/internal/model"
	targetservice "railhunter/internal/service/target_service"
)

// SetSavedPassengers connects the per-user passenger address book.
func (s *Server) SetSavedPassengers(r savedPassengerStore) { s.saved = r }

// rememberPassengers is best effort: a failure is logged and never breaks the request.
func (s *Server) rememberPassengers(uid uuid.UUID, ps ...model.TargetPassenger) {
	if s.saved == nil {
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	for _, p := range ps {
		if err := s.saved.Upsert(ctx, uid, p); err != nil {
			s.logger.Error("saving passenger failed", "error", err)
		}
	}
}

func (s *Server) listSavedPassengers(c *fiber.Ctx) error {
	uid, err := userID(c)
	if err != nil {
		return err
	}
	if s.saved == nil {
		return c.JSON([]model.SavedPassenger{})
	}
	out, err := s.saved.List(c.UserContext(), uid)
	if err != nil {
		return err
	}
	if out == nil {
		out = []model.SavedPassenger{}
	}
	return c.JSON(out)
}

func (s *Server) createSavedPassenger(c *fiber.Ctx) error {
	uid, err := userID(c)
	if err != nil {
		return err
	}
	p, err := s.decodePassenger(c)
	if err != nil {
		return err
	}
	if err := targetservice.ValidatePassenger(p); err != nil {
		return err
	}
	if s.saved == nil {
		return fiber.ErrServiceUnavailable
	}
	if err := s.ensureNewSavedPassenger(c, uid, uuid.Nil, p.NationalID); err != nil {
		return err
	}
	if err := s.saved.Upsert(c.UserContext(), uid, p); err != nil {
		return err
	}
	return s.listSavedPassengers(c)
}

func (s *Server) updateSavedPassenger(c *fiber.Ctx) error {
	uid, err := userID(c)
	if err != nil {
		return err
	}
	id, err := parseUUIDParam(c, "id")
	if err != nil {
		return err
	}
	p, err := s.decodePassenger(c)
	if err != nil {
		return err
	}
	if err := targetservice.ValidatePassenger(p); err != nil {
		return err
	}
	if s.saved == nil {
		return fiber.ErrServiceUnavailable
	}
	if err := s.ensureNewSavedPassenger(c, uid, id, p.NationalID); err != nil {
		return err
	}
	out, err := s.saved.Update(c.UserContext(), uid, id, p)
	if err != nil {
		return err
	}
	return c.JSON(out)
}

// ensureNewSavedPassenger rejects an ID number that another entry of the user's list already has,
// so adding the same person twice shows an error instead of a silent "saved".
func (s *Server) ensureNewSavedPassenger(c *fiber.Ctx, uid, exceptID uuid.UUID, nationalID string) error {
	list, err := s.saved.List(c.UserContext(), uid)
	if err != nil {
		return err
	}
	want := targetservice.NormalizePassengerID(nationalID)
	for _, p := range list {
		if p.ID != exceptID && targetservice.NormalizePassengerID(p.NationalID) == want {
			return targetservice.ErrDuplicatePassenger
		}
	}
	return nil
}

func (s *Server) deleteSavedPassenger(c *fiber.Ctx) error {
	uid, err := userID(c)
	if err != nil {
		return err
	}
	id, err := parseUUIDParam(c, "id")
	if err != nil {
		return err
	}
	if s.saved != nil {
		if err := s.saved.Delete(c.UserContext(), uid, id); err != nil {
			return err
		}
	}
	return c.SendStatus(fiber.StatusNoContent)
}

type savedPassengerStore interface {
	Upsert(context.Context, uuid.UUID, model.TargetPassenger) error
	Update(context.Context, uuid.UUID, uuid.UUID, model.TargetPassenger) (*model.SavedPassenger, error)
	List(context.Context, uuid.UUID) ([]model.SavedPassenger, error)
	Delete(context.Context, uuid.UUID, uuid.UUID) error
}
