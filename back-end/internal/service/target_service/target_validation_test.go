package targetservice

import (
	"errors"
	"testing"
	"time"

	"railhunter/internal/model"
)

func validInput() TargetInput {
	now := time.Now()
	return TargetInput{
		OriginName:          "تهران",
		DestinationName:     "مشهد",
		OriginRajaCode:      1,
		DestinationRajaCode: 191,
		SearchFrom:          now.Add(24 * time.Hour),
		SearchTo:            now.Add(48 * time.Hour),
		PassengerCount:      1,
		PassengerType:       model.PassengerNormal,
	}
}

func TestValidateTargetSearchWindow(t *testing.T) {
	if err := validateTarget(validInput()); err != nil {
		t.Fatalf("valid input rejected: %v", err)
	}

	tests := []struct {
		name   string
		mutate func(*TargetInput)
		want   error
	}{
		{"missing start", func(in *TargetInput) { in.SearchFrom = time.Time{} }, ErrSearchFromRequired},
		{"missing end", func(in *TargetInput) { in.SearchTo = time.Time{} }, ErrSearchToRequired},
		{"end equals start", func(in *TargetInput) { in.SearchTo = in.SearchFrom }, ErrInvalidSearchRange},
		{"end before start", func(in *TargetInput) { in.SearchTo = in.SearchFrom.Add(-time.Hour) }, ErrInvalidSearchRange},
		{"window already over", func(in *TargetInput) {
			in.SearchFrom = time.Now().Add(-48 * time.Hour)
			in.SearchTo = time.Now().Add(-time.Hour)
		}, ErrInvalidSearchRange},
		{"unknown wagon type", func(in *TargetInput) { in.WagonTypes = []string{"COUPE_4"} }, ErrInvalidWagonType},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			in := validInput()
			tt.mutate(&in)
			if err := validateTarget(in); !errors.Is(err, tt.want) {
				t.Fatalf("validateTarget = %v, want %v", err, tt.want)
			}
		})
	}

	// A window that has started but not ended yet is fine (same-day target).
	in := validInput()
	in.SearchFrom = time.Now().Add(-2 * time.Hour)
	in.SearchTo = time.Now().Add(2 * time.Hour)
	if err := validateTarget(in); err != nil {
		t.Fatalf("running window rejected: %v", err)
	}
}
