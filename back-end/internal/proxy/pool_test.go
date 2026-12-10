package proxy

import (
	"context"
	"errors"
	"sync"
	"testing"
)

func TestAcquireRejectsEmptyPool(t *testing.T) {
	_, err := NewPool(nil, nil).Acquire(context.Background())
	if !errors.Is(err, ErrNoProxyConfigured) {
		t.Fatalf("got %v, want %v", err, ErrNoProxyConfigured)
	}
}

func TestAcquireSharesSingleProxyAcrossConcurrentTargets(t *testing.T) {
	item := &Proxy{Host: "127.0.0.1", Port: 8888}
	pool := NewPool([]*Proxy{item}, nil)
	const workers = 100
	var wg sync.WaitGroup
	for i := 0; i < workers; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			got, err := pool.Acquire(context.Background())
			if err != nil {
				t.Errorf("Acquire() error = %v", err)
				return
			}
			if got != item {
				t.Errorf("Acquire() = %v, want shared proxy %v", got, item)
			}
		}()
	}
	wg.Wait()
}

func TestAcquireRoundRobinAcrossProxies(t *testing.T) {
	first := &Proxy{Host: "127.0.0.1", Port: 8888}
	second := &Proxy{Host: "127.0.0.2", Port: 8888}
	pool := NewPool([]*Proxy{first, second}, nil)
	for i, want := range []*Proxy{first, second, first, second} {
		got, err := pool.Acquire(context.Background())
		if err != nil {
			t.Fatalf("Acquire() error = %v", err)
		}
		if got != want {
			t.Fatalf("Acquire #%d = %v, want %v", i, got, want)
		}
	}
}

func TestAcquireHonorsCanceledContext(t *testing.T) {
	pool := NewPool([]*Proxy{{Host: "127.0.0.1", Port: 8888}}, nil)
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := pool.Acquire(ctx); !errors.Is(err, context.Canceled) {
		t.Fatalf("got %v, want context canceled", err)
	}
}
