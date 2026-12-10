package worker

import (
	"context"
	"log/slog"
	"sync"

	"railhunter/internal/metrics"
	"railhunter/internal/safe"
)

type Worker struct {
	id      int
	logger  *slog.Logger
	handler JobHandler
	limiter *Limiter

	completions chan<- Completion
	metrics     *metrics.Metrics
}

func NewWorker(
	id int,
	logger *slog.Logger,
	handler JobHandler,
	limiter *Limiter,
	completions chan<- Completion,
	metrics *metrics.Metrics,
) *Worker {
	return &Worker{
		id:          id,
		logger:      logger,
		handler:     handler,
		limiter:     limiter,
		completions: completions,
		metrics:     metrics,
	}
}

func (w *Worker) Run(
	ctx context.Context,
	jobs <-chan Job,
	wg *sync.WaitGroup,
) {
	defer wg.Done()

	for {
		select {
		case <-ctx.Done():
			return

		case job, ok := <-jobs:
			if !ok {
				return
			}

			if w.metrics != nil {
				w.metrics.WorkerQueueSize.Dec()
				w.metrics.WorkerActive.Inc()
			}
			err := w.handle(ctx, job)
			if w.metrics != nil {
				w.metrics.WorkerActive.Dec()
				status := "success"
				if err != nil {
					status = "error"
				}
				w.metrics.WorkerJobsTotal.WithLabelValues(status).Inc()
			}
			w.reportCompletion(ctx, Completion{
				Job: job,
				Err: err,
			})
		}
	}
}

// handle runs one job. A panic inside it becomes an error: the job is reported as finished,
// so the scheduler frees the target again and the process keeps running.
func (w *Worker) handle(ctx context.Context, job Job) error {
	return safe.Call(w.logger, "worker job", func() error {
		if w.limiter != nil {
			if err := w.limiter.Acquire(ctx); err != nil {
				return err
			}
			defer w.limiter.Release()
		}

		return w.handler.Handle(ctx, job)
	})
}

func (w *Worker) reportCompletion(ctx context.Context, completion Completion) {
	select {
	case w.completions <- completion:
	case <-ctx.Done():
	}
}
