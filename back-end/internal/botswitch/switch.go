// Package botswitch is the bot-wide on/off control.
//
// The bot is "off" when EITHER
//   - the one-off shutdown time was reached (stays off until changed), or
//   - the current Tehran time is inside the daily off window
//     (DailyOff -> DailyOn, e.g. 23:00 -> 06:00, may cross midnight).
//
// While the bot is off no new job is planned and a job that has not started
// yet is dropped. A reservation that is already in progress (waiting for the
// captcha, payment page) is NOT killed. Settings are stored in the database,
// so a restart does not change them.
package botswitch

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"sync"
	"time"
)

// ErrBotStopped is returned for work that was dropped because the bot is off.
var ErrBotStopped = errors.New("the bot is switched off")

// ErrInvalidDaily is returned for a malformed daily window.
var ErrInvalidDaily = errors.New("daily_off_time and daily_on_time must both be HH:MM and different")

// tehran is a fixed UTC+03:30 zone (Iran has no DST), no tzdata needed.
var tehran = time.FixedZone("Asia/Tehran", 3*3600+30*60)

// Settings is what is persisted.
type Settings struct {
	ShutdownAt *time.Time
	DailyOff   string // "HH:MM" Tehran, "" = no daily window
	DailyOn    string
}

type Store interface {
	Load(ctx context.Context) (Settings, error)
	Save(ctx context.Context, s Settings) error
}

type Status struct {
	Running          bool       `json:"running"`
	OffReason        string     `json:"off_reason,omitempty"` // "timer" | "daily"
	ShutdownAt       *time.Time `json:"shutdown_at"`
	RemainingSeconds *int64     `json:"remaining_seconds"`
	DailyOffTime     string     `json:"daily_off_time"`
	DailyOnTime      string     `json:"daily_on_time"`
	// NextChangeAt is when the daily window switches the bot on/off next.
	NextChangeAt *time.Time `json:"next_change_at"`
}

type Switch struct {
	store Store
	now   func() time.Time

	mu sync.RWMutex
	s  Settings
}

func New(store Store) *Switch { return &Switch{store: store, now: time.Now} }

// Load reads the stored settings. Call it once at start.
func (s *Switch) Load(ctx context.Context) error {
	st, err := s.store.Load(ctx)
	if err != nil {
		return err
	}
	if _, _, err := parseDaily(st.DailyOff, st.DailyOn); err != nil {
		st.DailyOff, st.DailyOn = "", ""
	}
	s.mu.Lock()
	s.s = st
	s.mu.Unlock()
	return nil
}

// parseMinutes turns "HH:MM" into minutes after midnight.
func parseMinutes(v string) (int, error) {
	t, err := time.Parse("15:04", strings.TrimSpace(v))
	if err != nil {
		return 0, ErrInvalidDaily
	}
	return t.Hour()*60 + t.Minute(), nil
}

// parseDaily validates the pair; both empty = no daily window.
func parseDaily(off, on string) (offMin, onMin int, err error) {
	if off == "" && on == "" {
		return -1, -1, nil
	}
	if offMin, err = parseMinutes(off); err != nil {
		return 0, 0, err
	}
	if onMin, err = parseMinutes(on); err != nil {
		return 0, 0, err
	}
	if offMin == onMin {
		return 0, 0, ErrInvalidDaily
	}
	return offMin, onMin, nil
}

// inDailyWindow reports whether minute-of-day m lies in [off, on).
func inDailyWindow(m, off, on int) bool {
	if off < on {
		return m >= off && m < on
	}
	return m >= off || m < on // crosses midnight
}

func (s *Switch) reason(at time.Time) string {
	if s.s.ShutdownAt != nil && !at.Before(*s.s.ShutdownAt) {
		return "timer"
	}
	if off, on, err := parseDaily(s.s.DailyOff, s.s.DailyOn); err == nil && off >= 0 {
		l := at.In(tehran)
		if inDailyWindow(l.Hour()*60+l.Minute(), off, on) {
			return "daily"
		}
	}
	return ""
}

// Running reports whether the bot may work at the given moment.
func (s *Switch) Running(at time.Time) bool {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.reason(at) == ""
}

// Allowed is Running for the current time.
func (s *Switch) Allowed() bool { return s.Running(s.now()) }

// nextDaily returns the next moment (after at) the daily window flips.
func nextDaily(at time.Time, off, on int, offNow bool) time.Time {
	target := off
	if offNow {
		target = on
	}
	l := at.In(tehran)
	d := time.Date(l.Year(), l.Month(), l.Day(), target/60, target%60, 0, 0, tehran)
	if !d.After(at) {
		d = d.AddDate(0, 0, 1)
	}
	return d
}

// Status describes the switch for the API.
func (s *Switch) Status() Status {
	now := s.now()
	s.mu.RLock()
	defer s.mu.RUnlock()

	reason := s.reason(now)
	st := Status{Running: reason == "", OffReason: reason, DailyOffTime: s.s.DailyOff, DailyOnTime: s.s.DailyOn}
	if s.s.ShutdownAt != nil {
		at := *s.s.ShutdownAt
		st.ShutdownAt = &at
		if now.Before(at) {
			remaining := int64(at.Sub(now).Seconds())
			st.RemainingSeconds = &remaining
		}
	}
	if off, on, err := parseDaily(s.s.DailyOff, s.s.DailyOn); err == nil && off >= 0 && reason != "timer" {
		n := nextDaily(now, off, on, reason == "daily")
		st.NextChangeAt = &n
	}
	return st
}

func (s *Switch) save(ctx context.Context, next Settings) (Status, error) {
	if err := s.store.Save(ctx, next); err != nil {
		return Status{}, err
	}
	s.mu.Lock()
	s.s = next
	s.mu.Unlock()
	return s.Status(), nil
}

func (s *Switch) current() Settings {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.s
}

// Set stores a new one-off shutdown time; nil removes it. A time in the past
// switches the bot off immediately. The daily window is kept.
func (s *Switch) Set(ctx context.Context, at *time.Time) (Status, error) {
	next := s.current()
	next.ShutdownAt = at
	return s.save(ctx, next)
}

// In sets the one-off shutdown time to now + d.
func (s *Switch) In(ctx context.Context, d time.Duration) (Status, error) {
	at := s.now().Add(d)
	return s.Set(ctx, &at)
}

// SetDaily sets the daily off window (Tehran "HH:MM"): the bot is off from
// off until on every day. Both empty removes it. The one-off timer is kept.
func (s *Switch) SetDaily(ctx context.Context, off, on string) (Status, error) {
	off, on = strings.TrimSpace(off), strings.TrimSpace(on)
	if _, _, err := parseDaily(off, on); err != nil {
		return Status{}, fmt.Errorf("%w", err)
	}
	next := s.current()
	next.DailyOff, next.DailyOn = off, on
	return s.save(ctx, next)
}
