package api

import (
	"context"
	"net/http"
	"time"
)

// Check is one readiness check: nil means healthy.
type Check struct {
	Name string
	Run  func(ctx context.Context) error
}

type healthBody struct {
	Status string            `json:"status"`           // ok | degraded
	Checks map[string]string `json:"checks,omitempty"` // name → "ok" or the problem
}

// healthHandler is readiness, not just liveness: 200 only when the database answers, the
// library is mounted and there's disk to write to. An external pinger alerts on anything else,
// which catches what no log line can (the box is down, the cert expired, DNS moved).
func healthHandler(checks []Check) HandlerE {
	return func(w http.ResponseWriter, r *http.Request) error {
		body := healthBody{Status: "ok", Checks: map[string]string{}}
		ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
		defer cancel()
		for _, c := range checks {
			if err := c.Run(ctx); err != nil {
				body.Status = "degraded"
				body.Checks[c.Name] = err.Error()
			} else {
				body.Checks[c.Name] = "ok"
			}
		}
		w.Header().Set("Cache-Control", "no-store")
		status := http.StatusOK
		if body.Status != "ok" {
			status = http.StatusServiceUnavailable
		}
		respondJSON(w, status, body)
		return nil
	}
}
