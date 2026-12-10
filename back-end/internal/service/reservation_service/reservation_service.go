package reservationservice

import (
	"context"
	"fmt"
	"log/slog"

	"railhunter/internal/model"
	"railhunter/internal/raja"
)

type ReservationService struct {
	logger *slog.Logger
}

func NewReservationService(logger *slog.Logger) *ReservationService {
	return &ReservationService{logger: logger}
}

// Reserve continues the reservation in the same Raja session that performed
// the search. This is important: the claimed account, cookies and browser
// context must remain the same from login through reservation.
func (s *ReservationService) Reserve(
	ctx context.Context,
	session *raja.Session,
	target *model.Target,
	passengers []raja.Passenger,
	train *raja.Train,
	hooks raja.ReserveHooks,
) (*raja.ReservationResult, error) {
	if session == nil {
		return nil, fmt.Errorf("Raja session is nil")
	}

	if target == nil {
		return nil, fmt.Errorf("target is nil")
	}

	if train == nil {
		return nil, fmt.Errorf("train is nil")
	}

	s.logger.Info(
		"reservation started",
		"target_id", target.ID,
		"train_number", train.TrainNumber,
	)

	result, err := raja.Reserve(
		ctx,
		session,
		target,
		passengers,
		train,
		s.logger,
		hooks,
	)
	if err != nil {
		return nil, fmt.Errorf("reserve Raja train: %w", err)
	}

	return result, nil
}
