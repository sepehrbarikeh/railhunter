package worker

import (
	"context"
	"time"

	"github.com/google/uuid"
)

type Job struct {
	ID         uuid.UUID
	TargetID   uuid.UUID
	SearchDate time.Time
}

type JobHandler interface {
	Handle(ctx context.Context, job Job) error
}

type Completion struct {
	Job Job
	Err error
}
