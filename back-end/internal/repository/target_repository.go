package repository

import (
	"context"
	"fmt"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"railhunter/internal/model"
	"time"
)

type TargetRepository interface {
	GetByID(context.Context, uuid.UUID) (*model.Target, error)
	GetByUserID(context.Context, uuid.UUID, uuid.UUID) (*model.Target, error)
	ListByUserID(context.Context, uuid.UUID) ([]model.Target, error)
	ListAll(context.Context) ([]model.Target, error)
	GetCompanyNames(context.Context, uuid.UUID) ([]string, error)
	CompanyIDs(context.Context, []uuid.UUID) (map[uuid.UUID][]uuid.UUID, error)
	Create(context.Context, *model.Target) error
	AddCompanies(context.Context, uuid.UUID, []uuid.UUID) error
	CreateWithCompanies(context.Context, *model.Target, []uuid.UUID) error
	CreateWithCompaniesAndPassengers(context.Context, *model.Target, []uuid.UUID, []model.TargetPassenger) error
	UpdateWithCompanies(context.Context, *model.Target, []uuid.UUID) error
	Delete(context.Context, uuid.UUID) error
	UpdateStatus(context.Context, uuid.UUID, model.TargetStatus) error
	MarkReserved(context.Context, uuid.UUID, time.Time, string) error
	ExpireReservations(context.Context, time.Time) (int64, error)
	ListActive(context.Context) ([]model.Target, error)
	ActivateScheduled(context.Context, time.Time) (int64, error)
}
type GormTargetRepository struct{ db *gorm.DB }

func NewGormTargetRepository(db *gorm.DB) *GormTargetRepository { return &GormTargetRepository{db: db} }
func (g *GormTargetRepository) GetByID(c context.Context, id uuid.UUID) (*model.Target, error) {
	var t model.Target
	err := g.db.WithContext(c).First(&t, "id = ?", id).Error
	return &t, err
}
func (g *GormTargetRepository) GetByUserID(c context.Context, uid, id uuid.UUID) (*model.Target, error) {
	var t model.Target
	err := g.db.WithContext(c).Where("id = ? AND user_id = ?", id, uid).First(&t).Error
	return &t, err
}
func (g *GormTargetRepository) ListByUserID(c context.Context, uid uuid.UUID) ([]model.Target, error) {
	var t []model.Target
	err := g.db.WithContext(c).Where("user_id = ?", uid).Order("created_at ASC").Find(&t).Error
	if err != nil {
		return nil, fmt.Errorf("list user targets: %w", err)
	}
	return t, nil
}
func (g *GormTargetRepository) ListAll(c context.Context) ([]model.Target, error) {
	var t []model.Target
	if err := g.db.WithContext(c).Order("created_at DESC").Find(&t).Error; err != nil {
		return nil, fmt.Errorf("list all targets: %w", err)
	}
	return t, nil
}
func (g *GormTargetRepository) GetCompanyNames(c context.Context, id uuid.UUID) ([]string, error) {
	var n []string
	err := g.db.WithContext(c).Table("target_companies tc").Select("c.name").Joins("JOIN companies c ON c.id = tc.company_id").Where("tc.target_id = ? AND c.is_active = ?", id, true).Pluck("c.name", &n).Error
	return n, err
}

