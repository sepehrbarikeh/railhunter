package auth

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"railhunter/internal/model"
	"railhunter/internal/repository"

	"github.com/google/uuid"
)

const (
	passwordIterations = 120_000
	tokenLifetime      = 24 * time.Hour
)

var (
	ErrInvalidCredentials = errors.New("invalid credentials")
	ErrInvalidToken       = errors.New("invalid token")
)

type Service struct {
	users  repository.UserRepository
	secret []byte
}

func NewService(users repository.UserRepository, secret string) *Service {
	return &Service{users: users, secret: []byte(secret)}
}

type Claims struct {
	UserID    uuid.UUID
	ExpiresAt time.Time
}

func (s *Service) User(ctx context.Context, id uuid.UUID) (*model.User, error) {
	return s.users.GetByID(ctx, id)
}

func (s *Service) Login(ctx context.Context, phone, password string) (string, *model.User, error) {
	user, err := s.users.GetByPhone(ctx, strings.TrimSpace(phone))
	if err != nil {
		return "", nil, ErrInvalidCredentials
	}
	if !VerifyPassword(user.PasswordHash, password) {
		return "", nil, ErrInvalidCredentials
	}

	expiresAt := time.Now().Add(tokenLifetime)
	payload := tokenPayload{UserID: user.ID.String(), ExpiresAt: expiresAt.Unix()}
	raw, err := json.Marshal(payload)
	if err != nil {
		return "", nil, fmt.Errorf("marshal token: %w", err)
	}

	encoded := base64.RawURLEncoding.EncodeToString(raw)
	return encoded + "." + s.sign(encoded), user, nil
}

func (s *Service) ParseToken(token string) (*Claims, error) {
	parts := strings.Split(token, ".")
	if len(parts) != 2 || parts[0] == "" || parts[1] == "" {
		return nil, ErrInvalidToken
	}
	expected := s.sign(parts[0])
	if subtle.ConstantTimeCompare([]byte(expected), []byte(parts[1])) != 1 {
		return nil, ErrInvalidToken
	}

	raw, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return nil, ErrInvalidToken
	}
	var payload tokenPayload
	if err := json.Unmarshal(raw, &payload); err != nil {
		return nil, ErrInvalidToken
	}
	id, err := uuid.Parse(payload.UserID)
	if err != nil || id == uuid.Nil || payload.ExpiresAt <= time.Now().Unix() {
		return nil, ErrInvalidToken
	}
	return &Claims{UserID: id, ExpiresAt: time.Unix(payload.ExpiresAt, 0)}, nil
}

func (s *Service) sign(value string) string {
	mac := hmac.New(sha256.New, s.secret)
	_, _ = mac.Write([]byte(value))
	return hex.EncodeToString(mac.Sum(nil))
}

type tokenPayload struct {
	UserID    string `json:"sub"`
	ExpiresAt int64  `json:"exp"`
}

func HashPassword(password string) string {
	salt := make([]byte, 16)
	if _, err := rand.Read(salt); err != nil {
		panic("crypto/rand unavailable")
	}
	digest := derivePassword(password, salt)
	return "pbkdf2-sha256$" + hex.EncodeToString(salt) + "$" + hex.EncodeToString(digest)
}

func VerifyPassword(encoded, password string) bool {
	parts := strings.Split(encoded, "$")
	if len(parts) != 3 || parts[0] != "pbkdf2-sha256" {
		return false
	}
	salt, err := hex.DecodeString(parts[1])
	if err != nil || len(salt) == 0 {
		return false
	}
	expected, err := hex.DecodeString(parts[2])
	if err != nil {
		return false
	}
	actual := derivePassword(password, salt)
	return subtle.ConstantTimeCompare(actual, expected) == 1
}

func derivePassword(password string, salt []byte) []byte {
	// PBKDF2-HMAC-SHA256, implemented here to avoid another runtime dependency.
	var block [4]byte
	block[3] = 1
	mac := hmac.New(sha256.New, []byte(password))
	_, _ = mac.Write(salt)
	_, _ = mac.Write(block[:])
	u := mac.Sum(nil)
	out := append([]byte(nil), u...)
	for i := 1; i < passwordIterations; i++ {
		mac.Reset()
		_, _ = mac.Write(u)
		u = mac.Sum(nil)
		for j := range out {
			out[j] ^= u[j]
		}
	}
	return out
}
