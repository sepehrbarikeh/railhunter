package raja

import (
	"context"
	"encoding/json"
	"fmt"
	"sync"
	"time"

	"railhunter/internal/model"
	"railhunter/pkg/jalali"
)

// Session is one Raja login in the browser service (its own browser context).
// Login, search and reservation must use the same session: Raja keeps the
// selected train and the logged-in state in it.
type Session struct {
	client  *BrowserClient
	id      string
	account Account

	closeOnce sync.Once
	closeErr  error
}

func (s *Session) Account() Account { return s.account }

// PaymentHandoff contains the Raja browser state needed to resume the exact
// reservation in the user's Chrome. Treat it as a short-lived credential.
type PaymentHandoff struct {
	PaymentURL   string          `json:"payment_url"`
	StorageState json.RawMessage `json:"storage_state"`
}

// FetchPaymentHandoff fetches state from the session-specific browser context.
func (s *Session) FetchPaymentHandoff(ctx context.Context) (*PaymentHandoff, error) {
	callCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	raw, err := s.client.do(callCtx, "GET", "/sessions/"+s.id+"/payment-handoff", nil)
	if err != nil {
		return nil, err
	}
	var handoff PaymentHandoff
	if err := json.Unmarshal(raw, &handoff); err != nil {
		return nil, fmt.Errorf("decode payment handoff: %w", err)
	}
	if handoff.PaymentURL == "" || len(handoff.StorageState) == 0 {
		return nil, fmt.Errorf("browser service returned an incomplete payment handoff")
	}
	return &handoff, nil
}

// Close closes the browser context. It is safe to call more than once.
func (s *Session) Close() error {
	s.closeOnce.Do(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer cancel()

		_, err := s.client.do(ctx, "DELETE", "/sessions/"+s.id, nil)
		if err != nil && !isNotFound(err) {
			s.closeErr = fmt.Errorf("close browser session: %w", err)
		}
	})
	return s.closeErr
}

func (s *Session) Login(ctx context.Context) error {
	callCtx, cancel := context.WithTimeout(ctx, 120*time.Second)
	defer cancel()

	if _, err := s.client.do(callCtx, "POST", "/sessions/"+s.id+"/login", nil); err != nil {
		return fmt.Errorf("login: %w", err)
	}
	return nil
}

type searchBody struct {
	OriginName      string `json:"origin_name"`
	DestinationName string `json:"destination_name"`
	Jalali          struct {
		Year      int    `json:"year"`
		Month     int    `json:"month"`
		MonthName string `json:"month_name"`
		Day       int    `json:"day"`
	} `json:"jalali"`
	PassengerCount int    `json:"passenger_count"`
	PassengerType  string `json:"passenger_type"`
	CharterCoupe   bool   `json:"charter_coupe"`
}

// Search fills Raja's search form for the given travel day and returns the
// train list.
func (s *Session) Search(ctx context.Context, target *model.Target, searchDate time.Time) (*SearchResult, error) {
	jDate := jalali.FromTime(searchDate)

	body := searchBody{
		OriginName:      target.OriginName,
		DestinationName: target.DestinationName,
		PassengerCount:  target.PassengerCount,
		PassengerType:   string(target.PassengerType),
		CharterCoupe:    target.CharterCoupe,
	}
	body.Jalali.Year, body.Jalali.Month, body.Jalali.MonthName, body.Jalali.Day = jDate.Year, jDate.Month, jDate.MonthName(), jDate.Day

	callCtx, cancel := context.WithTimeout(ctx, 150*time.Second)
	defer cancel()

	raw, err := s.client.do(callCtx, "POST", "/sessions/"+s.id+"/search", body)
	if err != nil {
		return nil, fmt.Errorf("search form: %w", err)
	}

	return parseTrainResponse(raw)
}
