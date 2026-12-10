package worker

import "context"

type Limiter struct {
	semaphore chan struct{}
}

func NewLimiter(limit int) *Limiter {
	if limit <= 0 {
		limit = 1
	}

	return &Limiter{
		semaphore: make(chan struct{}, limit),
	}
}

func (l *Limiter) Acquire(ctx context.Context) error {
	select {
	case l.semaphore <- struct{}{}:
		return nil

	case <-ctx.Done():
		return ctx.Err()
	}
}

func (l *Limiter) Release() {
	<-l.semaphore
}
