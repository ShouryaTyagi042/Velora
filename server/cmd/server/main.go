// Command server runs the Velora API. `server migrate` applies migrations and exits.
package main

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/api"
	"github.com/ShouryaTyagi042/Velora/server/internal/library"
	"github.com/ShouryaTyagi042/Velora/server/internal/postgres"
	"github.com/ShouryaTyagi042/Velora/server/migrations"
)

func main() {
	var err error
	if len(os.Args) > 1 && os.Args[1] == "migrate" {
		err = runMigrate()
	} else {
		err = run()
	}
	if err != nil {
		slog.Error("fatal", "err", err)
		os.Exit(1)
	}
}

func openDB(ctx context.Context) (*sql.DB, error) {
	dsn := os.Getenv("VELORA_DATABASE_URL")
	if dsn == "" {
		return nil, errors.New("VELORA_DATABASE_URL is not set (e.g. postgres:///velora?sslmode=disable)")
	}
	return postgres.Open(ctx, dsn) // the DSN carries a password: never log it
}

func migrate(ctx context.Context, db *sql.DB) error {
	v, err := postgres.Migrate(ctx, db, migrations.FS)
	if err != nil {
		return err
	}
	slog.Info("database migrated", "version", v)
	return nil
}

func runMigrate() error {
	ctx := context.Background()
	db, err := openDB(ctx)
	if err != nil {
		return err
	}
	defer db.Close()
	return migrate(ctx, db)
}

func run() error {
	addr := envOr("VELORA_ADDR", ":8080") // all interfaces, so the phone on the LAN can reach it

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	mediaDir := os.Getenv("VELORA_MEDIA_DIR")
	if mediaDir == "" {
		return errors.New("VELORA_MEDIA_DIR is not set (the library root: movies/<actor>/…, comics/<title>/…)")
	}
	root, err := os.OpenRoot(mediaDir)
	if err != nil {
		return fmt.Errorf("open media dir: %w", err)
	}
	defer root.Close()

	db, err := openDB(ctx)
	if err != nil {
		return err
	}
	defer db.Close()
	if os.Getenv("VELORA_MIGRATE") != "0" {
		if err := migrate(ctx, db); err != nil {
			return err // never serve on a half-migrated schema
		}
	}

	repo := postgres.NewMediaRepo(db)
	lib := &library.Library{FS: root.FS(), Store: repo}
	if _, err := lib.Scan(ctx); err != nil {
		return fmt.Errorf("startup scan: %w", err)
	}

	srv := &http.Server{
		Addr:              addr,
		Handler:           api.NewHandler(api.Deps{Media: repo, Library: lib, Files: root}),
		ReadHeaderTimeout: 5 * time.Second,   // Slowloris: a silent client can't hold a goroutine forever
		IdleTimeout:       120 * time.Second, // keep-alive connections don't live forever
		// No WriteTimeout: a film streams for hours.
	}

	errc := make(chan error, 1)
	go func() {
		slog.Info("velora-server listening", "addr", addr)
		errc <- srv.ListenAndServe()
	}()

	select {
	case err := <-errc:
		return err
	case <-ctx.Done():
	}

	slog.Info("shutting down")
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		return err
	}
	if err := <-errc; !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	slog.Info("stopped")
	return nil
}

func envOr(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}
