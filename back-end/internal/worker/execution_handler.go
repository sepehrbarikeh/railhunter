package worker

import (
	"context"
	"fmt"
	"log/slog"
	executionservice "railhunter/internal/service/execution_service"
)

type ExecutionHandler struct {
	logger           *slog.Logger
	executionService *executionservice.ExecutionService
}

func NewExecutionHandler(
	logger *slog.Logger,
	executionService *executionservice.ExecutionService,
) *ExecutionHandler {
	return &ExecutionHandler{
		logger:           logger,
		executionService: executionService,
	}
}

func (h *ExecutionHandler) Handle(
	ctx context.Context,
	job Job,
) error {

	_, err := h.executionService.Execute(
		ctx,
		job.TargetID,
		job.SearchDate,
	)
	if err != nil {
		return fmt.Errorf(
			"execute target %s: %w",
			job.TargetID,
			err,
		)
	}

	return nil
}
