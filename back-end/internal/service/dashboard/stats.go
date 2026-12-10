// Package dashboard computes the numbers shown on the web dashboard. It only
// depends on the standard library so the maths stays easy to test.
package dashboard

import (
	"math"
	"sync"
	"time"
)

// Tehran has had no daylight saving since 2022; the rest of the code base also uses the fixed offset.
var Tehran = time.FixedZone("Asia/Tehran", 3*3600+1800)

// Row is the part of a target the statistics need.
type Row struct {
	UserID     string
	Status     string // SCHEDULED | ACTIVE | STOPPED | RESERVED | COMPLETED | FAILED
	Passengers int
	CreatedAt  time.Time
	UpdatedAt  time.Time
}

type Stats struct {
	SuccessPct         *int      `json:"success_pct"`   // nil: nothing finished yet
	SuccessScope       string    `json:"success_scope"` // "today" | "all"
	SuccessSeries      []float64 `json:"success_series"`
	Tickets            int       `json:"tickets"`
	TicketsDeltaPct    *int      `json:"tickets_delta_pct"` // nil: no previous week to compare with
	TicketsSeries      []int     `json:"tickets_series"`
	ActiveTargets      int       `json:"active_targets"`
	ActiveTargetSeries []int     `json:"active_targets_series"`
	// ActiveUsers counts users that own a running target (SCHEDULED, ACTIVE or RESERVED). Only meaningful for admins.
	ActiveUsers int `json:"active_users"`
	// Latency of the API as measured by the server itself.
	AvgResponseMS  *float64  `json:"avg_response_ms"`
	ResponseSeries []float64 `json:"response_series_ms"`
}

func won(s string) bool      { return s == "RESERVED" || s == "COMPLETED" }
func finished(s string) bool { return won(s) || s == "FAILED" }
func running(s string) bool  { return s == "SCHEDULED" || s == "ACTIVE" || s == "RESERVED" }

func day(t time.Time) time.Time {
	y, m, d := t.In(Tehran).Date()
	return time.Date(y, m, d, 0, 0, 0, 0, Tehran)
}

// Compute builds the statistics for the given targets. now is injected for tests.
func Compute(rows []Row, now time.Time) Stats {
	const days = 7
	today := day(now)
	dayAt := func(i int) time.Time { return today.AddDate(0, 0, -(days - 1 - i)) } // 0 = oldest

	st := Stats{SuccessScope: "all", SuccessSeries: make([]float64, days), TicketsSeries: make([]int, days), ActiveTargetSeries: make([]int, days)}

	var fin, finWon, todayFin, todayWon int
	users := map[string]bool{}
	var cur, prev int
	for _, r := range rows {
		if r.Status == "ACTIVE" {
			st.ActiveTargets++
		}
		if running(r.Status) {
			users[r.UserID] = true
		}
		if finished(r.Status) {
			fin++
			if won(r.Status) {
				finWon++
			}
			if day(r.UpdatedAt).Equal(today) {
				todayFin++
				if won(r.Status) {
					todayWon++
				}
			}
		}
		if won(r.Status) {
			n := r.Passengers
			if n < 1 {
				n = 1
			}
			st.Tickets += n
			age := now.Sub(r.UpdatedAt)
			switch {
			case age >= 0 && age < 7*24*time.Hour:
				cur += n
			case age >= 7*24*time.Hour && age < 14*24*time.Hour:
				prev += n
			}
			for i := 0; i < days; i++ {
				if day(r.UpdatedAt).Equal(dayAt(i)) {
					st.TicketsSeries[i] += n
				}
			}
		}
		for i := 0; i < days; i++ {
			if day(r.CreatedAt).Equal(dayAt(i)) {
				st.ActiveTargetSeries[i]++
			}
		}
	}
	st.ActiveUsers = len(users)

	base, baseWon := fin, finWon
	if todayFin > 0 {
		st.SuccessScope, base, baseWon = "today", todayFin, todayWon
	}
	if base > 0 {
		p := int(math.Round(float64(baseWon) / float64(base) * 100))
		st.SuccessPct = &p
	}
	if prev > 0 {
		d := int(math.Round(float64(cur-prev) / float64(prev) * 100))
		st.TicketsDeltaPct = &d
	}

	// cumulative success rate per day, back-filled before the first finished target
	known := make([]*float64, days)
	var first *float64
	for i := 0; i < days; i++ {
		end := dayAt(i).AddDate(0, 0, 1)
		var f, w int
		for _, r := range rows {
			if finished(r.Status) && r.UpdatedAt.Before(end) {
				f++
				if won(r.Status) {
					w++
				}
			}
		}
		if f > 0 {
			v := float64(w) / float64(f) * 100
			known[i] = &v
			if first == nil {
				first = &v
			}
		}
	}
	for i := range known {
		switch {
		case known[i] != nil:
			st.SuccessSeries[i] = *known[i]
		case first != nil:
			st.SuccessSeries[i] = *first
		}
	}
	return st
}

// Latency keeps the durations of recent API requests in a ring buffer.
type Latency struct {
	mu   sync.Mutex
	buf  []sample
	next int
	full bool
}
type sample struct {
	at time.Time
	ms float64
}

func NewLatency(size int) *Latency {
	if size < 16 {
		size = 16
	}
	return &Latency{buf: make([]sample, size)}
}

func (l *Latency) Add(d time.Duration, at time.Time) {
	l.mu.Lock()
	l.buf[l.next] = sample{at: at, ms: float64(d.Microseconds()) / 1000}
	l.next = (l.next + 1) % len(l.buf)
	if l.next == 0 {
		l.full = true
	}
	l.mu.Unlock()
}

// Summary returns the average of the last 15 minutes (nil when there was no traffic) and
// 12 five-minute bucket averages for the last hour (oldest first; empty buckets repeat the previous value).
func (l *Latency) Summary(now time.Time) (*float64, []float64) {
	l.mu.Lock()
	n := l.next
	if l.full {
		n = len(l.buf)
	}
	all := make([]sample, n)
	copy(all, l.buf[:n])
	l.mu.Unlock()

	const buckets = 12
	sum := make([]float64, buckets)
	cnt := make([]int, buckets)
	var tot float64
	var tn int
	for _, s := range all {
		age := now.Sub(s.at)
		if age < 0 || age >= buckets*5*time.Minute {
			continue
		}
		i := buckets - 1 - int(age/(5*time.Minute))
		sum[i] += s.ms
		cnt[i]++
		if age < 15*time.Minute {
			tot += s.ms
			tn++
		}
	}
	series := make([]float64, buckets)
	var last float64
	haveLast := false
	for i := range series {
		if cnt[i] > 0 {
			last = sum[i] / float64(cnt[i])
			haveLast = true
		}
		if haveLast {
			series[i] = last
		}
	}
	if tn == 0 {
		return nil, series
	}
	avg := tot / float64(tn)
	return &avg, series
}
