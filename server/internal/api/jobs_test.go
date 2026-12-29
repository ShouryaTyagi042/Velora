package api

import (
	"context"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/jobs"
	"github.com/ShouryaTyagi042/Velora/server/internal/library"
	"github.com/ShouryaTyagi042/Velora/server/internal/memstore"
)

type slowScanner struct{ release chan struct{} }

func (s slowScanner) ScanUser(ctx context.Context, _ int64) (library.Report, error) {
	select {
	case <-s.release:
		return library.Report{Found: 3}, nil
	case <-ctx.Done():
		return library.Report{}, ctx.Err()
	}
}

func TestScanIsAJob(t *testing.T) {
	reg := jobs.New(context.Background())
	sc := slowScanner{release: make(chan struct{})}
	h := NewHandler(Deps{Media: memstore.New(), Library: sc, Jobs: reg})
	post := func() scanStarted {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest("POST", "/api/scan", nil))
		if rec.Code != 202 || rec.Header().Get("Location") == "" {
			t.Fatalf("scan = %d %v", rec.Code, rec.Header())
		}
		return decodeBody[scanStarted](t, rec)
	}
	first := post()
	second := post()
	if !first.Started || second.Started || second.JobID != first.JobID {
		t.Fatalf("first=%+v second=%+v", first, second)
	}
	close(sc.release)
	reg.Wait()
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("GET", "/api/jobs/"+first.JobID, nil))
	snap := decodeBody[jobs.Snapshot](t, rec)
	if snap.Status != jobs.Done || snap.Done != 3 {
		t.Fatalf("job = %+v", snap)
	}
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("GET", "/api/jobs/nope", nil))
	if rec.Code != 404 {
		t.Fatalf("unknown job = %d", rec.Code)
	}
	_ = time.Second
}
