package model

import (
	"time"

	"github.com/google/uuid"
)

type RajaAccount struct {
	ID uuid.UUID `gorm:"type:uuid;primaryKey"`

	Username string `gorm:"unique"`
	Password string
	Phone    string

	IsActive   bool
	InUse      bool
	LastUsedAt *time.Time

	CreatedAt time.Time
	UpdatedAt time.Time
}
