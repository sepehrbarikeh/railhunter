package reservationservice

import (
	"github.com/google/uuid"
	"railhunter/internal/model"
	"railhunter/internal/raja"
)

type ReservationContext struct {
	TargetID uuid.UUID
	Train    *raja.Train
	Account  *model.RajaAccount
}
