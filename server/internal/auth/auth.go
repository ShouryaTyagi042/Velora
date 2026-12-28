// Package auth is passwords and sessions: bcrypt for the first, opaque random tokens for the
// second (ADR 008: sessions, not JWT — one user, one server, revocation is a DELETE).
package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"golang.org/x/crypto/bcrypt"
)

const (
	SessionTTL = 30 * 24 * time.Hour
	// A session is pushed forward only when it has less than this left, i.e. at most once a
	// day per session: one write per day, not one per request.
	extendWhenBelow = SessionTTL - 24*time.Hour
	bcryptCost      = 12
	MinPassword     = 8
)

var (
	ErrBadCredentials = errors.New("auth: wrong username or password")
	ErrNoSession      = errors.New("auth: no valid session")
	ErrUserExists     = errors.New("auth: username taken")
)

type User struct {
	ID       int64  `json:"id"`
	Username string `json:"username"`
}

// Store persists users and sessions; postgres and memstore implement it.
type Store interface {
	CreateUser(ctx context.Context, username string, passwordHash []byte) (User, error)
	SetPassword(ctx context.Context, username string, passwordHash []byte) error
	UserByName(ctx context.Context, username string) (User, []byte, error) // ErrBadCredentials if none
	CreateSession(ctx context.Context, userID int64, tokenHash string, expires time.Time) error
	// SessionUser returns the user and expiry of an unexpired session, or ErrNoSession.
	SessionUser(ctx context.Context, tokenHash string, now time.Time) (User, time.Time, error)
	ExtendSession(ctx context.Context, tokenHash string, expires time.Time) error
	DeleteSession(ctx context.Context, tokenHash string) error
	DeleteUserSessions(ctx context.Context, userID int64) error
}

type Service struct {
	Store Store
	Now   func() time.Time
	// Cost is the bcrypt work factor; 0 means 12 (~250 ms on a laptop: slow enough to make
	// guessing expensive, fast enough for a login). Tests set bcrypt.MinCost.
	Cost int

	dummyOnce sync.Once
	dummy     []byte
}

func (s *Service) cost() int {
	if s.Cost > 0 {
		return s.Cost
	}
	return bcryptCost
}

// dummyHash is compared against when the user doesn't exist, so a wrong username takes as
// long as a wrong password: response time doesn't reveal which usernames exist.
func (s *Service) dummyHash() []byte {
	s.dummyOnce.Do(func() {
		s.dummy, _ = bcrypt.GenerateFromPassword([]byte("velora-dummy-password"), s.cost())
	})
	return s.dummy
}

func (s *Service) now() time.Time {
	if s.Now != nil {
		return s.Now()
	}
	return time.Now()
}

// HashToken is how a token is stored and looked up. The token itself is never stored.
func HashToken(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

func newToken() (string, error) {
	var b [32]byte
	if _, err := rand.Read(b[:]); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(b[:]), nil
}

func ValidateUsername(u string) (string, error) {
	u = strings.TrimSpace(u)
	if u == "" || utf8.RuneCountInString(u) > 64 {
		return "", errors.New("username must be 1-64 characters")
	}
	return u, nil
}

func ValidatePassword(p string) error {
	if utf8.RuneCountInString(p) < MinPassword {
		return fmt.Errorf("password must be at least %d characters", MinPassword)
	}
	if len(p) > 72 { // bcrypt silently ignores bytes past 72
		return errors.New("password must be at most 72 bytes")
	}
	return nil
}

// CreateUser hashes the password and stores a new account.
func (s *Service) CreateUser(ctx context.Context, username, password string) (User, error) {
	username, err := ValidateUsername(username)
	if err != nil {
		return User{}, err
	}
	if err := ValidatePassword(password); err != nil {
		return User{}, err
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(password), s.cost())
	if err != nil {
		return User{}, err
	}
	return s.Store.CreateUser(ctx, username, hash)
}

// SetPassword changes a password and signs the user out everywhere.
func (s *Service) SetPassword(ctx context.Context, username, password string) error {
	if err := ValidatePassword(password); err != nil {
		return err
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(password), s.cost())
	if err != nil {
		return err
	}
	if err := s.Store.SetPassword(ctx, username, hash); err != nil {
		return err
	}
	u, _, err := s.Store.UserByName(ctx, username)
	if err != nil {
		return err
	}
	return s.Store.DeleteUserSessions(ctx, u.ID)
}

// Login checks the password and opens a session. It returns the token (shown once).
func (s *Service) Login(ctx context.Context, username, password string) (string, User, time.Time, error) {
	u, hash, err := s.Store.UserByName(ctx, strings.TrimSpace(username))
	if errors.Is(err, ErrBadCredentials) {
		_ = bcrypt.CompareHashAndPassword(s.dummyHash(), []byte(password))
		return "", User{}, time.Time{}, ErrBadCredentials
	}
	if err != nil {
		return "", User{}, time.Time{}, err
	}
	if bcrypt.CompareHashAndPassword(hash, []byte(password)) != nil {
		return "", User{}, time.Time{}, ErrBadCredentials
	}
	token, err := newToken()
	if err != nil {
		return "", User{}, time.Time{}, err
	}
	expires := s.now().Add(SessionTTL)
	if err := s.Store.CreateSession(ctx, u.ID, HashToken(token), expires); err != nil {
		return "", User{}, time.Time{}, err
	}
	return token, u, expires, nil
}

// Authenticate resolves a bearer token to its user, sliding the session forward daily.
func (s *Service) Authenticate(ctx context.Context, token string) (User, error) {
	if token == "" || len(token) > 128 {
		return User{}, ErrNoSession
	}
	h := HashToken(token)
	now := s.now()
	u, expires, err := s.Store.SessionUser(ctx, h, now)
	if err != nil {
		return User{}, err
	}
	if expires.Sub(now) < extendWhenBelow {
		if err := s.Store.ExtendSession(ctx, h, now.Add(SessionTTL)); err != nil {
			return User{}, err
		}
	}
	return u, nil
}

func (s *Service) Logout(ctx context.Context, token string) error {
	return s.Store.DeleteSession(ctx, HashToken(token))
}

// BearerToken extracts the token from "Authorization: Bearer <token>".
func BearerToken(header string) string {
	const prefix = "Bearer "
	if len(header) > len(prefix) && subtle.ConstantTimeCompare([]byte(strings.ToLower(header[:len(prefix)])), []byte("bearer ")) == 1 {
		return strings.TrimSpace(header[len(prefix):])
	}
	return ""
}
