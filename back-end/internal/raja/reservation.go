package raja

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"railhunter/internal/model"
	"railhunter/pkg/jalali"
)

const (
	// CaptchaWaitTimeout is how long the browser keeps showing captcha
	// challenges to the person (in the web app) before giving up. Raja hands
	// out a new challenge after every rejected answer; they are all relayed
	// until one is accepted or this time is over.
	CaptchaWaitTimeout = 10 * time.Minute

	// PaymentHoldTimeout is the maximum validity window for the reservation handoff.
	// Playwright closes its per-target context immediately after exporting state.
	PaymentHoldTimeout = 10 * time.Minute

	// reservePollInterval is how often the browser service is asked for the
	// progress of a running reservation.
	reservePollInterval = time.Second

	// reservePollFailures is how many failed progress requests in a row end
	// the reservation with an error.
	reservePollFailures = 5
)

type ReservationResult struct {
	PaymentURL string
	Handoff    *PaymentHandoff
}

// ReserveHooks lets the caller react to the manual steps of the flow while
// the browser session is still open. Both hooks are optional.
type ReserveHooks struct {
	// OnCaptcha is called when the captcha is waiting for a person in the
	// browser window.
	OnCaptcha func(pageURL string)
	// OnPayment is called when the payment gateway page is reached.
	OnPayment func(paymentURL string)
	// OnHandoff receives session state while the browser session is still alive.
	OnHandoff func(paymentURL string, handoff *PaymentHandoff)
}

type reservePassenger struct {
	Type       string `json:"type"`
	NationalID string `json:"national_id"`
	BirthDate  string `json:"birth_date"` // Jalali, YYYY/MM/DD
	Foreign    bool   `json:"foreign"`
	FirstName  string `json:"first_name,omitempty"`
	LastName   string `json:"last_name,omitempty"`
}

type reserveBody struct {
	Train struct {
		TrainNumber int    `json:"train_number"`
		WagonName   string `json:"wagon_name"`
		ExitTime    string `json:"exit_time"`
	} `json:"train"`
	Passengers         []reservePassenger `json:"passengers"`
	CaptchaWaitSeconds int                `json:"captcha_wait_seconds"`
	HoldSeconds        int                `json:"hold_seconds"`
}

type reserveProgress struct {
	State      string `json:"state"`
	PaymentURL string `json:"payment_url"`
	Error      string `json:"error"`
	ErrorCode  string `json:"error_code"`
}

// Reserve continues in the session that searched: it selects the train, fills
// the passengers, presses the green payment button, waits for the captcha to
// be solved by a person, picks a bank and returns the gateway link. The page
// is then held open until the payment page is left or PaymentHoldTimeout.
func Reserve(
	ctx context.Context,
	session *Session,
	target *model.Target,
	passengers []Passenger,
	train *Train,
	logger *slog.Logger,
	hooks ReserveHooks,
) (*ReservationResult, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}

	if session == nil {
		return nil, fmt.Errorf("session is nil")
	}

	if target == nil {
		return nil, fmt.Errorf("target is nil")
	}

	if train == nil {
		return nil, fmt.Errorf("train is nil")
	}

	body := reserveBody{
		CaptchaWaitSeconds: int(CaptchaWaitTimeout.Seconds()),
		HoldSeconds:        int(PaymentHoldTimeout.Seconds()),
	}
	body.Train.TrainNumber, body.Train.WagonName, body.Train.ExitTime = train.TrainNumber, train.WagonName, train.ExitTime
	for _, p := range passengers {
		body.Passengers = append(body.Passengers, reservePassenger{
			Type:       string(p.Type),
			NationalID: p.NationalID,
			BirthDate:  jalali.FromTime(p.BirthDate).String(),
			Foreign:    p.Foreign,
			FirstName:  p.FirstName,
			LastName:   p.LastName,
		})
	}

	callCtx, cancel := context.WithTimeout(ctx, 30*time.Second)
	_, err := session.client.do(callCtx, "POST", "/sessions/"+session.id+"/reserve", body)
	cancel()
	if err != nil {
		return nil, fmt.Errorf("start reservation: %w", err)
	}

	ActiveCaptchas.register(target, session)
	defer ActiveCaptchas.remove(target.ID)

	var (
		paymentURL     string
		captchaSent    bool
		paymentSent    bool
		paymentHandoff *PaymentHandoff
		failedPolls    int
		ticker         = time.NewTicker(reservePollInterval)
		progressPath   = "/sessions/" + session.id + "/reserve"
	)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case <-ticker.C:
		}

		progress, err := session.reserveProgress(ctx, progressPath)
		if err != nil {
			if ctx.Err() != nil {
				return nil, ctx.Err()
			}
			failedPolls++
			if failedPolls >= reservePollFailures {
				return nil, fmt.Errorf("read reservation progress: %w", err)
			}
			continue
		}
		failedPolls = 0
		ActiveCaptchas.setWaiting(target.ID, progress.State == "captcha_required")

		switch progress.State {
		case "captcha_required":
			if !captchaSent {
				captchaSent = true
				if logger != nil {
					logger.Info("reservation reached captcha stage", "target_id", target.ID, "train_number", train.TrainNumber)
				}
				if hooks.OnCaptcha != nil {
					hooks.OnCaptcha("")
				}
			}

		case "payment_ready", "done":
			paymentURL = progress.PaymentURL
			if !paymentSent {
				paymentSent = true
				// The Node service retains the state in this session only. Fetch it
				// before ExecutionService closes the session. Reservation remains
				// successful even if exporting the handoff fails.
				paymentHandoff, err = session.FetchPaymentHandoff(ctx)
				if err != nil {
					if logger != nil {
						logger.Warn("payment handoff export failed", "target_id", target.ID, "error", err)
					}
					paymentHandoff = nil
				}
				// Save the handoff before marking the target RESERVED, otherwise the
				// UI could expose the payment button during a small race window.
				if hooks.OnHandoff != nil {
					hooks.OnHandoff(paymentURL, paymentHandoff)
				}
				if hooks.OnPayment != nil {
					hooks.OnPayment(paymentURL)
				}
			}
			// The browser service publishes payment_ready and closes its
			// per-target context at that point; it does not transition to done.
			// Return now so the reservation goroutine can release its resources.
			if progress.State == "payment_ready" || progress.State == "done" {
				return &ReservationResult{PaymentURL: paymentURL, Handoff: paymentHandoff}, nil
			}

		case "failed":
			if progress.ErrorCode == "captcha_timeout" {
				return nil, &CaptchaRequiredError{}
			}
			// The gateway link was already handed out: the reservation
			// worked, only the wait on the payment page ended badly.
			if paymentSent {
				return &ReservationResult{PaymentURL: paymentURL}, nil
			}
			return nil, errors.New(progress.Error)
		}
	}
}

func (s *Session) reserveProgress(ctx context.Context, path string) (*reserveProgress, error) {
	callCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()

	raw, err := s.client.do(callCtx, "GET", path, nil)
	if err != nil {
		return nil, err
	}

	var progress reserveProgress
	if err := jsonUnmarshal(raw, &progress); err != nil {
		return nil, err
	}
	return &progress, nil
}
