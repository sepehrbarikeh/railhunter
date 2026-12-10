package dashboard

import (
	"testing"
	"time"
)

func TestCompute(t *testing.T) {
	now := time.Date(2026, 11, 6, 12, 0, 0, 0, Tehran)
	h := func(n int) time.Time { return now.Add(-time.Duration(n) * time.Hour) }
	rows := []Row{
		{UserID: "a", Status: "ACTIVE", Passengers: 2, CreatedAt: h(30), UpdatedAt: h(1)},
		{UserID: "b", Status: "RESERVED", Passengers: 3, CreatedAt: h(30), UpdatedAt: h(2)},
		{UserID: "b", Status: "COMPLETED", Passengers: 2, CreatedAt: h(200), UpdatedAt: h(24 * 9)},
		{UserID: "c", Status: "FAILED", Passengers: 1, CreatedAt: h(30), UpdatedAt: h(3)},
		{UserID: "c", Status: "STOPPED", Passengers: 1, CreatedAt: h(30), UpdatedAt: h(3)},
	}
	s := Compute(rows, now)
	if s.ActiveTargets != 1 || s.ActiveUsers != 2 {
		t.Fatalf("active %d users %d", s.ActiveTargets, s.ActiveUsers)
	}
	if s.Tickets != 5 || s.TicketsDeltaPct == nil || *s.TicketsDeltaPct != 50 {
		t.Fatalf("tickets %d delta %v", s.Tickets, s.TicketsDeltaPct)
	}
	if s.SuccessScope != "today" || s.SuccessPct == nil || *s.SuccessPct != 50 {
		t.Fatalf("success %v %s", s.SuccessPct, s.SuccessScope)
	}
	if len(s.SuccessSeries) != 7 || len(s.TicketsSeries) != 7 {
		t.Fatal("series length")
	}
	if e := Compute(nil, now); e.SuccessPct != nil || e.TicketsDeltaPct != nil {
		t.Fatal("empty input must give nil percentages")
	}
}

func TestLatency(t *testing.T) {
	now := time.Now()
	l := NewLatency(32)
	if avg, _ := l.Summary(now); avg != nil {
		t.Fatal("no traffic must give nil")
	}
	l.Add(10*time.Millisecond, now.Add(-time.Minute))
	l.Add(30*time.Millisecond, now.Add(-2*time.Minute))
	l.Add(500*time.Millisecond, now.Add(-3*time.Hour)) // too old
	avg, series := l.Summary(now)
	if avg == nil || *avg != 20 || len(series) != 12 || series[11] != 20 {
		t.Fatalf("avg %v series %v", avg, series)
	}
}
