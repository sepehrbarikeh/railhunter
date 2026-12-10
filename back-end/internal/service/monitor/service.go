package monitor

import (
	"context"
	"railhunter/internal/metrics"
	"railhunter/internal/repository"
	"time"
)

type Snapshot struct {
	Status        string    `json:"status"`
	Time          time.Time `json:"time"`
	Database      bool      `json:"database"`
	Worker        bool      `json:"worker"`
	Scheduler     bool      `json:"scheduler"`
	RajaProvider  bool      `json:"raja_provider"`
	Metrics       bool      `json:"metrics"`
	ActiveTargets int       `json:"active_targets"`
}
type Service struct {
	targets   repository.TargetRepository
	metrics   *metrics.Metrics
	dbCheck   func(context.Context) error
	worker    func() bool
	scheduler func() bool
	provider  func() bool
}

func NewService(t repository.TargetRepository, m *metrics.Metrics, dbCheck func(context.Context) error, w, s, p func() bool) *Service {
	return &Service{targets: t, metrics: m, dbCheck: dbCheck, worker: w, scheduler: s, provider: p}
}
func (s *Service) Snapshot(c context.Context) (Snapshot, error) {
	dbOK := s.dbCheck(c) == nil
	targets, err := s.targets.ListActive(c)
	if err != nil {
		return Snapshot{}, err
	}
	w, sch, p := s.worker(), s.scheduler(), s.provider()
	status := "ready"
	if !dbOK || !w || !sch || !p {
		status = "degraded"
	}
	return Snapshot{Status: status, Time: time.Now(), Database: dbOK, Worker: w, Scheduler: sch, RajaProvider: p, Metrics: s.metrics != nil, ActiveTargets: len(targets)}, nil
}
