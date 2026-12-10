package model

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type Target struct {
	ID     uuid.UUID `gorm:"type:uuid;primaryKey"`
	UserID uuid.UUID `gorm:"type:uuid;index"`

	OriginName     string
	OriginRajaCode int

	DestinationName     string
	DestinationRajaCode int

	// SearchFrom and SearchTo are the first and the last MOMENT (date and
	// time, Tehran) a train may depart. A train matches when its departure
	// lies inside [SearchFrom, SearchTo]; days strictly between the two dates
	// are searched all day long.
	SearchFrom     time.Time
	SearchTo       time.Time
	PassengerCount int
	PassengerType  PassengerType
	CharterCoupe   bool

	// StartAt is when a SCHEDULED target starts hunting (nil = started at once).
	StartAt *time.Time

	// WagonTypes holds any number of the values in AllWagonTypes (stored as
	// JSON in one column). Empty means any wagon type.
	WagonTypes []string `gorm:"type:text;serializer:json"`

	// PaymentURL is the bank gateway link, valid only until PaymentExpiresAt.
	PaymentURL       string
	PaymentExpiresAt *time.Time

	// CompanyIDs are the selected transport companies (empty = any). They
	// live in the target_companies table and are filled in by the service.
	CompanyIDs []uuid.UUID `gorm:"-"`

	MaxPrice float64

	Status TargetStatus

	CreatedAt time.Time
	UpdatedAt time.Time
	DeletedAt gorm.DeletedAt `gorm:"index"`
}

type PassengerType string

const (
	PassengerNormal PassengerType = "NORMAL"
	PassengerFemale PassengerType = "FEMALE"
	PassengerMale   PassengerType = "MALE"
)

type TargetStatus string

const (
	TargetScheduled TargetStatus = "SCHEDULED" // waits for StartAt, then becomes ACTIVE
	TargetActive    TargetStatus = "ACTIVE"
	TargetStopped   TargetStatus = "STOPPED"
	TargetReserved  TargetStatus = "RESERVED"
	TargetCompleted TargetStatus = "COMPLETED"
	TargetFailed    TargetStatus = "FAILED"
)

// Wagon types a client can send in Target.WagonTypes. They are matched
// against the "WagonInfo" field of Raja's train list.
const (
	WagonCoupe4 = "کوپه ای 4 نفره"
	WagonCoupe6 = "کوپه ای 6 نفره"
	WagonSalon4 = "سالنی 4 ردیفه"
)

// AllWagonTypes lists the allowed wagon types, in display order.
var AllWagonTypes = []string{WagonCoupe4, WagonCoupe6, WagonSalon4}

// IsValidWagonType reports whether value is one of AllWagonTypes.
func IsValidWagonType(value string) bool {
	for _, wagonType := range AllWagonTypes {
		if value == wagonType {
			return true
		}
	}
	return false
}
