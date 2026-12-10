// Package safe keeps one panic from taking the whole process (and every running hunt) down.
package safe

import (
	"fmt"
	"log/slog"
	"runtime/debug"
)

// Recover logs a panic of the calling goroutine. Use it as `defer safe.Recover(logger, "name")`.
func Recover(logger *slog.Logger, where string) {
	if r := recover(); r != nil {
		logger.Error("panic recovered", "where", where, "panic", fmt.Sprint(r), "stack", string(debug.Stack()))
	}
}

// Call runs fn and turns a panic into an error.
func Call(logger *slog.Logger, where string, fn func() error) (err error) {
	defer func() {
		if r := recover(); r != nil {
			logger.Error("panic recovered", "where", where, "panic", fmt.Sprint(r), "stack", string(debug.Stack()))
			err = fmt.Errorf("panic in %s: %v", where, r)
		}
	}()
	return fn()
}
