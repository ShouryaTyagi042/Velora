package api

import (
	"net/http"

	"github.com/ShouryaTyagi042/Velora/server/internal/auth"
)

const userKey ctxKey = 100

// userID is the signed-in user. Without auth configured (tests of other features), it is 1.
func userID(r *http.Request) int64 {
	if u, ok := r.Context().Value(userKey).(auth.User); ok {
		return u.ID
	}
	return 1
}
