package raja

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"

	"railhunter/internal/model"
)

// fakeBrowserService mimics the Node service API for one reservation.
func fakeBrowserService(t *testing.T, polls *int32) *httptest.Server {
	t.Helper()
	mux := http.NewServeMux()
	mux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) { w.Write([]byte(`{"ok":true}`)) })
	mux.HandleFunc("POST /sessions", func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-Browser-Token") != "secret" {
			w.WriteHeader(401)
			w.Write([]byte(`{"error":{"code":"unauthorized","message":"bad token"}}`))
			return
		}
		w.WriteHeader(201)
		w.Write([]byte(`{"id":"s1"}`))
	})
	mux.HandleFunc("POST /sessions/s1/reserve", func(w http.ResponseWriter, r *http.Request) {
		var body reserveBody
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil || len(body.Passengers) != 1 || body.Passengers[0].BirthDate == "" {
			w.WriteHeader(400)
			return
		}
		w.WriteHeader(202)
	})
	mux.HandleFunc("GET /sessions/s1/payment-handoff", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Write([]byte(`{"payment_url":"https://www.raja.ir/payment?saleId=test","storage_state":{"cookies":[],"origins":[]}}`))
	})
	mux.HandleFunc("GET /sessions/s1/reserve", func(w http.ResponseWriter, r *http.Request) {
		switch atomic.AddInt32(polls, 1) {
		case 1:
			w.Write([]byte(`{"state":"captcha_required"}`))
		case 2:
			w.Write([]byte(`{"state":"payment_ready","payment_url":"https://bank.example/pay"}`))
		default:
			w.Write([]byte(`{"state":"done","payment_url":"https://bank.example/pay"}`))
		}
	})
	mux.HandleFunc("DELETE /sessions/s1", func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(204) })
	return httptest.NewServer(mux)
}

func TestReserveThroughBrowserService(t *testing.T) {
	var polls int32
	srv := fakeBrowserService(t, &polls)
	defer srv.Close()

	client := NewBrowserClient(srv.URL, "secret")
	if err := client.Start(); err != nil {
		t.Fatal(err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()

	session, err := client.NewSession(ctx, Account{Username: "u"}, &ProxyConfig{Server: "http://127.0.0.1:8888"})
	if err != nil {
		t.Fatal(err)
	}
	defer session.Close()

	var captcha, payment, handoffCalls int
	var hookURL string
	res, err := Reserve(ctx, session, &model.Target{}, []Passenger{{NationalID: "1"}},
		&Train{TrainNumber: 1, WagonName: "w", ExitTime: "10:00"}, nil,
		ReserveHooks{OnCaptcha: func(string) { captcha++ }, OnPayment: func(u string) { payment++; hookURL = u }, OnHandoff: func(_ string, h *PaymentHandoff) {
			if h != nil {
				handoffCalls++
			}
		}})
	if err != nil {
		t.Fatal(err)
	}
	if res.PaymentURL != "https://bank.example/pay" || hookURL != res.PaymentURL || captcha != 1 || payment != 1 || handoffCalls != 1 || res.Handoff == nil {
		t.Fatalf("unexpected: %+v captcha=%d payment=%d", res, captcha, payment)
	}
	if err := session.Close(); err != nil {
		t.Fatal(err)
	}
}

func TestBrowserClientMapsErrors(t *testing.T) {
	if _, err := NewBrowserClient("http://127.0.0.1", "").NewSession(context.Background(), Account{}, nil); err == nil {
		t.Fatal("NewSession must reject missing proxy")
	}
	var polls int32
	srv := fakeBrowserService(t, &polls)
	defer srv.Close()

	_, err := NewBrowserClient(srv.URL, "wrong").NewSession(context.Background(), Account{}, &ProxyConfig{Server: "http://127.0.0.1:8888"})
	if err == nil {
		t.Fatal("expected error")
	}
}

func TestFetchStationsRequiresAndSendsProxy(t *testing.T) {
	var gotProxy proxyBody
	mux := http.NewServeMux()
	mux.HandleFunc("POST /stations", func(w http.ResponseWriter, r *http.Request) {
		if err := json.NewDecoder(r.Body).Decode(&gotProxy); err != nil {
			t.Errorf("decode body: %v", err)
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`[{"Code":1,"Name":"تهران"}]`))
	})
	srv := httptest.NewServer(mux)
	defer srv.Close()
	client := NewBrowserClient(srv.URL, "")

	if _, err := client.FetchStations(context.Background(), nil); err == nil {
		t.Fatal("FetchStations must reject missing proxy")
	}
	stations, err := client.FetchStations(context.Background(), &ProxyConfig{Server: "http://127.0.0.1:8888", Username: "u", Password: "p"})
	if err != nil {
		t.Fatal(err)
	}
	if len(stations) != 1 || gotProxy.Server != "http://127.0.0.1:8888" || gotProxy.Username != "u" || gotProxy.Password != "p" {
		t.Fatalf("stations=%+v proxy=%+v", stations, gotProxy)
	}
}
