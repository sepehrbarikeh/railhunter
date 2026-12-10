package userservice

import (
	"context"
	"errors"
	"fmt"
	"railhunter/internal/model"
	"railhunter/internal/repository"
	"strings"

	"github.com/google/uuid"
)

var (
	ErrCannotDeleteSelf      = errors.New("admins cannot delete their own account")
	ErrCannotDeleteLastAdmin = errors.New("the last admin cannot be deleted")
)

type UserService struct{ repo repository.UserRepository }

func NewUserService(r repository.UserRepository) *UserService       { return &UserService{repo: r} }
func (s *UserService) List(c context.Context) ([]model.User, error) { return s.repo.List(c) }
func (s *UserService) Create(c context.Context, firstName, lastName, phone, password string, isAdmin bool) (*model.User, error) {
	firstName = strings.TrimSpace(firstName)
	lastName = strings.TrimSpace(lastName)
	phone = strings.TrimSpace(phone)
	if firstName == "" || lastName == "" || phone == "" || len(password) < 8 {
		return nil, fmt.Errorf("invalid user credentials")
	}
	u := &model.User{ID: uuid.New(), FirstName: firstName, LastName: lastName, Phone: phone, PasswordHash: password, IsAdmin: isAdmin}
	if err := s.repo.Create(c, u); err != nil {
		return nil, err
	}
	return u, nil
}

// Delete removes a user and everything they own. An admin cannot delete
// themselves, and the last remaining admin can never be deleted.
func (s *UserService) Delete(c context.Context, actorID, id uuid.UUID) error {
	if actorID == id {
		return ErrCannotDeleteSelf
	}
	u, err := s.repo.GetByID(c, id)
	if err != nil {
		return err
	}
	if u.IsAdmin {
		n, err := s.repo.CountAdmins(c)
		if err != nil {
			return err
		}
		if n <= 1 {
			return ErrCannotDeleteLastAdmin
		}
	}
	return s.repo.Delete(c, id)
}
