package proxy

import (
	"context"
	"errors"
	"sync"

	"railhunter/internal/metrics"
)

var ErrNoProxyConfigured = errors.New("no Raja proxy is configured; refusing direct connection")

// Pool selects a configured proxy for each Raja operation. Proxies are shared:
// selecting one does not reserve it for the lifetime of a target or session.
// This allows concurrent targets to use the same proxy without serializing.
type Pool struct {
	mu      sync.Mutex
	proxies []*Proxy
	next    uint64
	metrics *metrics.Metrics
}

func NewPool(proxies []*Proxy, metrics *metrics.Metrics) *Pool {
	usable := make([]*Proxy, 0, len(proxies))
	for _, candidate := range proxies {
		if candidate != nil {
			usable = append(usable, candidate)
		}
	}
	return &Pool{proxies: usable, metrics: metrics}
}

// Acquire returns a proxy immediately using round-robin selection. It never
// waits for another target and never returns nil as a direct-connect fallback.
// Release is intentionally not part of the lifecycle: proxies are shareable.
func (p *Pool) Acquire(ctx context.Context) (*Proxy, error) {
	if p == nil || len(p.proxies) == 0 {
		return nil, ErrNoProxyConfigured
	}
	if err := ctx.Err(); err != nil {
		return nil, err
	}

	p.mu.Lock()
	candidate := p.proxies[p.next%uint64(len(p.proxies))]
	p.next++
	if p.metrics != nil {
		p.metrics.ProxyUsageTotal.Inc()
	}
	p.mu.Unlock()
	return candidate, nil
}
