package raja

import (
	"context"
	"fmt"
	"net/url"
	"sort"
	"sync"
	"time"

	"railhunter/internal/model"

	"github.com/google/uuid"
)

// CaptchaInfo describes a reservation that is waiting for a person to solve
// Raja's picture captcha in the web app.
type CaptchaInfo struct {
	TargetID        uuid.UUID `json:"target_id"`
	UserID          uuid.UUID `json:"user_id"`
	OriginName      string    `json:"origin_name"`
	DestinationName string    `json:"destination_name"`
	Since           time.Time `json:"since"`
}

type captchaEntry struct {
	info    CaptchaInfo
	session *Session
	waiting bool
}

// CaptchaRegistry knows which targets are reserving right now and which of
// them stand at the captcha. The picture challenge itself lives in the browser
// service; this only maps a target to its browser session.
type CaptchaRegistry struct {
	mu      sync.RWMutex
	entries map[uuid.UUID]*captchaEntry
}

func NewCaptchaRegistry() *CaptchaRegistry {
	return &CaptchaRegistry{entries: map[uuid.UUID]*captchaEntry{}}
}

// ActiveCaptchas is the process-wide registry used by Reserve and the HTTP API.
var ActiveCaptchas = NewCaptchaRegistry()

func (r *CaptchaRegistry) register(target *model.Target, s *Session) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.entries[target.ID] = &captchaEntry{
		info:    CaptchaInfo{TargetID: target.ID, UserID: target.UserID, OriginName: target.OriginName, DestinationName: target.DestinationName},
		session: s,
	}
}

func (r *CaptchaRegistry) setWaiting(id uuid.UUID, waiting bool) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if e, ok := r.entries[id]; ok {
		if waiting && !e.waiting {
			e.info.Since = time.Now()
		}
		e.waiting = waiting
	}
}

func (r *CaptchaRegistry) remove(id uuid.UUID) {
	r.mu.Lock()
	defer r.mu.Unlock()
	delete(r.entries, id)
}

// Pending lists the targets that wait for a captcha, oldest first.
func (r *CaptchaRegistry) Pending() []CaptchaInfo {
	r.mu.RLock()
	defer r.mu.RUnlock()
	out := make([]CaptchaInfo, 0, len(r.entries))
	for _, e := range r.entries {
		if e.waiting {
			out = append(out, e.info)
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Since.Before(out[j].Since) })
	return out
}

// Session returns the browser session of a target that waits for a captcha.
func (r *CaptchaRegistry) Session(id uuid.UUID) (*Session, bool) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	e, ok := r.entries[id]
	if !ok || !e.waiting {
		return nil, false
	}
	return e.session, true
}

// CaptchaView returns the browser service's answer for the current challenge
// as raw JSON ({state, challenge?:{id,guide,images}}). `known` is the id of a
// challenge the caller already has: its pictures are then left out.
func (s *Session) CaptchaView(ctx context.Context, known string) ([]byte, error) {
	callCtx, cancel := context.WithTimeout(ctx, 15*time.Second)
	defer cancel()
	path := "/sessions/" + s.id + "/captcha"
	if known != "" {
		path += "?known=" + url.QueryEscape(known)
	}
	return s.client.do(callCtx, "GET", path, nil)
}

// SolveCaptcha sends the tiles the person picked; the browser clicks them and
// confirms. A *APIError with status 409 means the challenge was already replaced.
func (s *Session) SolveCaptcha(ctx context.Context, challengeID string, selected []int) error {
	callCtx, cancel := context.WithTimeout(ctx, 15*time.Second)
	defer cancel()
	if selected == nil {
		selected = []int{}
	}
	body := struct {
		ChallengeID string `json:"challenge_id"`
		Selected    []int  `json:"selected"`
	}{challengeID, selected}
	if _, err := s.client.do(callCtx, "POST", "/sessions/"+s.id+"/captcha", body); err != nil {
		return fmt.Errorf("send captcha answer: %w", err)
	}
	return nil
}
