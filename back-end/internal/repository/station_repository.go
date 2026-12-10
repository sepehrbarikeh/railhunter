package repository

import (
	"context"
	"fmt"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"railhunter/internal/model"
)

type StationRepository interface {
	ListActive(ctx context.Context) ([]model.Station, error)
	Count(ctx context.Context) (int64, error)
	// Upsert inserts the station or, when its raja_code already exists,
	// refreshes its Raja-provided fields (is_active is left untouched).
	Upsert(ctx context.Context, station *model.Station) error
}

type GormStationRepository struct{ db *gorm.DB }

func NewGormStationRepository(db *gorm.DB) *GormStationRepository {
	return &GormStationRepository{db: db}
}

func (r *GormStationRepository) ListActive(ctx context.Context) ([]model.Station, error) {
	var stations []model.Station
	if err := r.db.WithContext(ctx).
		Where("is_active = ?", true).
		Order("name ASC").
		Find(&stations).Error; err != nil {
		return nil, fmt.Errorf("list stations: %w", err)
	}
	return stations, nil
}

func (r *GormStationRepository) Count(ctx context.Context) (int64, error) {
	var count int64
	if err := r.db.WithContext(ctx).Model(&model.Station{}).Count(&count).Error; err != nil {
		return 0, fmt.Errorf("count stations: %w", err)
	}
	return count, nil
}

func (r *GormStationRepository) Upsert(ctx context.Context, station *model.Station) error {
	if station.ID == uuid.Nil {
		station.ID = uuid.New()
	}

	err := r.db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns: []clause.Column{{Name: "raja_code"}},
		DoUpdates: clause.AssignmentColumns([]string{
			"name", "english_name", "group_name", "tel_code", "is_car_ticket", "is_exclusion",
		}),
	}).Create(station).Error
	if err != nil {
		return fmt.Errorf("upsert station %d: %w", station.RajaCode, err)
	}
	return nil
}
