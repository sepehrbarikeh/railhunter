package scheduler

import (
	"sync"
	"time"

	"github.com/google/uuid"
)

// Registry makes sure a target has at most one execution queued or running at
// any time, and remembers which of the target's search dates is next.
//
// It is keyed by target only (not target + date): a target with a date range
// used to enqueue one job per date on every scan, so a 2-day range meant two
// back-to-back executions (two logins, two browser windows) every minute.
type Registry struct {
	mu      sync.Mutex
	running map[uuid.UUID]struct{}
	cursor  map[uuid.UUID]int
	started map[uuid.UUID]time.Time
}

func NewRegistry() *Registry {
	return &Registry{
		running: make(map[uuid.UUID]struct{}),
		cursor:  make(map[uuid.UUID]int),
		started: make(map[uuid.UUID]time.Time),
	}
}

// TryStart reserves the target for one execution. It returns false while the
// target is already queued/running or cooling down after a failure.
func (r *Registry) TryStart(targetID uuid.UUID) bool {
	r.mu.Lock()
	defer r.mu.Unlock()

	if _, exists := r.running[targetID]; exists {
		return false
	}

	r.running[targetID] = struct{}{}
	r.started[targetID] = time.Now()
	return true
}

// Running is the number of targets queued or running right now.
func (r *Registry) Running() int {
	r.mu.Lock()
	defer r.mu.Unlock()

	return len(r.running)
}

// LastStart is when the target was last started (zero = never): the target
// that waited longest goes first, so targets take turns when accounts are few.
func (r *Registry) LastStart(targetID uuid.UUID) time.Time {
	r.mu.Lock()
	defer r.mu.Unlock()

	return r.started[targetID]
}

// DateIndex returns which of the target's dates (0..days-1) is searched next.
func (r *Registry) DateIndex(targetID uuid.UUID, days int) int {
	if days <= 0 {
		return 0
	}

	r.mu.Lock()
	defer r.mu.Unlock()

	return r.cursor[targetID] % days
}

// AdvanceDate moves the target on to its next date, so every date gets its
// turn on the following scans.
func (r *Registry) AdvanceDate(targetID uuid.UUID) {
	r.mu.Lock()
	defer r.mu.Unlock()

	r.cursor[targetID]++
}

func (r *Registry) Finish(targetID uuid.UUID) {
	r.mu.Lock()
	defer r.mu.Unlock()

	delete(r.running, targetID)
}
