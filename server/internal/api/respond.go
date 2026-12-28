package api

import (
	"encoding/json"
	"log/slog"
	"net/http"
)

// HandlerE is a handler that returns an error instead of writing one. ServeHTTP turns the
// error into the envelope, so every failure looks the same on the wire.
type HandlerE func(w http.ResponseWriter, r *http.Request) error

func (h HandlerE) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if err := h(w, r); err != nil {
		writeError(w, r, err)
	}
}

type envelope struct {
	Error envelopeBody `json:"error"`
}

type envelopeBody struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

func writeError(w http.ResponseWriter, r *http.Request, err error) {
	e := toAPIError(err)
	level := slog.LevelDebug
	if e.Status >= 500 {
		level = slog.LevelError
	}
	slog.Log(r.Context(), level, "request failed", "err", err, "status", e.Status, "request_id", RequestIDFrom(r.Context()))
	if e.Status == http.StatusServiceUnavailable && w.Header().Get("Retry-After") == "" {
		w.Header().Set("Retry-After", "5")
	}
	if e.Status >= 400 {
		w.Header().Set("Cache-Control", "no-store")
	}
	respondJSON(w, e.Status, envelope{Error: envelopeBody{Code: e.Code, Message: e.Message}})
}

// respondJSON sets headers before the first write; after it, they can't change.
func respondJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(v); err != nil {
		slog.Warn("write json", "err", err)
	}
}
