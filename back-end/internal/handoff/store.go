package handoff

import (
	"encoding/json"
	"errors"
	"sync"
	"time"

	"github.com/google/uuid"
	"railhunter/internal/raja"
)

var ErrNotFound = errors.New("payment handoff not found or expired")

// Payload is returned only to the authenticated owner of the matching target.
type Payload struct {
	PaymentURL   string          `json:"payment_url"`
	StorageState json.RawMessage `json:"storage_state"`
}

type entry struct {
	userID    uuid.UUID
	payload   Payload
	expiresAt time.Time
}

type Store struct {
	mu      sync.Mutex
	entries map[uuid.UUID]entry
	ttl     time.Duration
}

func NewStore(ttl time.Duration) *Store {
	if ttl <= 0 {
		ttl = 10 * time.Minute
	}
	return &Store{entries: make(map[uuid.UUID]entry), ttl: ttl}
}

func (s *Store) Save(targetID, userID uuid.UUID, value *raja.PaymentHandoff) {
	if s == nil || value == nil || targetID == uuid.Nil || userID == uuid.Nil || value.PaymentURL == "" || len(value.StorageState) == 0 {
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	now := time.Now()
	for id, old := range s.entries {
		if now.After(old.expiresAt) {
			delete(s.entries, id)
		}
	}
	s.entries[targetID] = entry{userID: userID, payload: Payload{PaymentURL: value.PaymentURL, StorageState: append(json.RawMessage(nil), value.StorageState...)}, expiresAt: now.Add(s.ttl)}
}

func (s *Store) Get(targetID, userID uuid.UUID) (Payload, error) {
	if s == nil {
		return Payload{}, ErrNotFound
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	e, ok := s.entries[targetID]
	if !ok || time.Now().After(e.expiresAt) || e.userID != userID {
		if ok && time.Now().After(e.expiresAt) {
			delete(s.entries, targetID)
		}
		return Payload{}, ErrNotFound
	}
	return e.payload, nil
}

func (s *Store) Delete(targetID, userID uuid.UUID) error {
	if s == nil {
		return ErrNotFound
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	e, ok := s.entries[targetID]
	if !ok || e.userID != userID {
		return ErrNotFound
	}
	delete(s.entries, targetID)
	return nil
}
