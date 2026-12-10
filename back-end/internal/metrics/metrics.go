package metrics

import "github.com/prometheus/client_golang/prometheus"

type Metrics struct {
	ExecutionTotal          *prometheus.CounterVec
	ExecutionDuration       prometheus.Histogram
	SearchTotal             *prometheus.CounterVec
	SearchDuration          prometheus.Histogram
	ReservationTotal        *prometheus.CounterVec
	ReservationDuration     prometheus.Histogram
	TrainFoundTotal         prometheus.Counter
	TrainNotFoundTotal      prometheus.Counter
	ReservationSuccessTotal prometheus.Counter
	ReservationFailureTotal prometheus.Counter
	AccountClaimTotal       *prometheus.CounterVec
	AccountInUse            prometheus.Gauge
	ProxyUsageTotal         prometheus.Counter
	WorkerJobsTotal         *prometheus.CounterVec
	WorkerActive            prometheus.Gauge
	WorkerQueueSize         prometheus.Gauge

	registry *prometheus.Registry
}

func New() *Metrics {
	m := &Metrics{
		ExecutionTotal:          prometheus.NewCounterVec(prometheus.CounterOpts{Name: "railhunter_execution_total", Help: "Total target executions."}, []string{"status"}),
		ExecutionDuration:       prometheus.NewHistogram(prometheus.HistogramOpts{Name: "railhunter_execution_duration_seconds", Help: "Target execution duration in seconds."}),
		SearchTotal:             prometheus.NewCounterVec(prometheus.CounterOpts{Name: "railhunter_search_total", Help: "Total Raja searches."}, []string{"status"}),
		SearchDuration:          prometheus.NewHistogram(prometheus.HistogramOpts{Name: "railhunter_search_duration_seconds", Help: "Raja search duration in seconds."}),
		ReservationTotal:        prometheus.NewCounterVec(prometheus.CounterOpts{Name: "railhunter_reservation_total", Help: "Total reservation attempts."}, []string{"status"}),
		ReservationDuration:     prometheus.NewHistogram(prometheus.HistogramOpts{Name: "railhunter_reservation_duration_seconds", Help: "Reservation duration in seconds."}),
		TrainFoundTotal:         prometheus.NewCounter(prometheus.CounterOpts{Name: "railhunter_train_found_total", Help: "Total executions that found an eligible train."}),
		TrainNotFoundTotal:      prometheus.NewCounter(prometheus.CounterOpts{Name: "railhunter_train_not_found_total", Help: "Total executions without an eligible train."}),
		ReservationSuccessTotal: prometheus.NewCounter(prometheus.CounterOpts{Name: "railhunter_reservation_success_total", Help: "Total successful reservations."}),
		ReservationFailureTotal: prometheus.NewCounter(prometheus.CounterOpts{Name: "railhunter_reservation_failure_total", Help: "Total failed reservations."}),
		AccountClaimTotal:       prometheus.NewCounterVec(prometheus.CounterOpts{Name: "railhunter_account_claim_total", Help: "Total Raja account claim attempts."}, []string{"status"}),
		AccountInUse:            prometheus.NewGauge(prometheus.GaugeOpts{Name: "railhunter_account_in_use", Help: "Currently leased Raja accounts."}),
		ProxyUsageTotal:         prometheus.NewCounter(prometheus.CounterOpts{Name: "railhunter_proxy_usage_total", Help: "Total proxy selections for Raja operations."}),
		WorkerJobsTotal:         prometheus.NewCounterVec(prometheus.CounterOpts{Name: "railhunter_worker_jobs_total", Help: "Total worker jobs handled."}, []string{"status"}),
		WorkerActive:            prometheus.NewGauge(prometheus.GaugeOpts{Name: "railhunter_worker_active", Help: "Currently active worker jobs."}),
		WorkerQueueSize:         prometheus.NewGauge(prometheus.GaugeOpts{Name: "railhunter_worker_queue_size", Help: "Current worker queue size."}),
		registry:                prometheus.NewRegistry(),
	}

	m.registry.MustRegister(
		m.ExecutionTotal, m.ExecutionDuration,
		m.SearchTotal, m.SearchDuration,
		m.ReservationTotal, m.ReservationDuration,
		m.TrainFoundTotal, m.TrainNotFoundTotal,
		m.ReservationSuccessTotal, m.ReservationFailureTotal,
		m.AccountClaimTotal, m.AccountInUse, m.ProxyUsageTotal,
		m.WorkerJobsTotal, m.WorkerActive, m.WorkerQueueSize,
	)

	return m
}

func (m *Metrics) Registry() *prometheus.Registry { return m.registry }
