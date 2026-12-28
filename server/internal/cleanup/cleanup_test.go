package cleanup

import (
	"context"
	"os"
	"path/filepath"
	"testing"
	"time"
)

type fakeStore struct{ refs map[string]bool }

func (f fakeStore) ReferencedCachePaths(context.Context, time.Time) (map[string]bool, error) {
	return f.refs, nil
}
func (fakeStore) DeleteExpiredSessions(context.Context, time.Time) (int64, error) { return 2, nil }

func TestRun(t *testing.T) {
	dir := t.TempDir()
	old := time.Now().Add(-2 * time.Hour)
	write := func(rel string, mod time.Time) {
		p := filepath.Join(dir, rel)
		os.MkdirAll(filepath.Dir(p), 0o755)
		os.WriteFile(p, []byte("data"), 0o644)
		os.Chtimes(p, mod, mod)
	}
	write("thumbs/keep.jpg", old)
	write("thumbs/orphan.jpg", old)
	write("thumbs/fresh-orphan.jpg", time.Now()) // just renamed in, row not written yet
	write("previews/.tmp-123.mp4", time.Now())   // crash leftover (startup: tempMinAge 0)
	write("shorts/fp/0.mp4", old)
	write("shorts/fp/3.mp4", old) // K was lowered: no longer referenced
	write("shorts/gone/0.mp4", old)
	write("other/untouched.txt", old)

	rep, err := Run(context.Background(), dir, fakeStore{refs: map[string]bool{"thumbs/keep.jpg": true, "shorts/fp/0.mp4": true}},
		time.Now(), time.Hour, 0, 30*24*time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	if rep.TempsRemoved != 1 || rep.OrphansRemoved != 3 || rep.SessionsExpired != 2 {
		t.Fatalf("report = %+v", rep)
	}
	for rel, want := range map[string]bool{
		"thumbs/keep.jpg": true, "thumbs/orphan.jpg": false, "thumbs/fresh-orphan.jpg": true,
		"previews/.tmp-123.mp4": false, "shorts/fp/0.mp4": true, "shorts/fp/3.mp4": false,
		"shorts/gone": false, "other/untouched.txt": true,
	} {
		_, err := os.Stat(filepath.Join(dir, rel))
		if (err == nil) != want {
			t.Errorf("%s exists=%v; want %v", rel, err == nil, want)
		}
	}
}
