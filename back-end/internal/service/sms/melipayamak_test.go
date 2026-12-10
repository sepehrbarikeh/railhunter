package sms

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestMelipayamakSendsNormalizedNumber(t *testing.T) {
	var got melipayamakRequest
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost || r.Header.Get("Content-Type") != "application/json" {
			t.Errorf("unexpected request %s %s", r.Method, r.Header.Get("Content-Type"))
		}
		_ = json.NewDecoder(r.Body).Decode(&got)
		_, _ = w.Write([]byte(`{"Value":"123","RetStatus":1,"StrRetStatus":"Ok"}`))
	}))
	defer srv.Close()

	s := NewMelipayamakSender(MelipayamakConfig{Username: "u", Password: "p", From: "3000", BaseURL: srv.URL})
	if err := s.Send(context.Background(), Message{To: "+98 912 345 6789", Text: "سلام"}); err != nil {
		t.Fatal(err)
	}
	if got.To != "09123456789" || got.From != "3000" || got.Username != "u" || got.Text != "سلام" {
		t.Fatalf("unexpected payload %+v", got)
	}
}

func TestMelipayamakReportsProviderErrors(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte(`{"Value":"0","RetStatus":2,"StrRetStatus":"Bad credentials"}`))
	}))
	defer srv.Close()
	s := NewMelipayamakSender(MelipayamakConfig{Username: "u", Password: "p", From: "3000", BaseURL: srv.URL})
	if err := s.Send(context.Background(), Message{To: "09123456789", Text: "x"}); err == nil {
		t.Fatal("expected an error for RetStatus != 1")
	}
	if err := s.Send(context.Background(), Message{To: "123", Text: "x"}); err == nil {
		t.Fatal("expected an error for an invalid number")
	}
}

func TestNormalizePhone(t *testing.T) {
	for in, want := range map[string]string{"09123456789": "09123456789", "9123456789": "09123456789", "989123456789": "09123456789", "00989123456789": "09123456789"} {
		if got := NormalizePhone(in); got != want {
			t.Errorf("NormalizePhone(%q)=%q want %q", in, got, want)
		}
	}
}

func TestMelipayamakPattern(t *testing.T) {
	var path string
	var got melipayamakPatternRequest
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		path = r.URL.Path
		_ = json.NewDecoder(r.Body).Decode(&got)
		_, _ = w.Write([]byte(`{"Value":"1","RetStatus":1,"StrRetStatus":"Ok"}`))
	}))
	defer srv.Close()

	s := NewMelipayamakSender(MelipayamakConfig{Username: "u", Password: "p", PatternURL: srv.URL + "/pattern"})
	err := s.Send(context.Background(), Message{To: "09123456789", BodyID: "104348", Args: []string{"تهران", "مشهد;x", "1405/08/28", "06:30"}})
	if err != nil {
		t.Fatal(err)
	}
	if path != "/pattern" || got.BodyID != "104348" || got.Text != "تهران;مشهد x;1405/08/28;06:30" || got.To != "09123456789" {
		t.Fatalf("unexpected pattern request %s %+v", path, got)
	}
	if err := s.Send(context.Background(), Message{To: "09123456789", BodyID: "abc"}); err == nil {
		t.Fatal("non-numeric pattern code must be rejected")
	}
}
