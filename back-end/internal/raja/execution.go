package raja

import (
	"context"
	"fmt"
	"log/slog"
	"time"

	"railhunter/internal/model"
)

type Execution struct {
	Target     *model.Target
	Passengers []Passenger
	Session    *Session
	Filter     TrainFilter
	SearchDate time.Time
}

func NewExecution(
	target *model.Target,
	passengers []Passenger,
	session *Session,
	filter TrainFilter,
	searchDate time.Time,
) *Execution {
	return &Execution{
		Target:     target,
		Passengers: passengers,
		Session:    session,
		Filter:     filter,
		SearchDate: searchDate,
	}
}

func (e *Execution) Run(
	ctx context.Context,
	logger *slog.Logger,
) (*ExecutionResult, error) {

	if err := ctx.Err(); err != nil {
		return nil, err
	}

	if e.Target == nil {
		return nil, fmt.Errorf("execution target is nil")
	}

	if e.Session == nil {
		return nil, fmt.Errorf("execution session is nil")
	}

	if err := e.Login(ctx, logger); err != nil {
		return nil, err
	}

	return e.Search(ctx, logger)
}

func (e *Execution) Login(ctx context.Context, logger *slog.Logger) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	if e.Target == nil {
		return fmt.Errorf("execution target is nil")
	}
	if e.Session == nil {
		return fmt.Errorf("execution session is nil")
	}

	if err := e.Session.Login(ctx); err != nil {
		return fmt.Errorf("login: %w", err)
	}
	return nil
}

func (e *Execution) Search(ctx context.Context, logger *slog.Logger) (*ExecutionResult, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	if e.Target == nil {
		return nil, fmt.Errorf("execution target is nil")
	}
	if e.Session == nil {
		return nil, fmt.Errorf("execution session is nil")
	}

	searchResult, err := e.Session.Search(ctx, e.Target, e.SearchDate)
	if err != nil {
		return nil, fmt.Errorf("search: %w", err)
	}

	train := selectTrain(searchResult.Trains, e.Filter)
	if train == nil {
		return &ExecutionResult{SearchResult: searchResult}, nil
	}

	return &ExecutionResult{SearchResult: searchResult, Train: train}, nil
}

func (e *Execution) Close() error {
	if e.Session == nil {
		return nil
	}

	return e.Session.Close()
}
