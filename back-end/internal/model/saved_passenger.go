package model

import (
	"time"

	"github.com/google/uuid"
)

// SavedPassenger is a user's address-book entry. Every passenger the user
// enters on a target is remembered here (one row per user + ID number), so it
// can be picked again for later targets. Deleting a target does not touch it.
type SavedPassenger struct {
	ID uuid.UUID `gorm:"type:uuid;primaryKey"`

	UserID     uuid.UUID `gorm:"type:uuid;uniqueIndex:idx_saved_passenger_user_nid"`
	NationalID string    `gorm:"uniqueIndex:idx_saved_passenger_user_nid"`

	BirthDate time.Time
	IsForeign bool
	FirstName string
	LastName  string

	LastUsedAt time.Time
	CreatedAt  time.Time
	UpdatedAt  time.Time
}
