package api

import (
	"context"
	"errors"
	"net/http"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/auth"
)

type authHandlers struct {
	svc        *auth.Service
	limiter    *RateLimiter
	trustProxy bool
}

type loginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

type loginResponse struct {
	Token     string    `json:"token"`
	ExpiresAt time.Time `json:"expiresAt"`
	User      auth.User `json:"user"`
}

func (h *authHandlers) login(w http.ResponseWriter, r *http.Request) error {
	if ok, wait := h.limiter.Allow("login:" + ClientIP(r, h.trustProxy)); !ok {
		return tooManyRequests(w, wait)
	}
	var req loginRequest
	if err := decode(w, r, &req); err != nil {
		return err
	}
	if req.Username == "" || req.Password == "" {
		return validation("username and password are required")
	}
	token, u, exp, err := h.svc.Login(r.Context(), req.Username, req.Password)
	if errors.Is(err, auth.ErrBadCredentials) {
		return &Error{Status: http.StatusUnauthorized, Code: "unauthorized", Message: "wrong username or password"}
	}
	if err != nil {
		return err
	}
	w.Header().Set("Cache-Control", "no-store")
	respondJSON(w, http.StatusOK, loginResponse{Token: token, ExpiresAt: exp, User: u})
	return nil
}

func (h *authHandlers) logout(w http.ResponseWriter, r *http.Request) error {
	if err := h.svc.Logout(r.Context(), auth.BearerToken(r.Header.Get("Authorization"))); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (h *authHandlers) me(w http.ResponseWriter, r *http.Request) error {
	u, _ := r.Context().Value(userKey).(auth.User)
	respondJSON(w, http.StatusOK, u)
	return nil
}

// publicPaths need no session.
func public(r *http.Request) bool {
	// /metrics guards itself (loopback only): a Prometheus scraper has no session.
	return r.URL.Path == "/health" || r.URL.Path == "/metrics" || (r.Method == http.MethodPost && r.URL.Path == "/api/auth/login")
}

// RequireUser rejects requests without a valid session (except public paths) and puts the
// user in the context for userID(r). Media URLs need it too: the player and image loader send
// the header (a token in the query string would end up in logs and history).
func RequireUser(svc *auth.Service) Middleware {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if public(r) {
				next.ServeHTTP(w, r)
				return
			}
			u, err := svc.Authenticate(r.Context(), auth.BearerToken(r.Header.Get("Authorization")))
			if err != nil {
				if !errors.Is(err, auth.ErrNoSession) {
					writeError(w, r, err)
					return
				}
				w.Header().Set("WWW-Authenticate", `Bearer realm="velora"`)
				writeError(w, r, &Error{Status: http.StatusUnauthorized, Code: "unauthorized", Message: "sign in required"})
				return
			}
			next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), userKey, u)))
		})
	}
}
