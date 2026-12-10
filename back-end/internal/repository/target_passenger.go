package repository

import (
	"context"
	"fmt"

	"railhunter/internal/model"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type TargetPassengerRepository interface {
	ListByTargetID(
		ctx context.Context,
		targetID uuid.UUID,
	) ([]model.TargetPassenger, error)

	Create(ctx context.Context, passenger *model.TargetPassenger) error
	CreateAndIncrementTargetCount(ctx context.Context, passenger *model.TargetPassenger) error
	GetByID(ctx context.Context, id uuid.UUID) (*model.TargetPassenger, error)
	Update(ctx context.Context, passenger *model.TargetPassenger) error
	Delete(ctx context.Context, id uuid.UUID) error
	DeleteAndDecrementTargetCount(ctx context.Context, id uuid.UUID) error
}

type GormTargetPassengerRepository struct {
	db *gorm.DB
}

func NewGormTargetPassengerRepository(db *gorm.DB) *GormTargetPassengerRepository {
	return &GormTargetPassengerRepository{
		db: db,
	}
}

func (r *GormTargetPassengerRepository) ListByTargetID(
	ctx context.Context,
	targetID uuid.UUID,
) ([]model.TargetPassenger, error) {
	var passengers []model.TargetPassenger

	err := r.db.WithContext(ctx).
		Where("target_id = ?", targetID).
		Order("created_at ASC").
		Find(&passengers).
		Error

	if err != nil {
		return nil, fmt.Errorf(
			"list target passengers: %w",
			err,
		)
	}

	return passengers, nil
}

func (r *GormTargetPassengerRepository) GetByID(ctx context.Context, id uuid.UUID) (*model.TargetPassenger, error) {
	var passenger model.TargetPassenger
	if err := r.db.WithContext(ctx).First(&passenger, "id = ?", id).Error; err != nil {
		return nil, err
	}
	return &passenger, nil
}

func (r *GormTargetPassengerRepository) Update(ctx context.Context, passenger *model.TargetPassenger) error {
	return r.db.WithContext(ctx).Save(passenger).Error
}

func (r *GormTargetPassengerRepository) Delete(ctx context.Context, id uuid.UUID) error {
	return r.db.WithContext(ctx).Delete(&model.TargetPassenger{}, "id = ?", id).Error
}

func (r *GormTargetPassengerRepository) Create(
	ctx context.Context,
	passenger *model.TargetPassenger,
) error {
	if err := r.db.WithContext(ctx).
		Create(passenger).
		Error; err != nil {
		return fmt.Errorf(
			"create target passenger: %w",
			err,
		)
	}

	return nil
}

// CreateAndIncrementTargetCount inserts a passenger and increments the owning
// target count atomically, keeping reservation validation consistent.
func (r *GormTargetPassengerRepository) CreateAndIncrementTargetCount(ctx context.Context, passenger *model.TargetPassenger) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(passenger).Error; err != nil {
			return fmt.Errorf("create target passenger: %w", err)
		}
		result := tx.Model(&model.Target{}).Where("id = ?", passenger.TargetID).UpdateColumn("passenger_count", gorm.Expr("passenger_count + 1"))
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected == 0 {
			return gorm.ErrRecordNotFound
		}
		return nil
	})
}

// DeleteAndDecrementTargetCount removes a passenger and updates its target in
// one transaction so the stored count always matches the passenger records.
func (r *GormTargetPassengerRepository) DeleteAndDecrementTargetCount(ctx context.Context, id uuid.UUID) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var passenger model.TargetPassenger
		if err := tx.First(&passenger, "id = ?", id).Error; err != nil {
			return err
		}
		if err := tx.Delete(&model.TargetPassenger{}, "id = ?", id).Error; err != nil {
			return err
		}
		return tx.Model(&model.Target{}).Where("id = ? AND passenger_count > 0", passenger.TargetID).UpdateColumn("passenger_count", gorm.Expr("passenger_count - 1")).Error
	})
}
