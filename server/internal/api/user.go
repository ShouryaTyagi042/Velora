package api

import "net/http"

// userID is the requesting user. Everyone is user 1 until M11 adds sessions.
func userID(r *http.Request) int64 {
	if id, ok := r.Context().Value(userKey).(int64); ok {
		return id
	}
	return 1
}

const userKey ctxKey = 100
