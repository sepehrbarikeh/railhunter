package notification

import (
	"context"
	"github.com/google/uuid"
	"railhunter/internal/model"
	"railhunter/internal/repository"
)

type Service struct {
	repo repository.NotificationRepository
}

func NewService(r repository.NotificationRepository) *Service { return &Service{repo: r} }
func (s *Service) List(c context.Context, uid uuid.UUID) ([]model.Notification, error) {
	return s.repo.ListByUserID(c, uid)
}
func (s *Service) Create(c context.Context, n *model.Notification) error {
	if n.ID == uuid.Nil {
		n.ID = uuid.New()
	}
	return s.repo.Create(c, n)
}
func (s *Service) MarkRead(c context.Context, uid, id uuid.UUID) error {
	return s.repo.MarkRead(c, uid, id)
}
