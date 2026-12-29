package memstore

import (
	"cmp"
	"context"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/auth"
)

type session struct {
	userID  int64
	expires time.Time
}

// Auth is an in-memory auth.Store for tests.
type Auth struct {
	mu       sync.Mutex
	nextID   int64
	users    map[string]auth.User // by lower(username)
	hashes   map[int64][]byte
	sessions map[string]session
}

func NewAuth() *Auth {
	return &Auth{users: map[string]auth.User{}, hashes: map[int64][]byte{}, sessions: map[string]session{}}
}

func (a *Auth) CreateUser(ctx context.Context, name string, hash []byte) (auth.User, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	k := strings.ToLower(name)
	if _, ok := a.users[k]; ok {
		return auth.User{}, auth.ErrUserExists
	}
	a.nextID++
	u := auth.User{ID: a.nextID, Username: name}
	a.users[k], a.hashes[u.ID] = u, hash
	return u, nil
}

func (a *Auth) SetPassword(ctx context.Context, name string, hash []byte) error {
	a.mu.Lock()
	defer a.mu.Unlock()
	u, ok := a.users[strings.ToLower(name)]
	if !ok {
		return auth.ErrBadCredentials
	}
	a.hashes[u.ID] = hash
	return nil
}

func (a *Auth) UserByName(ctx context.Context, name string) (auth.User, []byte, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	u, ok := a.users[strings.ToLower(name)]
	if !ok {
		return u, nil, auth.ErrBadCredentials
	}
	return u, a.hashes[u.ID], nil
}

func (a *Auth) CreateSession(ctx context.Context, userID int64, h string, exp time.Time) error {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.sessions[h] = session{userID, exp}
	return nil
}

func (a *Auth) SessionUser(ctx context.Context, h string, now time.Time) (auth.User, time.Time, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	s, ok := a.sessions[h]
	if !ok || !s.expires.After(now) {
		return auth.User{}, time.Time{}, auth.ErrNoSession
	}
	for _, u := range a.users {
		if u.ID == s.userID {
			return u, s.expires, nil
		}
	}
	return auth.User{}, time.Time{}, auth.ErrNoSession
}

func (a *Auth) ExtendSession(ctx context.Context, h string, exp time.Time) error {
	a.mu.Lock()
	defer a.mu.Unlock()
	if s, ok := a.sessions[h]; ok {
		s.expires = exp
		a.sessions[h] = s
	}
	return nil
}

func (a *Auth) DeleteSession(ctx context.Context, h string) error {
	a.mu.Lock()
	defer a.mu.Unlock()
	delete(a.sessions, h)
	return nil
}

func (a *Auth) DeleteUserSessions(ctx context.Context, userID int64) error {
	a.mu.Lock()
	defer a.mu.Unlock()
	for h, s := range a.sessions {
		if s.userID == userID {
			delete(a.sessions, h)
		}
	}
	return nil
}

// ListUsers returns every account, by id.
func (a *Auth) ListUsers(ctx context.Context) ([]auth.User, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	out := make([]auth.User, 0, len(a.users))
	for _, u := range a.users {
		out = append(out, u)
	}
	slices.SortFunc(out, func(x, y auth.User) int { return cmp.Compare(x.ID, y.ID) })
	return out, nil
}
