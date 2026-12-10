package executionservice

import "errors"

var (
	ErrTargetInactive      = errors.New("target is not active")
	ErrDateOutsideTarget   = errors.New("search date is outside target range")
	ErrPassengerCountMatch = errors.New("target passenger count does not match passenger records")
	ErrSearchWindowOver    = errors.New("the target search window is over")
)
