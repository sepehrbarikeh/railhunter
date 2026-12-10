package sms

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"
)

// DefaultMelipayamakURL is the REST "send" endpoint of the Melipayamak (ملی پیامک) panel.
const DefaultMelipayamakURL = "https://rest.payamak-panel.com/api/SendSMS/SendSMS"

// DefaultMelipayamakPatternURL is the "send by pattern" (الگو / خدماتی) endpoint.
const DefaultMelipayamakPatternURL = "https://rest.payamak-panel.com/api/SendSMS/BaseServiceNumber"

// MelipayamakConfig holds the panel credentials. Username/Password are the
// panel login (or the web-service credentials), From is the sender line number.
type MelipayamakConfig struct {
	Username string
	Password string
	From     string
	// BaseURL overrides DefaultMelipayamakURL (tests, proxies).
	BaseURL string
	// PatternURL overrides DefaultMelipayamakPatternURL (tests, proxies).
	PatternURL string
	Timeout    time.Duration
}

// Enabled reports whether enough settings are present to send messages.
// The sender line (From) is needed only for free-text messages.
func (c MelipayamakConfig) Enabled() bool {
	return strings.TrimSpace(c.Username) != "" && strings.TrimSpace(c.Password) != ""
}

// MelipayamakSender implements Sender on top of the Melipayamak REST API.
type MelipayamakSender struct {
	cfg    MelipayamakConfig
	client *http.Client
}

func NewMelipayamakSender(cfg MelipayamakConfig) *MelipayamakSender {
	if strings.TrimSpace(cfg.BaseURL) == "" {
		cfg.BaseURL = DefaultMelipayamakURL
	}
	if strings.TrimSpace(cfg.PatternURL) == "" {
		cfg.PatternURL = DefaultMelipayamakPatternURL
	}
	if cfg.Timeout <= 0 {
		cfg.Timeout = 15 * time.Second
	}
	return &MelipayamakSender{cfg: cfg, client: &http.Client{Timeout: cfg.Timeout}}
}

type melipayamakRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
	To       string `json:"to"`
	From     string `json:"from"`
	Text     string `json:"text"`
	IsFlash  bool   `json:"isFlash"`
}

type melipayamakPatternRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
	Text     string `json:"text"` // pattern arguments, separated by ";"
	To       string `json:"to"`
	BodyID   string `json:"bodyId"` // the panel expects the pattern code as a JSON string
}

type melipayamakResponse struct {
	Value        string `json:"Value"`
	RetStatus    int    `json:"RetStatus"`
	StrRetStatus string `json:"StrRetStatus"`
}

// NormalizePhone turns +98912…, 0098912…, 98912… and 912… into 0912… .
func NormalizePhone(phone string) string {
	p := strings.Map(func(r rune) rune {
		if r >= '0' && r <= '9' {
			return r
		}
		return -1
	}, phone)
	switch {
	case strings.HasPrefix(p, "0098"):
		p = "0" + p[4:]
	case strings.HasPrefix(p, "98") && len(p) == 12:
		p = "0" + p[2:]
	case strings.HasPrefix(p, "9") && len(p) == 10:
		p = "0" + p
	}
	return p
}

// patternText joins pattern arguments the way the panel expects them (";"
// separated); a ";" inside an argument would shift the following ones.
func patternText(args []string) string {
	clean := make([]string, len(args))
	for i, a := range args {
		clean[i] = strings.TrimSpace(strings.ReplaceAll(a, ";", " "))
	}
	return strings.Join(clean, ";")
}

func (s *MelipayamakSender) Send(ctx context.Context, m Message) error {
	to := NormalizePhone(m.To)
	if len(to) != 11 || !strings.HasPrefix(to, "09") {
		return fmt.Errorf("sms: invalid mobile number %q", m.To)
	}
	var (
		body []byte
		err  error
		url  = s.cfg.BaseURL
	)
	if strings.TrimSpace(m.BodyID) != "" {
		id, convErr := strconv.ParseInt(strings.TrimSpace(m.BodyID), 10, 64)
		if convErr != nil || id <= 0 {
			return fmt.Errorf("sms: invalid pattern code %q", m.BodyID)
		}
		url = s.cfg.PatternURL
		body, err = json.Marshal(melipayamakPatternRequest{
			Username: s.cfg.Username, Password: s.cfg.Password, Text: patternText(m.Args), To: to, BodyID: strconv.FormatInt(id, 10),
		})
	} else {
		if strings.TrimSpace(s.cfg.From) == "" {
			return fmt.Errorf("sms: MELIPAYAMAK_FROM is not set (needed for free-text messages)")
		}
		body, err = json.Marshal(melipayamakRequest{
			Username: s.cfg.Username,
			Password: s.cfg.Password,
			To:       to,
			From:     s.cfg.From,
			Text:     m.Text,
		})
	}
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	resp, err := s.client.Do(req)
	if err != nil {
		return fmt.Errorf("sms: request failed: %w", err)
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<16))
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("sms: provider returned HTTP %d", resp.StatusCode)
	}
	var out melipayamakResponse
	if err := json.Unmarshal(raw, &out); err != nil {
		return fmt.Errorf("sms: unreadable provider response: %w", err)
	}
	// RetStatus 1 = accepted. Other values are provider error codes.
	if out.RetStatus != 1 {
		return fmt.Errorf("sms: provider rejected the message (status %d: %s)", out.RetStatus, out.StrRetStatus)
	}
	return nil
}
