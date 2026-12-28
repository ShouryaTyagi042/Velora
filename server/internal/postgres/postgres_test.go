package postgres

import (
	"context"
	"database/sql"
	"fmt"
	"os"
	"testing"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/media/repotest"
	"github.com/ShouryaTyagi042/Velora/server/migrations"
)

// testDB is a migrated database, or nil when VELORA_TEST_DSN is unset (tests skip).
var testDB *sql.DB

func TestMain(m *testing.M) {
	dsn := os.Getenv("VELORA_TEST_DSN")
	if dsn == "" {
		os.Exit(m.Run())
	}
	ctx := context.Background()
	db, err := Open(ctx, dsn)
	if err != nil {
		fmt.Fprintln(os.Stderr, "open test db:", err)
		os.Exit(1)
	}
	// Start from nothing so migrations themselves are tested every run.
	if _, err := db.ExecContext(ctx, `drop schema public cascade; create schema public`); err != nil {
		fmt.Fprintln(os.Stderr, "reset test db:", err)
		os.Exit(1)
	}
	if _, err := Migrate(ctx, db, migrations.FS); err != nil {
		fmt.Fprintln(os.Stderr, "migrate test db:", err)
		os.Exit(1)
	}
	testDB = db
	code := m.Run()
	db.Close()
	os.Exit(code)
}

// fresh empties every table (keeping the schema) and returns the db.
func fresh(t *testing.T) *sql.DB {
	t.Helper()
	if testDB == nil {
		t.Skip("VELORA_TEST_DSN not set")
	}
	if _, err := testDB.Exec(truncateAll); err != nil {
		t.Fatal(err)
	}
	return testDB
}

func TestMediaRepoContract(t *testing.T) {
	repotest.Run(t, func(t *testing.T) repotest.Store { return NewMediaRepo(fresh(t)) })
}

func TestMigrateIsIdempotent(t *testing.T) {
	db := fresh(t)
	v1, err := Migrate(context.Background(), db, migrations.FS)
	if err != nil {
		t.Fatal(err)
	}
	v2, err := Migrate(context.Background(), db, migrations.FS)
	if err != nil || v1 != v2 || v1 == 0 {
		t.Fatalf("re-run: %d, %d, %v", v1, v2, err)
	}
}

func TestVideoMetadataLifecycle(t *testing.T) {
	db := fresh(t)
	ctx := context.Background()
	r := NewMediaRepo(db)
	mod := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	v := media.Media{Fingerprint: "f", Kind: media.KindVideo, Title: "V", RelPath: "movies/v.mp4", MimeType: "video/mp4", SizeBytes: 1, ModTime: mod}
	if _, err := r.Sync(ctx, []media.Media{v}, mod); err != nil {
		t.Fatal(err)
	}
	pending, err := r.PendingVideos(ctx, 10, 3)
	if err != nil || len(pending) != 1 {
		t.Fatalf("pending = %v, %v", pending, err)
	}
	id := pending[0].ID

	for i := 0; i < 3; i++ {
		if err := r.RecordVideoFailure(ctx, id, "bad", mod); err != nil {
			t.Fatal(err)
		}
	}
	if p, _ := r.PendingVideos(ctx, 10, 3); len(p) != 0 {
		t.Fatalf("still pending after max attempts: %v", p)
	}

	// The file changes: attempts start over.
	mod2 := mod.Add(time.Hour)
	v.ModTime = mod2
	r.Sync(ctx, []media.Media{v}, mod2)
	if p, _ := r.PendingVideos(ctx, 10, 3); len(p) != 1 {
		t.Fatalf("changed file not pending: %v", p)
	}
	meta := media.VideoMeta{DurationMs: 4000, Width: 320, Height: 240, Codec: "h264", FPS: 25, ThumbPath: "thumbs/f.jpg"}
	if err := r.SetVideoMetadata(ctx, id, meta, mod2); err != nil {
		t.Fatal(err)
	}
	if p, _ := r.PendingVideos(ctx, 10, 3); len(p) != 0 {
		t.Fatalf("pending after success: %v", p)
	}
	got, err := r.Get(ctx, id)
	if err != nil || got.Video == nil || got.Video.DurationMs != 4000 || !got.Video.HasThumbnail || got.Video.ThumbPath != "thumbs/f.jpg" {
		t.Fatalf("Get video meta = %+v, %v", got.Video, err)
	}
}
