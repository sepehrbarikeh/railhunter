package repository

import (
	"context"
	"time"

	"railhunter/internal/model"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type SavedPassengerRepository interface {
	// Upsert stores the passenger for the user, or refreshes the existing entry with the same ID number.
	Upsert(ctx context.Context, userID uuid.UUID, p model.TargetPassenger) error
	// Update rewrites an entry the user owns; it reports gorm.ErrRecordNotFound for a foreign or unknown id.
	Update(ctx context.Context, userID, id uuid.UUID, p model.TargetPassenger) (*model.SavedPassenger, error)
	List(ctx context.Context, userID uuid.UUID) ([]model.SavedPassenger, error)
	Delete(ctx context.Context, userID, id uuid.UUID) error
}

type GormSavedPassengerRepository struct{ db *gorm.DB }

func NewGormSavedPassengerRepository(db *gorm.DB) *GormSavedPassengerRepository {
	return &GormSavedPassengerRepository{db: db}
}

func (r *GormSavedPassengerRepository) Upsert(ctx context.Context, userID uuid.UUID, p model.TargetPassenger) error {
	now := time.Now()
	row := model.SavedPassenger{
		ID: uuid.New(), UserID: userID, NationalID: p.NationalID,
		BirthDate: p.BirthDate, IsForeign: p.IsForeign, FirstName: p.FirstName, LastName: p.LastName,
		LastUsedAt: now, CreatedAt: now, UpdatedAt: now,
	}
	return r.db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "user_id"}, {Name: "national_id"}},
		DoUpdates: clause.AssignmentColumns([]string{"birth_date", "is_foreign", "first_name", "last_name", "last_used_at", "updated_at"}),
	}).Create(&row).Error
}

func (r *GormSavedPassengerRepository) Update(ctx context.Context, userID, id uuid.UUID, p model.TargetPassenger) (*model.SavedPassenger, error) {
	var row model.SavedPassenger
	if err := r.db.WithContext(ctx).Where("user_id = ? AND id = ?", userID, id).First(&row).Error; err != nil {
		return nil, err
	}
	row.NationalID, row.BirthDate, row.IsForeign = p.NationalID, p.BirthDate, p.IsForeign
	row.FirstName, row.LastName, row.UpdatedAt = p.FirstName, p.LastName, time.Now()
	if err := r.db.WithContext(ctx).Save(&row).Error; err != nil {
		return nil, err
	}
	return &row, nil
}

func (r *GormSavedPassengerRepository) List(ctx context.Context, userID uuid.UUID) ([]model.SavedPassenger, error) {
	var out []model.SavedPassenger
	err := r.db.WithContext(ctx).Where("user_id = ?", userID).Order("last_used_at DESC").Find(&out).Error
	return out, err
}

func (r *GormSavedPassengerRepository) Delete(ctx context.Context, userID, id uuid.UUID) error {
	return r.db.WithContext(ctx).Where("user_id = ? AND id = ?", userID, id).Delete(&model.SavedPassenger{}).Error
}
