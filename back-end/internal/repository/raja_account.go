package repository

import (
	"context"
	"errors"
	"fmt"
	"time"

	"railhunter/internal/model"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

var (
	ErrRajaAccountNotFound = errors.New("Raja account not found")
	ErrNoAvailableAccount  = errors.New("no available Raja account")
)

type RajaAccountRepository interface {
	GetByID(ctx context.Context, id uuid.UUID) (*model.RajaAccount, error)
	GetByUsername(ctx context.Context, username string) (*model.RajaAccount, error)
	List(ctx context.Context) ([]model.RajaAccount, error)
	Update(ctx context.Context, account *model.RajaAccount) error
	Delete(ctx context.Context, id uuid.UUID) error
	Create(ctx context.Context, account *model.RajaAccount) error
	MarkInUse(ctx context.Context, id uuid.UUID) error
	Release(ctx context.Context, id uuid.UUID) error
	ReleaseAll(ctx context.Context) error
}

type GormRajaAccountRepository struct{ db *gorm.DB }

func NewGormRajaAccountRepository(db *gorm.DB) *GormRajaAccountRepository {
	return &GormRajaAccountRepository{db: db}
}

func (r *GormRajaAccountRepository) GetByID(ctx context.Context, id uuid.UUID) (*model.RajaAccount, error) {
	var account model.RajaAccount
	err := r.db.WithContext(ctx).First(&account, "id = ?", id).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrRajaAccountNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("get Raja account by id: %w", err)
	}
	return &account, nil
}

func (r *GormRajaAccountRepository) GetByUsername(ctx context.Context, username string) (*model.RajaAccount, error) {
	var account model.RajaAccount
	err := r.db.WithContext(ctx).Where("username = ?", username).First(&account).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrRajaAccountNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("get Raja account by username: %w", err)
	}
	return &account, nil
}

func (r *GormRajaAccountRepository) List(ctx context.Context) ([]model.RajaAccount, error) {
	var a []model.RajaAccount
	if err := r.db.WithContext(ctx).Order("created_at DESC").Find(&a).Error; err != nil {
		return nil, fmt.Errorf("list Raja accounts: %w", err)
	}
	return a, nil
}
func (r *GormRajaAccountRepository) Update(ctx context.Context, a *model.RajaAccount) error {
	return r.db.WithContext(ctx).Save(a).Error
}
func (r *GormRajaAccountRepository) Delete(ctx context.Context, id uuid.UUID) error {
	return r.db.WithContext(ctx).Delete(&model.RajaAccount{}, "id = ? AND in_use = ?", id, false).Error
}

func (r *GormRajaAccountRepository) Create(ctx context.Context, account *model.RajaAccount) error {
	if err := r.db.WithContext(ctx).Create(account).Error; err != nil {
		return fmt.Errorf("create Raja account: %w", err)
	}
	return nil
}

// MarkInUse flags the account as used right now and stamps its last use.
func (r *GormRajaAccountRepository) MarkInUse(ctx context.Context, id uuid.UUID) error {
	if err := r.db.WithContext(ctx).Model(&model.RajaAccount{}).
		Where("id = ?", id).Updates(map[string]any{"in_use": true, "last_used_at": time.Now()}).Error; err != nil {
		return fmt.Errorf("mark Raja account in use: %w", err)
	}
	return nil
}

func (r *GormRajaAccountRepository) Release(ctx context.Context, id uuid.UUID) error {
	if err := r.db.WithContext(ctx).Model(&model.RajaAccount{}).
		Where("id = ?", id).Update("in_use", false).Error; err != nil {
		return fmt.Errorf("release Raja account: %w", err)
	}
	return nil
}

// ReleaseAll clears every in_use flag. Call once at startup (single instance) to recover accounts leaked by a previous crash.
func (r *GormRajaAccountRepository) ReleaseAll(ctx context.Context) error {
	if err := r.db.WithContext(ctx).Model(&model.RajaAccount{}).
		Where("in_use = ?", true).Update("in_use", false).Error; err != nil {
		return fmt.Errorf("release all Raja accounts: %w", err)
	}
	return nil
}
