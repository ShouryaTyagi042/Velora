package api

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"golang.org/x/crypto/bcrypt"

	"github.com/ShouryaTyagi042/Velora/server/internal/auth"
	"github.com/ShouryaTyagi042/Velora/server/internal/library"
	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/memstore"
)

func authHandler(t *testing.T, now *time.Time) (http.Handler, *auth.Service) {
	t.Helper()
	repo := memstore.New(media.Media{ID: "v", Title: "V", Kind: media.KindVideo}, media.Media{ID: "c", Title: "C", Kind: media.KindComic, Comic: &media.ComicMeta{PageCount: 2}})
	svc := &auth.Service{Store: memstore.NewAuth(), Now: func() time.Time { return *now }, Cost: bcrypt.MinCost}
	if _, err := svc.CreateUser(context.Background(), "Shourya", "correct horse"); err != nil {
		t.Fatal(err)
	}
	return NewHandler(Deps{Media: repo, Progress: memstore.NewProgress(repo), Auth: svc, Library: fakeScanner{}}), svc
}

type fakeScanner struct{}

func (fakeScanner) ScanUser(context.Context, int64) (library.Report, error) {
	return library.Report{}, nil
}

func req(h http.Handler, method, path, body, token string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(method, path, strings.NewReader(body))
	if body != "" {
		r.Header.Set("Content-Type", "application/json")
	}
	if token != "" {
		r.Header.Set("Authorization", "Bearer "+token)
	}
	r.RemoteAddr = "192.0.2.1:1234"
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, r)
	return rec
}

func TestAuthFlow(t *testing.T) {
	now := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	h, _ := authHandler(t, &now)

	if rec := req(h, "GET", "/health", "", ""); rec.Code != 200 {
		t.Fatalf("health needs auth: %d", rec.Code)
	}
	if rec := req(h, "POST", "/api/auth/login", `{"username":"shourya","password":"wrong pass"}`, ""); rec.Code != 401 {
		t.Fatalf("bad password = %d", rec.Code)
	}
	if rec := req(h, "POST", "/api/auth/login", `{"username":"nobody","password":"correct horse"}`, ""); rec.Code != 401 {
		t.Fatalf("unknown user = %d", rec.Code)
	}
	rec := req(h, "POST", "/api/auth/login", `{"username":" SHOURYA ","password":"correct horse"}`, "")
	if rec.Code != 200 {
		t.Fatalf("login = %d %s", rec.Code, rec.Body)
	}
	login := decodeBody[loginResponse](t, rec)
	if login.Token == "" || login.User.Username != "Shourya" {
		t.Fatalf("login body = %+v", login)
	}
	tok := login.Token

	// Every API route, reads and writes, needs the session.
	for _, c := range []struct{ method, path, body string }{
		{"GET", "/api/media", ""},
		{"GET", "/api/media/v", ""},
		{"GET", "/api/actors", ""},
		{"GET", "/api/continue", ""},
		{"GET", "/api/auth/me", ""},
		{"POST", "/api/scan", ""},
		{"POST", "/api/media/v/actors", `{"name":"x"}`},
		{"DELETE", "/api/media/v/actors/x", ""},
		{"PUT", "/api/media/v/progress", `{"positionMs":1,"durationMs":10,"clientTs":"2026-01-01T00:00:00Z"}`},
	} {
		if rec := req(h, c.method, c.path, c.body, ""); rec.Code != 401 || rec.Header().Get("WWW-Authenticate") == "" {
			t.Errorf("%s %s without token = %d", c.method, c.path, rec.Code)
		}
		if rec := req(h, c.method, c.path, c.body, "garbage"); rec.Code != 401 {
			t.Errorf("%s %s bad token = %d", c.method, c.path, rec.Code)
		}
	}
	if rec := req(h, "GET", "/api/auth/me", "", tok); rec.Code != 200 || decodeBody[auth.User](t, rec).Username != "Shourya" {
		t.Fatalf("me = %d %s", rec.Code, rec.Body)
	}

	// Sliding expiry: 29 days later it still works (and is extended); 31 days of silence after
	// that, it doesn't.
	now = now.Add(29 * 24 * time.Hour)
	if rec := req(h, "GET", "/api/media", "", tok); rec.Code != 200 {
		t.Fatalf("day 29 = %d", rec.Code)
	}
	now = now.Add(29 * 24 * time.Hour)
	if rec := req(h, "GET", "/api/media", "", tok); rec.Code != 200 {
		t.Fatalf("day 58 after extension = %d", rec.Code)
	}
	now = now.Add(31 * 24 * time.Hour)
	if rec := req(h, "GET", "/api/media", "", tok); rec.Code != 401 {
		t.Fatalf("expired session = %d", rec.Code)
	}

	// Logout revokes.
	tok = decodeBody[loginResponse](t, req(h, "POST", "/api/auth/login", `{"username":"Shourya","password":"correct horse"}`, "")).Token
	if rec := req(h, "POST", "/api/auth/logout", "", tok); rec.Code != 204 {
		t.Fatalf("logout = %d", rec.Code)
	}
	if rec := req(h, "GET", "/api/media", "", tok); rec.Code != 401 {
		t.Fatalf("after logout = %d", rec.Code)
	}
}

func TestLoginRateLimit(t *testing.T) {
	now := time.Now()
	h, _ := authHandler(t, &now)
	var last *httptest.ResponseRecorder
	for range 8 {
		last = req(h, "POST", "/api/auth/login", `{"username":"Shourya","password":"wrong pass"}`, "")
	}
	if last.Code != 429 || last.Header().Get("Retry-After") == "" {
		t.Fatalf("8th rapid login = %d %v", last.Code, last.Header())
	}
}

func TestProgressIsPerUser(t *testing.T) {
	now := time.Now()
	h, svc := authHandler(t, &now)
	svc.CreateUser(context.Background(), "other", "another password")
	a := decodeBody[loginResponse](t, req(h, "POST", "/api/auth/login", `{"username":"Shourya","password":"correct horse"}`, "")).Token
	b := decodeBody[loginResponse](t, req(h, "POST", "/api/auth/login", `{"username":"other","password":"another password"}`, "")).Token
	ts := time.Now().UTC().Format(time.RFC3339)
	req(h, "PUT", "/api/media/c/progress", `{"page":1,"pageCount":2,"clientTs":"`+ts+`"}`, a)
	if rec := req(h, "GET", "/api/media/c/progress", "", b); rec.Code != 404 {
		t.Fatalf("user b sees user a's progress: %d", rec.Code)
	}
}
