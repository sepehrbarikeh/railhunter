package raja

import (
	"time"

	"railhunter/internal/model"
)

type Passenger struct {
	Type       model.PassengerType
	NationalID string
	BirthDate  time.Time
	Foreign    bool
	FirstName  string
	LastName   string
}
