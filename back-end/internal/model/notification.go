package model

import (
	"github.com/google/uuid"
	"time"
)

type Notification struct {
	ID        uuid.UUID `gorm:"type:uuid;primaryKey"`
	UserID    uuid.UUID `gorm:"type:uuid;index"`
	Type      string
	Title     string
	Message   string
	IsRead    bool
	CreatedAt time.Time
}
