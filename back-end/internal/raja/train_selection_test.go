package raja

import (
	"testing"
	"time"

	"railhunter/pkg/jalali"
)

func tehranTime(year int, month time.Month, day, hour, minute int) time.Time {
	return time.Date(year, month, day, hour, minute, 0, 0, jalali.Tehran())
}

func TestSelectTrainDepartureWindow(t *testing.T) {
	trains := []Train{
		{TrainNumber: 1, ExitTime: "06:30", Cost: 100},
		{TrainNumber: 2, ExitTime: "۱۲:۴۵", Cost: 100}, // Persian digits
		{TrainNumber: 3, ExitTime: "21:00", Cost: 100},
	}

	// The window runs from 20 Oct 10:00 to 22 Oct 20:00.
	from := tehranTime(2026, time.October, 20, 10, 0)
	to := tehranTime(2026, time.October, 22, 20, 0)

	tests := []struct {
		name string
		date time.Time
		want int // expected TrainNumber, 0 = none
	}{
		{"first day: before the start time is skipped", tehranTime(2026, time.October, 20, 0, 0), 2},
		{"middle day: any time", tehranTime(2026, time.October, 21, 0, 0), 1},
		{"last day: after the end time is skipped", tehranTime(2026, time.October, 22, 0, 0), 1},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := selectTrain(trains, TrainFilter{Date: tt.date, DepartFrom: from, DepartTo: to})
			if got == nil || got.TrainNumber != tt.want {
				t.Fatalf("selectTrain = %+v, want train %d", got, tt.want)
			}
		})
	}

	// Only evening trains left on the last day: none fits before 20:00.
	evening := []Train{{TrainNumber: 3, ExitTime: "21:00", Cost: 100}}
	if got := selectTrain(evening, TrainFilter{Date: tehranTime(2026, time.October, 22, 0, 0), DepartFrom: from, DepartTo: to}); got != nil {
		t.Fatalf("selectTrain = %+v, want nil", got)
	}
}

func TestSelectTrainUnreadableDepartureTime(t *testing.T) {
	trains := []Train{{TrainNumber: 1, ExitTime: "?", Cost: 100}}
	from := tehranTime(2026, time.October, 20, 10, 0)
	to := tehranTime(2026, time.October, 22, 20, 0)

	// Inside the window all day long: an unreadable time does not matter.
	if got := selectTrain(trains, TrainFilter{Date: tehranTime(2026, time.October, 21, 0, 0), DepartFrom: from, DepartTo: to}); got == nil {
		t.Fatal("want the train on a middle day")
	}
	// On the first day it could be outside the window: skip it.
	if got := selectTrain(trains, TrainFilter{Date: tehranTime(2026, time.October, 20, 0, 0), DepartFrom: from, DepartTo: to}); got != nil {
		t.Fatalf("selectTrain = %+v, want nil on the first day", got)
	}
}

func TestSelectTrainCombinesFilters(t *testing.T) {
	trains := []Train{
		{TrainNumber: 1, WagonInfo: "کوپه ای 4 نفره", Cost: 900, CompanyName: "رجا", IsDisabled: true},
		{TrainNumber: 2, WagonInfo: "کوپه ای 4 نفره", Cost: 900, CompanyName: "رجا"},
		{TrainNumber: 3, WagonInfo: "کوپه ای 4 نفره", Cost: 500, CompanyName: "فدک"},
		{TrainNumber: 4, WagonInfo: "کوپه‌ای ۴ نفره", Cost: 500, CompanyName: " رجا "}, // Raja-style spelling
		{TrainNumber: 5, WagonInfo: "سالنی 4 ردیفه", Cost: 500, CompanyName: "رجا"},
	}

	filter := TrainFilter{
		MaxPrice:        600,
		WagonTypes:      []string{"کوپه ای 4 نفره", "کوپه ای 6 نفره"},
		FilterByCompany: true,
		CompanyNames:    map[string]struct{}{"رجا": {}},
	}

	got := selectTrain(trains, filter)
	if got == nil || got.TrainNumber != 4 {
		t.Fatalf("selectTrain = %+v, want train 4 (enabled, cheap enough, right wagon and company)", got)
	}
}
