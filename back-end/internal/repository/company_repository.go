package repository

import (
	"context"
	"errors"
	"fmt"

	"railhunter/internal/model"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

var ErrInvalidCompanySelection = errors.New("one or more companies are invalid or inactive")

type CompanyRepository interface {
	GetByID(ctx context.Context, id uuid.UUID) (*model.Company, error)
	GetByIDs(ctx context.Context, ids []uuid.UUID) ([]model.Company, error)
	GetByTargetID(ctx context.Context, targetID uuid.UUID) ([]model.Company, error)
	ListActive(ctx context.Context) ([]model.Company, error)
	ValidateIDs(ctx context.Context, ids []uuid.UUID) error
}

type GormCompanyRepository struct {
	db *gorm.DB
}

func NewGormCompanyRepository(db *gorm.DB) *GormCompanyRepository {
	return &GormCompanyRepository{
		db: db,
	}
}

func (r *GormCompanyRepository) GetByID(
	ctx context.Context,
	id uuid.UUID,
) (*model.Company, error) {
	var company model.Company

	if err := r.db.WithContext(ctx).
		First(&company, "id = ?", id).
		Error; err != nil {
		return nil, fmt.Errorf("get company: %w", err)
	}

	return &company, nil
}

func (r *GormCompanyRepository) GetByIDs(
	ctx context.Context,
	ids []uuid.UUID,
) ([]model.Company, error) {
	var companies []model.Company

	if len(ids) == 0 {
		return companies, nil
	}

	if err := r.db.WithContext(ctx).
		Where("id IN ?", ids).
		Where("is_active = ?", true).
		Find(&companies).
		Error; err != nil {
		return nil, fmt.Errorf("get companies: %w", err)
	}

	return companies, nil
}

func (r *GormCompanyRepository) GetByTargetID(
	ctx context.Context,
	targetID uuid.UUID,
) ([]model.Company, error) {
	var companies []model.Company

	err := r.db.WithContext(ctx).
		Joins(
			"JOIN target_companies tc ON tc.company_id = companies.id",
		).
		Where("tc.target_id = ?", targetID).
		Where("companies.is_active = ?", true).
		Find(&companies).
		Error

	if err != nil {
		return nil, fmt.Errorf(
			"get target companies: %w",
			err,
		)
	}

	return companies, nil
}
func (r *GormCompanyRepository) ListActive(ctx context.Context) ([]model.Company, error) {
	var companies []model.Company
	if err := r.db.WithContext(ctx).Where("is_active = ?", true).Order("name ASC").Find(&companies).Error; err != nil {
		return nil, fmt.Errorf("list active companies: %w", err)
	}
	return companies, nil
}

func (r *GormCompanyRepository) ValidateIDs(
	ctx context.Context,
	ids []uuid.UUID,
) error {
	if len(ids) == 0 {
		return nil
	}

	var count int64
	if err := r.db.WithContext(ctx).
		Model(&model.Company{}).
		Where("id IN ?", ids).
		Where("is_active = ?", true).
		Count(&count).Error; err != nil {
		return fmt.Errorf("validate companies: %w", err)
	}

	if count != int64(len(ids)) {
		return ErrInvalidCompanySelection
	}

	return nil
}
