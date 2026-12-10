package model

import (
	"time"

	"github.com/google/uuid"
)

type TargetPassenger struct {
	ID uuid.UUID `gorm:"type:uuid;primaryKey"`

	TargetID uuid.UUID `gorm:"type:uuid;index"`

	PassengerType PassengerType

	NationalID string
	BirthDate  time.Time
	// IsForeign marks a foreign national: the ID is a passport/foreign number
	// and is not checked as an Iranian national ID.
	IsForeign bool
	// FirstName and LastName are required for foreign nationals and optional for Iranians
	// (typed into Raja only when the site leaves the name boxes empty).
	FirstName string
	LastName  string

	CreatedAt time.Time
	UpdatedAt time.Time
}
