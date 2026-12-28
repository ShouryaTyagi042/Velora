package jobs

import (
	"context"
	"errors"
	"sync"
	"testing"
	"time"
)

func TestStartOnceDedupesAndFinishes(t *testing.T) {
	r := New(context.Background())
	release, halfway := make(chan struct{}), make(chan struct{})
	j1, started := r.StartOnce("scan", func(ctx context.Context, j *Job) (any, error) {
		j.SetTotal(2)
		j.Add(1)
		close(halfway)
		<-release
		j.Add(1)
		return "ok", nil
	})
	if !started {
		t.Fatal("first not started")
	}
	j2, started := r.StartOnce("scan", func(context.Context, *Job) (any, error) { return nil, nil })
	if started || j2.ID != j1.ID {
		t.Fatal("second scan should join the first")
	}
	<-halfway
	if s, _ := r.Get(j1.ID); s.Status != Running || s.Done != 1 || s.Total != 2 {
		t.Fatalf("mid-run = %+v", s)
	}
	close(release)
	r.Wait()
	if s, _ := r.Get(j1.ID); s.Status != Done || s.Result != "ok" || s.FinishedAt == nil {
		t.Fatalf("done = %+v", s)
	}
	if _, started := r.StartOnce("scan", func(context.Context, *Job) (any, error) { return nil, errors.New("x") }); !started {
		t.Fatal("a scan after the first finished should start")
	}
	r.Wait()
	if l := r.List(); len(l) != 2 || l[0].Status != Failed {
		t.Fatalf("list = %+v", l)
	}
}

func TestCancelMarksCanceled(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	r := New(ctx)
	j, _ := r.StartOnce("extract", func(ctx context.Context, _ *Job) (any, error) {
		<-ctx.Done()
		return nil, ctx.Err()
	})
	cancel()
	done := make(chan struct{})
	go func() { r.Wait(); close(done) }()
	select {
	case <-done:
	case <-time.After(time.Second):
		t.Fatal("Wait did not return after cancel")
	}
	if s, _ := r.Get(j.ID); s.Status != Canceled {
		t.Fatalf("status = %s", s.Status)
	}
}

func TestConcurrentProgressIsRaceFree(t *testing.T) {
	r := New(context.Background())
	j := r.Track("x")
	var wg sync.WaitGroup
	for range 8 {
		wg.Go(func() {
			for range 1000 {
				j.Add(1)
				_ = r.List()
			}
		})
	}
	wg.Wait()
	if j.Snapshot().Done != 8000 {
		t.Fatal(j.Snapshot().Done)
	}
}

func TestKeepsRecentFinishedOnly(t *testing.T) {
	r := New(context.Background())
	running := r.Track("long")
	for range 60 {
		r.Track("short").Finish(nil, nil)
	}
	l := r.List()
	if len(l) > 51 {
		t.Fatalf("kept %d", len(l))
	}
	found := false
	for _, s := range l {
		found = found || s.ID == running.ID
	}
	if !found {
		t.Fatal("running job was forgotten")
	}
}
