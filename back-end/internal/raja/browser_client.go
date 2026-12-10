package raja

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

// Provider creates Raja browser sessions. The browser itself (Playwright) runs
// in the separate Node service in ./browser; BrowserClient talks to it.
type Provider interface {
	Start() error
	Ready() bool
	NewSession(ctx context.Context, account Account, proxyConfig *ProxyConfig) (*Session, error)
	Close() error
}

// BrowserClient is the HTTP client of the browser service.
type BrowserClient struct {
	baseURL string
	token   string
	http    *http.Client
}

func NewBrowserClient(baseURL, token string) *BrowserClient {
	return &BrowserClient{
		baseURL: strings.TrimRight(strings.TrimSpace(baseURL), "/"),
		token:   token,
		// No overall timeout: every call is bounded by its context. The transport only guards
		// against a browser service that accepts the connection and then never answers.
		http: &http.Client{Transport: newTransport()},
	}
}

// APIError is an error answered by the browser service.
type APIError struct {
	Status  int
	Code    string
	Message string
}

func (e *APIError) Error() string {
	return fmt.Sprintf("browser service: %s (%d %s)", e.Message, e.Status, e.Code)
}

// Start waits (a few seconds) for the browser service to answer.
func (c *BrowserClient) Start() error {
	var lastErr error
	for attempt := 0; attempt < 20; attempt++ {
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		_, lastErr = c.do(ctx, http.MethodGet, "/health", nil)
		cancel()
		if lastErr == nil {
			return nil
		}
		time.Sleep(time.Second)
	}
	return fmt.Errorf("browser service %s is not reachable: %w", c.baseURL, lastErr)
}

// Ready reports whether the browser service answers.
func (c *BrowserClient) Ready() bool {
	if c == nil {
		return false
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	_, err := c.do(ctx, http.MethodGet, "/health", nil)
	return err == nil
}

// Close is a no-op: the browser service owns the browser.
func (c *BrowserClient) Close() error { return nil }

type proxyBody struct {
	Server   string `json:"server"`
	Username string `json:"username,omitempty"`
	Password string `json:"password,omitempty"`
}

type newSessionBody struct {
	Username string     `json:"username"`
	Password string     `json:"password"`
	Phone    string     `json:"phone"`
	Proxy    *proxyBody `json:"proxy,omitempty"`
}

// NewSession opens a browser context (own cookies) for the account.
func (c *BrowserClient) NewSession(ctx context.Context, account Account, proxyConfig *ProxyConfig) (*Session, error) {
	if proxyConfig == nil || strings.TrimSpace(proxyConfig.Server) == "" {
		return nil, fmt.Errorf("create browser session: Raja proxy is required; refusing direct connection")
	}
	body := newSessionBody{Username: account.Username, Password: account.Password, Phone: account.Phone}
	body.Proxy = &proxyBody{Server: proxyConfig.Server, Username: proxyConfig.Username, Password: proxyConfig.Password}

	callCtx, cancel := context.WithTimeout(ctx, 60*time.Second)
	defer cancel()

	raw, err := c.do(callCtx, http.MethodPost, "/sessions", body)
	if err != nil {
		return nil, fmt.Errorf("create browser session: %w", err)
	}

	var created struct {
		ID string `json:"id"`
	}
	if err := json.Unmarshal(raw, &created); err != nil || created.ID == "" {
		return nil, fmt.Errorf("create browser session: unexpected response %q", string(raw))
	}

	return &Session{client: c, id: created.ID, account: account}, nil
}

// FetchStations downloads Raja's station.json through the browser.
func (c *BrowserClient) FetchStations(ctx context.Context, proxyConfig *ProxyConfig) ([]RajaStation, error) {
	if proxyConfig == nil || strings.TrimSpace(proxyConfig.Server) == "" {
		return nil, fmt.Errorf("fetch stations: Raja proxy is required; refusing direct connection")
	}
	callCtx, cancel := context.WithTimeout(ctx, 90*time.Second)
	defer cancel()

	raw, err := c.do(callCtx, http.MethodPost, "/stations", proxyBody{Server: proxyConfig.Server, Username: proxyConfig.Username, Password: proxyConfig.Password})
	if err != nil {
		return nil, fmt.Errorf("fetch stations: %w", err)
	}
	return ParseStationList(string(raw))
}

// do sends one request and returns the response body. Answers with a status
// of 300 or more become an *APIError.
func (c *BrowserClient) do(ctx context.Context, method, path string, in any) ([]byte, error) {
	var reader io.Reader
	if in != nil {
		payload, err := json.Marshal(in)
		if err != nil {
			return nil, fmt.Errorf("encode request: %w", err)
		}
		reader = bytes.NewReader(payload)
	}

	req, err := http.NewRequestWithContext(ctx, method, c.baseURL+path, reader)
	if err != nil {
		return nil, err
	}
	if in != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if c.token != "" {
		req.Header.Set("X-Browser-Token", c.token)
	}

	resp, err := c.http.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("read response: %w", err)
	}

	if resp.StatusCode >= 300 {
		apiErr := &APIError{Status: resp.StatusCode, Code: http.StatusText(resp.StatusCode), Message: strings.TrimSpace(string(raw))}
		var body struct {
			Error struct {
				Code    string `json:"code"`
				Message string `json:"message"`
			} `json:"error"`
		}
		if json.Unmarshal(raw, &body) == nil && body.Error.Message != "" {
			apiErr.Code, apiErr.Message = body.Error.Code, body.Error.Message
		}
		return nil, apiErr
	}

	return raw, nil
}

// isNotFound reports whether err is a 404 of the browser service.
func isNotFound(err error) bool {
	var apiErr *APIError
	return errors.As(err, &apiErr) && apiErr.Status == http.StatusNotFound
}

func jsonUnmarshal(raw []byte, out any) error {
	if err := json.Unmarshal(raw, out); err != nil {
		return fmt.Errorf("decode response %q: %w", string(raw), err)
	}
	return nil
}

func newTransport() http.RoundTripper {
	base, ok := http.DefaultTransport.(*http.Transport)
	if !ok {
		return http.DefaultTransport
	}
	t := base.Clone()
	t.ResponseHeaderTimeout = 4 * time.Minute
	t.MaxIdleConnsPerHost = 16
	t.IdleConnTimeout = 60 * time.Second
	return t
}
