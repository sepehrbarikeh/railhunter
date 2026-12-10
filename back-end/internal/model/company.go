package model

import (
	"time"

	"github.com/google/uuid"
)

type Company struct {
	ID uuid.UUID `gorm:"type:uuid;primaryKey"`

	Name     string `gorm:"unique"`
	IsActive bool

	CreatedAt time.Time
	UpdatedAt time.Time
}

type TargetCompany struct {
	TargetID  uuid.UUID `gorm:"type:uuid;primaryKey"`
	CompanyID uuid.UUID `gorm:"type:uuid;primaryKey"`
}