// CompanyIDs returns the selected company IDs of the given targets.
func (g *GormTargetRepository) CompanyIDs(c context.Context, targetIDs []uuid.UUID) (map[uuid.UUID][]uuid.UUID, error) {
	out := make(map[uuid.UUID][]uuid.UUID, len(targetIDs))
	if len(targetIDs) == 0 {
		return out, nil
	}
	var rows []model.TargetCompany
	if err := g.db.WithContext(c).Where("target_id IN ?", targetIDs).Find(&rows).Error; err != nil {
		return nil, fmt.Errorf("list target companies: %w", err)
	}
	for _, r := range rows {
		out[r.TargetID] = append(out[r.TargetID], r.CompanyID)
	}
	return out, nil
}
func (g *GormTargetRepository) Create(c context.Context, t *model.Target) error {
	return g.db.WithContext(c).Create(t).Error
}
func (g *GormTargetRepository) AddCompanies(c context.Context, id uuid.UUID, ids []uuid.UUID) error {
	if len(ids) == 0 {
		return nil
	}
	r := make([]model.TargetCompany, 0, len(ids))
	for _, cid := range ids {
		r = append(r, model.TargetCompany{TargetID: id, CompanyID: cid})
	}
	return g.db.WithContext(c).Create(&r).Error
}
func (g *GormTargetRepository) CreateWithCompanies(c context.Context, t *model.Target, ids []uuid.UUID) error {
	return g.db.WithContext(c).Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(t).Error; err != nil {
			return err
		}
		if len(ids) > 0 {
			r := make([]model.TargetCompany, 0, len(ids))
			for _, id := range ids {
				r = append(r, model.TargetCompany{TargetID: t.ID, CompanyID: id})
			}
			if err := tx.Create(&r).Error; err != nil {
				return err
			}
		}
		return nil
	})
}
func (g *GormTargetRepository) CreateWithCompaniesAndPassengers(c context.Context, t *model.Target, ids []uuid.UUID, ps []model.TargetPassenger) error {
	return g.db.WithContext(c).Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(t).Error; err != nil {
			return err
		}
		if len(ids) > 0 {
			r := make([]model.TargetCompany, 0, len(ids))
			for _, id := range ids {
				r = append(r, model.TargetCompany{TargetID: t.ID, CompanyID: id})
			}
			if err := tx.Create(&r).Error; err != nil {
				return err
			}
		}
		for i := range ps {
			ps[i].ID = uuid.New()
			ps[i].TargetID = t.ID
			if err := tx.Create(&ps[i]).Error; err != nil {
				return err
			}
		}
		return nil
	})
}
func (g *GormTargetRepository) UpdateWithCompanies(c context.Context, t *model.Target, ids []uuid.UUID) error {
	return g.db.WithContext(c).Transaction(func(tx *gorm.DB) error {
		if err := tx.Save(t).Error; err != nil {
			return err
		}
		if err := tx.Where("target_id = ?", t.ID).Delete(&model.TargetCompany{}).Error; err != nil {
			return err
		}
		if len(ids) > 0 {
			r := make([]model.TargetCompany, 0, len(ids))
			for _, id := range ids {
				r = append(r, model.TargetCompany{TargetID: t.ID, CompanyID: id})
			}
			if err := tx.Create(&r).Error; err != nil {
				return err
			}
		}
		return nil
	})
}
func (g *GormTargetRepository) Delete(c context.Context, id uuid.UUID) error {
	return g.db.WithContext(c).Delete(&model.Target{}, "id = ?", id).Error
}
func (g *GormTargetRepository) UpdateStatus(c context.Context, id uuid.UUID, status model.TargetStatus) error {
	updates := map[string]any{"status": status}
	if status != model.TargetScheduled {
		updates["start_at"] = nil
	}
	if status == model.TargetActive {
		// Starting the target again: the old payment link is no longer valid.
		updates["payment_url"] = ""
		updates["payment_expires_at"] = nil
	}
	return g.db.WithContext(c).Model(&model.Target{}).Where("id = ?", id).Updates(updates).Error
}
func (g *GormTargetRepository) MarkReserved(c context.Context, id uuid.UUID, expectedUpdatedAt time.Time, paymentURL string) error {
	expiresAt := time.Now().Add(10 * time.Minute)
	// Compare the target revision captured when this reservation started.
	// If the user edited the target meanwhile, UpdatedAt has changed and this
	// stale reservation is not allowed to put it back into RESERVED.
	return g.db.WithContext(c).Model(&model.Target{}).
		Where("id = ? AND updated_at = ?", id, expectedUpdatedAt).
		Updates(map[string]any{
			"status": model.TargetReserved, "payment_url": paymentURL, "payment_expires_at": expiresAt,
		}).Error
}

// ExpireReservations permanently closes the payment window after ten minutes.
func (g *GormTargetRepository) ExpireReservations(c context.Context, now time.Time) (int64, error) {
	result := g.db.WithContext(c).Model(&model.Target{}).
		Where("status = ? AND payment_expires_at IS NOT NULL AND payment_expires_at <= ?", model.TargetReserved, now).
		Updates(map[string]any{"status": model.TargetCompleted, "payment_url": ""})
	return result.RowsAffected, result.Error
}
func (g *GormTargetRepository) ListActive(c context.Context) ([]model.Target, error) {
	var t []model.Target
	err := g.db.WithContext(c).Where("status = ?", model.TargetActive).Order("created_at ASC").Find(&t).Error
	return t, err
}

// ActivateScheduled starts the scheduled targets whose start time has come.
func (g *GormTargetRepository) ActivateScheduled(c context.Context, now time.Time) (int64, error) {
	result := g.db.WithContext(c).Model(&model.Target{}).
		Where("status = ? AND start_at IS NOT NULL AND start_at <= ?", model.TargetScheduled, now).
		Updates(map[string]any{"status": model.TargetActive, "start_at": nil})
	return result.RowsAffected, result.Error
}
