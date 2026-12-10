package model

import "github.com/google/uuid"

// Station is a Raja station, seeded from https://www.raja.ir/assets/File/station.json.
type Station struct {
	ID          uuid.UUID `gorm:"type:uuid;primaryKey" json:"-"`
	Name        string    `gorm:"unique" json:"name"`
	RajaCode    int       `gorm:"unique" json:"raja_code"`
	EnglishName string    `json:"english_name"`
	GroupName   string    `json:"group"`
	TelCode     string    `json:"tel_code"`
	IsCarTicket bool      `json:"is_car_ticket"`
	IsExclusion bool      `json:"is_exclusion"`
	IsActive    bool      `json:"-"`
}
