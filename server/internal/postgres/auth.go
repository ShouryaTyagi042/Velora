package postgres

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/auth"
)

// AuthRepo implements auth.Store.
type AuthRepo struct{ db *sql.DB }

func NewAuthRepo(db *sql.DB) *AuthRepo { return &AuthRepo{db: db} }

func (r *AuthRepo) CreateUser(ctx context.Context, username string, hash []byte) (auth.User, error) {
	u := auth.User{Username: username}
	err := r.db.QueryRowContext(ctx, `insert into users (username, password_hash) values ($1, $2) returning id`,
		username, string(hash)).Scan(&u.ID)
	if isUniqueViolation(err) {
		return auth.User{}, auth.ErrUserExists
	}
	return u, err
}

func (r *AuthRepo) SetPassword(ctx context.Context, username string, hash []byte) error {
	res, err := r.db.ExecContext(ctx, `update users set password_hash = $2 where lower(username) = lower($1)`, username, string(hash))
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return auth.ErrBadCredentials
	}
	return nil
}

func (r *AuthRepo) UserByName(ctx context.Context, username string) (auth.User, []byte, error) {
	var (
		u    auth.User
		hash string
	)
	err := r.db.QueryRowContext(ctx, `select id, username, password_hash from users where lower(username) = lower($1)`, username).
		Scan(&u.ID, &u.Username, &hash)
	if errors.Is(err, sql.ErrNoRows) {
		return u, nil, auth.ErrBadCredentials
	}
	return u, []byte(hash), err
}

func (r *AuthRepo) CreateSession(ctx context.Context, userID int64, tokenHash string, expires time.Time) error {
	_, err := r.db.ExecContext(ctx, `insert into sessions (token_hash, user_id, expires_at) values ($1, $2, $3)`, tokenHash, userID, expires)
	return err
}

func (r *AuthRepo) SessionUser(ctx context.Context, tokenHash string, now time.Time) (auth.User, time.Time, error) {
	var (
		u       auth.User
		expires time.Time
	)
	err := r.db.QueryRowContext(ctx, `select u.id, u.username, s.expires_at from sessions s join users u on u.id = s.user_id
		where s.token_hash = $1 and s.expires_at > $2`, tokenHash, now).Scan(&u.ID, &u.Username, &expires)
	if errors.Is(err, sql.ErrNoRows) {
		return u, expires, auth.ErrNoSession
	}
	return u, expires, err
}

func (r *AuthRepo) ExtendSession(ctx context.Context, tokenHash string, expires time.Time) error {
	_, err := r.db.ExecContext(ctx, `update sessions set expires_at = $2 where token_hash = $1`, tokenHash, expires)
	return err
}

func (r *AuthRepo) DeleteSession(ctx context.Context, tokenHash string) error {
	_, err := r.db.ExecContext(ctx, `delete from sessions where token_hash = $1`, tokenHash)
	return err
}

func (r *AuthRepo) DeleteUserSessions(ctx context.Context, userID int64) error {
	_, err := r.db.ExecContext(ctx, `delete from sessions where user_id = $1`, userID)
	return err
}

// DeleteExpiredSessions removes dead sessions; the cleanup job calls it.
func (r *AuthRepo) DeleteExpiredSessions(ctx context.Context, now time.Time) (int64, error) {
	res, err := r.db.ExecContext(ctx, `delete from sessions where expires_at <= $1`, now)
	if err != nil {
		return 0, err
	}
	return res.RowsAffected()
}

// ListUsers returns every account, by id. The scanner matches library folders against it.
func (r *AuthRepo) ListUsers(ctx context.Context) ([]auth.User, error) {
	rows, err := r.db.QueryContext(ctx, `select id, username from users order by id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []auth.User
	for rows.Next() {
		var u auth.User
		if err := rows.Scan(&u.ID, &u.Username); err != nil {
			return nil, err
		}
		out = append(out, u)
	}
	return out, rows.Err()
}
