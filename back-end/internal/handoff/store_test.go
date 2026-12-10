package handoff

import (
	"encoding/json"
	"testing"
	"time"

	"github.com/google/uuid"
	"railhunter/internal/raja"
)

func TestStoreScopesByTargetAndUserAndExpires(t *testing.T) {
	store := NewStore(20 * time.Millisecond)
	userA, userB := uuid.New(), uuid.New()
	targetA, targetB := uuid.New(), uuid.New()
	value := &raja.PaymentHandoff{PaymentURL: "https://www.raja.ir/payment?saleId=x", StorageState: json.RawMessage(`{"cookies":[],"origins":[]}`)}
	store.Save(targetA, userA, value)
	store.Save(targetB, userA, &raja.PaymentHandoff{PaymentURL: "https://www.raja.ir/payment?saleId=y", StorageState: json.RawMessage(`{"cookies":[],"origins":[]}`)})

	got, err := store.Get(targetA, userA)
	if err != nil || got.PaymentURL != value.PaymentURL {
		t.Fatalf("get target A: got=%+v err=%v", got, err)
	}
	if _, err := store.Get(targetA, userB); err == nil {
		t.Fatal("different user must not read handoff")
	}
	// A handoff can be fetched again if the user closes the Raja tab and
	// presses the payment button once more within the reservation window.
	if gotAgain, err := store.Get(targetA, userA); err != nil || gotAgain.PaymentURL != value.PaymentURL {
		t.Fatalf("handoff should remain reusable until expiry: got=%+v err=%v", gotAgain, err)
	}

	time.Sleep(30 * time.Millisecond)
	if _, err := store.Get(targetB, userA); err == nil {
		t.Fatal("expired handoff should not be returned")
	}
}
