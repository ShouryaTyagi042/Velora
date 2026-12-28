package postgres

import (
	"context"
	"database/sql"
	"fmt"
	"os"
	"testing"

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
