package repository

import (
	"context"
	"fmt"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"railhunter/internal/model"
)

type NotificationRepository interface {
	ListByUserID(context.Context, uuid.UUID) ([]model.Notification, error)
	GetByUserID(context.Context, uuid.UUID, uuid.UUID) (*model.Notification, error)
	Create(context.Context, *model.Notification) error
	MarkRead(context.Context, uuid.UUID, uuid.UUID) error
}
type GormNotificationRepository struct{ db *gorm.DB }

func NewGormNotificationRepository(db *gorm.DB) *GormNotificationRepository {
	return &GormNotificationRepository{db: db}
}
func (r *GormNotificationRepository) ListByUserID(c context.Context, uid uuid.UUID) ([]model.Notification, error) {
	var n []model.Notification
	err := r.db.WithContext(c).Where("user_id = ?", uid).Order("created_at DESC").Find(&n).Error
	return n, err
}
func (r *GormNotificationRepository) GetByUserID(c context.Context, uid, id uuid.UUID) (*model.Notification, error) {
	var n model.Notification
	err := r.db.WithContext(c).Where("id = ? AND user_id = ?", id, uid).First(&n).Error
	if err != nil {
		return nil, fmt.Errorf("get notification: %w", err)
	}
	return &n, nil
}
func (r *GormNotificationRepository) Create(c context.Context, n *model.Notification) error {
	return r.db.WithContext(c).Create(n).Error
}
func (r *GormNotificationRepository) MarkRead(c context.Context, uid, id uuid.UUID) error {
	return r.db.WithContext(c).Model(&model.Notification{}).Where("id = ? AND user_id = ?", id, uid).Update("is_read", true).Error
}
