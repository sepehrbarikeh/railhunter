package accountservice

import (
	"context"
	"fmt"
	"sync"

	"railhunter/internal/metrics"
	"railhunter/internal/model"
	"railhunter/internal/repository"

	"github.com/google/uuid"
)

type AccountService struct {
	repository repository.RajaAccountRepository
	metrics    *metrics.Metrics

	mu   sync.Mutex
	jobs map[uuid.UUID]int // account -> jobs using it right now
}

func NewAccountService(repository repository.RajaAccountRepository, metrics *metrics.Metrics) *AccountService {
	return &AccountService{repository: repository, metrics: metrics, jobs: make(map[uuid.UUID]int)}
}

// Claim hands out the active Raja account that is used by the fewest jobs
// right now. Accounts are shared: with more jobs than accounts, every account
// serves an equal share of them (2 accounts, 4 jobs: two jobs each); the one
// used longest ago goes first on a tie. It fails only without any active account.
func (s *AccountService) Claim(ctx context.Context) (*model.RajaAccount, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	accounts, err := s.repository.List(ctx)
	if err != nil {
		return nil, fmt.Errorf("claim Raja account: %w", err)
	}
	var best *model.RajaAccount
	for i := range accounts {
		a := &accounts[i]
		if !a.IsActive {
			continue
		}
		if best == nil || s.jobs[a.ID] < s.jobs[best.ID] ||
			(s.jobs[a.ID] == s.jobs[best.ID] && lastUsedBefore(a, best)) {
			best = a
		}
	}
	if best == nil {
		if s.metrics != nil {
			s.metrics.AccountClaimTotal.WithLabelValues("error").Inc()
		}
		return nil, fmt.Errorf("claim Raja account: %w", repository.ErrNoAvailableAccount)
	}
	if err := s.repository.MarkInUse(ctx, best.ID); err != nil {
		return nil, err
	}
	s.jobs[best.ID]++
	if s.metrics != nil {
		s.metrics.AccountClaimTotal.WithLabelValues("success").Inc()
		s.metrics.AccountInUse.Inc()
	}
	return best, nil
}

func lastUsedBefore(a, b *model.RajaAccount) bool {
	if a.LastUsedAt == nil {
		return b.LastUsedAt != nil
	}
	return b.LastUsedAt != nil && a.LastUsedAt.Before(*b.LastUsedAt)
}

// Release ends one job's use of the account; the account is only flagged as
// free when no other job uses it.
func (s *AccountService) Release(ctx context.Context, accountID uuid.UUID) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if s.jobs[accountID] > 0 {
		s.jobs[accountID]--
	}
	if s.metrics != nil {
		s.metrics.AccountInUse.Dec()
	}
	if s.jobs[accountID] > 0 {
		return nil
	}
	delete(s.jobs, accountID)
	if err := s.repository.Release(ctx, accountID); err != nil {
		return fmt.Errorf("release Raja account: %w", err)
	}
	return nil
}

func (s *AccountService) GetByID(ctx context.Context, id uuid.UUID) (*model.RajaAccount, error) {
	account, err := s.repository.GetByID(ctx, id)
	if err != nil {
		return nil, fmt.Errorf("get Raja account: %w", err)
	}
	return account, nil
}

func (s *AccountService) GetByUsername(ctx context.Context, username string) (*model.RajaAccount, error) {
	account, err := s.repository.GetByUsername(ctx, username)
	if err != nil {
		return nil, fmt.Errorf("get Raja account by username: %w", err)
	}
	return account, nil
}

func (s *AccountService) Create(ctx context.Context, account *model.RajaAccount) error {
	if err := s.repository.Create(ctx, account); err != nil {
		return fmt.Errorf("create Raja account: %w", err)
	}
	return nil
}

func (s *AccountService) List(ctx context.Context) ([]model.RajaAccount, error) {
	return s.repository.List(ctx)
}

// CountActive is the number of active Raja accounts: how many jobs can run at once.
func (s *AccountService) CountActive(ctx context.Context) (int, error) {
	accounts, err := s.repository.List(ctx)
	if err != nil {
		return 0, err
	}
	n := 0
	for _, a := range accounts {
		if a.IsActive {
			n++
		}
	}
	return n, nil
}
func (s *AccountService) Update(ctx context.Context, a *model.RajaAccount) error {
	return s.repository.Update(ctx, a)
}
func (s *AccountService) Delete(ctx context.Context, id uuid.UUID) error {
	return s.repository.Delete(ctx, id)
}
