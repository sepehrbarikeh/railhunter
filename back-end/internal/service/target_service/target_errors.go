package targetservice

import "errors"

var (
	ErrTargetCannotBePaused  = errors.New("target cannot be paused")
	ErrTargetCannotBeResumed = errors.New("target cannot be resumed")
	ErrPassengerNotFound     = errors.New("passenger not found")
	ErrInvalidWagonType      = errors.New("invalid wagon type")
	ErrSearchRangeExpired    = errors.New("the search window is over, edit the target dates first")
)
