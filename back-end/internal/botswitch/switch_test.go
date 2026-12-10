package botswitch

import (
	"context"
	"testing"
	"time"
)

type memStore struct{ s Settings }

func (m *memStore) Load(context.Context) (Settings, error) { return m.s, nil }
func (m *memStore) Save(_ context.Context, s Settings) error {
	m.s = s
	return nil
}

func at(h, m int) time.Time { return time.Date(2026, 1, 1, h, m, 0, 0, tehran) }

func TestSwitchTimer(t *testing.T) {
	now := at(12, 0)
	store := &memStore{}
	sw := New(store)
	sw.now = func() time.Time { return now }

	if !sw.Allowed() || sw.Status().ShutdownAt != nil {
		t.Fatal("bot should run without a timer")
	}
	st, err := sw.In(context.Background(), time.Hour)
	if err != nil || !st.Running || st.RemainingSeconds == nil || *st.RemainingSeconds != 3600 {
		t.Fatalf("status after In: %+v %v", st, err)
	}
	now = now.Add(time.Hour)
	if sw.Allowed() || sw.Status().OffReason != "timer" || sw.Status().RemainingSeconds != nil {
		t.Fatal("bot should be off at the shutdown time")
	}
	sw2 := New(store)
	sw2.now = func() time.Time { return now }
	if err := sw2.Load(context.Background()); err != nil || sw2.Allowed() {
		t.Fatal("restart must keep the bot off")
	}
	if st, _ := sw2.Set(context.Background(), nil); !st.Running || !sw2.Allowed() {
		t.Fatal("clearing the timer must turn the bot on")
	}
}

func TestDailyWindowAcrossMidnight(t *testing.T) {
	now := at(12, 0)
	sw := New(&memStore{})
	sw.now = func() time.Time { return now }

	if _, err := sw.SetDaily(context.Background(), "23:00", "06:00"); err != nil {
		t.Fatal(err)
	}
	cases := []struct {
		h, m int
		run  bool
	}{{12, 0, true}, {22, 59, true}, {23, 0, false}, {0, 30, false}, {5, 59, false}, {6, 0, true}}
	for _, c := range cases {
		if got := sw.Running(at(c.h, c.m)); got != c.run {
			t.Errorf("%02d:%02d running=%v want %v", c.h, c.m, got, c.run)
		}
	}

	now = at(12, 0)
	st := sw.Status()
	if st.NextChangeAt == nil || !st.NextChangeAt.Equal(at(23, 0)) {
		t.Fatalf("next off = %v", st.NextChangeAt)
	}
	now = at(2, 0)
	st = sw.Status()
	if st.Running || st.OffReason != "daily" || st.NextChangeAt == nil || !st.NextChangeAt.Equal(at(6, 0)) {
		t.Fatalf("at 02:00: %+v", st)
	}
}

func TestDailyWindowSameDayAndValidation(t *testing.T) {
	sw := New(&memStore{})
	if _, err := sw.SetDaily(context.Background(), "13:00", "15:00"); err != nil {
		t.Fatal(err)
	}
	if sw.Running(at(14, 0)) || !sw.Running(at(15, 0)) || !sw.Running(at(12, 59)) {
		t.Fatal("same-day window wrong")
	}
	for _, bad := range [][2]string{{"25:00", "06:00"}, {"23:00", ""}, {"10:00", "10:00"}, {"x", "y"}} {
		if _, err := sw.SetDaily(context.Background(), bad[0], bad[1]); err == nil {
			t.Errorf("%v should be rejected", bad)
		}
	}
	if st, err := sw.SetDaily(context.Background(), "", ""); err != nil || st.DailyOffTime != "" || !sw.Running(at(14, 0)) {
		t.Fatal("clearing the daily window failed")
	}
}

func TestDailyKeptWhenTimerChanges(t *testing.T) {
	sw := New(&memStore{})
	sw.now = func() time.Time { return at(12, 0) }
	sw.SetDaily(context.Background(), "23:00", "06:00")
	sw.In(context.Background(), time.Hour)
	sw.Set(context.Background(), nil)
	if sw.Status().DailyOffTime != "23:00" {
		t.Fatal("daily window must survive timer changes")
	}
}
