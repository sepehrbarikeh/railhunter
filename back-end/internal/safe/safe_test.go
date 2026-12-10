package safe

import (
	"io"
	"log/slog"
	"testing"
)

func TestCallTurnsPanicIntoError(t *testing.T) {
	l := slog.New(slog.NewTextHandler(io.Discard, nil))
	if err := Call(l, "t", func() error { var m map[string]int; m["x"] = 1; return nil }); err == nil {
		t.Fatal("expected an error")
	}
	if err := Call(l, "t", func() error { return nil }); err != nil {
		t.Fatal(err)
	}
	func() { defer Recover(l, "t"); panic("boom") }()
}
