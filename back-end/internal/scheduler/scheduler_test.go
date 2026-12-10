package scheduler

import (
	"testing"
	"time"

	"railhunter/internal/model"
	"railhunter/pkg/jalali"

	"github.com/google/uuid"
)

func at(day, hour, minute int) time.Time {
	return time.Date(2026, time.October, day, hour, minute, 0, 0, jalali.Tehran())
}

func TestSearchDates(t *testing.T) {
	target := model.Target{SearchFrom: at(20, 8, 0), SearchTo: at(22, 20, 0)}

	tests := []struct {
		name string
		now  time.Time
		want []int // days of October
	}{
		{"before the window: every day of it", at(10, 12, 0), []int{20, 21, 22}},
		{"inside the window: today on", at(21, 9, 0), []int{21, 22}},
		{"last day", at(22, 9, 0), []int{22}},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := searchDates(target, tt.now)
			if len(got) != len(tt.want) {
				t.Fatalf("searchDates = %v, want days %v", got, tt.want)
			}
			for i, day := range tt.want {
				if !got[i].Equal(at(day, 0, 0)) {
					t.Fatalf("date %d = %v, want %d Oct", i, got[i], day)
				}
			}
		})
	}
}

func TestRegistryOneJobPerTarget(t *testing.T) {
	r := NewRegistry()
	id := uuid.New()

	if !r.TryStart(id) {
		t.Fatal("first start must succeed")
	}
	if r.TryStart(id) {
		t.Fatal("a target must not start twice while it is queued or running")
	}

	r.Finish(id)
	if !r.TryStart(id) {
		t.Fatal("start must succeed again after the job finished")
	}
}

func TestRegistryDatesTakeTurns(t *testing.T) {
	r := NewRegistry()
	id := uuid.New()

	var got []int
	for i := 0; i < 5; i++ {
		got = append(got, r.DateIndex(id, 3))
		r.AdvanceDate(id)
	}

	want := []int{0, 1, 2, 0, 1}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("date indexes = %v, want %v", got, want)
		}
	}
}
