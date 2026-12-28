package api

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/ShouryaTyagi042/Velora/server/internal/auth"
	"github.com/ShouryaTyagi042/Velora/server/internal/memstore"
	"golang.org/x/crypto/bcrypt"
)

func TestNewCORSOffWhenEmpty(t *testing.T) {
	if NewCORS(nil) != nil || NewCORS(ParseOrigins(" , ")) != nil {
		t.Fatal("empty origins should disable CORS")
	}
}

func TestCORSAllowed(t *testing.T) {
	c := NewCORS(ParseOrigins("http://localhost:8081, http://*:8081/"))
	cases := map[string]bool{
		"http://localhost:8081":       true,
		"http://192.168.1.25:8081":    true,
		"http://10.0.0.7:8081":        true,
		"https://192.168.1.25:8081":   false, // scheme differs
		"http://192.168.1.25:9000":    false, // port differs
		"http://192.168.1.25":         false,
		"http://evil.example:8081/x":  false, // not an origin
		"http://user@evil.example:81": false,
		"null":                        false,
	}
	for origin, want := range cases {
		if got := c.allowed(origin); got != want {
			t.Errorf("allowed(%q) = %v, want %v", origin, got, want)
		}
	}
}

// The whole handler with auth on: a preflight must get 204 without a token, an allowed
// origin's 401 must still carry the CORS headers (so the web app can read it), and an
// unknown origin gets none.
func TestCORSThroughHandler(t *testing.T) {
	h := NewHandler(Deps{
		Media: memstore.New(),
		Auth:  &auth.Service{Store: memstore.NewAuth(), Cost: bcrypt.MinCost},
		CORS:  NewCORS([]string{"http://*:8081"}),
	})

	pre := httptest.NewRequest(http.MethodOptions, "/api/media", nil)
	pre.Header.Set("Origin", "http://192.168.1.25:8081")
	pre.Header.Set("Access-Control-Request-Method", "GET")
	pre.Header.Set("Access-Control-Request-Headers", "authorization")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, pre)
	if rec.Code != http.StatusNoContent {
		t.Fatalf("preflight: status %d, want 204", rec.Code)
	}
	if got := rec.Header().Get("Access-Control-Allow-Origin"); got != "http://192.168.1.25:8081" {
		t.Fatalf("preflight allow-origin = %q", got)
	}
	if rec.Header().Get("Access-Control-Allow-Credentials") != "" {
		t.Fatal("credentials must not be allowed: auth is a bearer token")
	}

	get := httptest.NewRequest(http.MethodGet, "/api/media", nil)
	get.Header.Set("Origin", "http://192.168.1.25:8081")
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, get)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("no token: status %d, want 401", rec.Code)
	}
	if rec.Header().Get("Access-Control-Allow-Origin") == "" {
		t.Fatal("401 for an allowed origin should carry Access-Control-Allow-Origin")
	}

	bad := httptest.NewRequest(http.MethodGet, "/api/media", nil)
	bad.Header.Set("Origin", "http://evil.example")
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, bad)
	if rec.Header().Get("Access-Control-Allow-Origin") != "" {
		t.Fatal("unknown origin must not be allowed")
	}
	if rec.Header().Get("Cross-Origin-Resource-Policy") != "same-site" {
		t.Fatal("unknown origin keeps the strict CORP")
	}
}
