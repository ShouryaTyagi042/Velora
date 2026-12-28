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
	"path/filepath"
	"strconv"
	"sync"
	"syscall"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/api"
	"github.com/ShouryaTyagi042/Velora/server/internal/auth"
	"github.com/ShouryaTyagi042/Velora/server/internal/extractor"
	"github.com/ShouryaTyagi042/Velora/server/internal/ffmpeg"
	"github.com/ShouryaTyagi042/Velora/server/internal/jobs"
	"github.com/ShouryaTyagi042/Velora/server/internal/library"
	"github.com/ShouryaTyagi042/Velora/server/internal/postgres"
	"github.com/ShouryaTyagi042/Velora/server/internal/shorts"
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

	cacheDir, err := cacheDirFromEnv()
	if err != nil {
		return err
	}
	cache, err := os.OpenRoot(cacheDir)
	if err != nil {
		return fmt.Errorf("open cache dir: %w", err)
	}
	defer cache.Close()

	repo := postgres.NewMediaRepo(db)

	// Background work gets its own context: cancelled after the HTTP server has drained,
	// so in-flight requests finish first and ffmpeg children die before the DB closes.
	jobsCtx, cancelJobs := context.WithCancel(context.Background())
	defer cancelJobs()
	var loops sync.WaitGroup
	registry := jobs.New(jobsCtx)

	var ext *extractor.Extractor
	tools, err := ffmpeg.Find()
	if err != nil {
		slog.Warn("metadata extraction disabled; thumbnails stay pending", "err", err)
	} else {
		absMedia, _ := filepath.Abs(mediaDir)
		ext = &extractor.Extractor{Store: repo, Tools: tools, MediaDir: absMedia, CacheDir: cacheDir,
			Workers: envInt("VELORA_WORKERS", 4), Jobs: registry}
		ext.Stages = append(ext.Stages,
			extractor.PreviewStage(repo, tools, absMedia, cacheDir, 3),
			extractor.ShortsStage(repo, tools, absMedia, cacheDir,
				envInt("SHORTS_CLIPS_PER_VIDEO", shorts.DefaultClips), int64(envInt("SHORTS_CLIP_MS", shorts.DefaultClipMs)), 3))
		loops.Go(func() { ext.Run(jobsCtx) })
	}

	lib := &library.Library{FS: root.FS(), Store: repo}
	if ext != nil {
		lib.OnScanned = ext.Wake
	}
	if _, err := lib.Scan(ctx); err != nil {
		return fmt.Errorf("startup scan: %w", err)
	}
	// Optional periodic rescan (e.g. VELORA_RESCAN_INTERVAL=1h) for libraries changed by other tools.
	if every, err := time.ParseDuration(os.Getenv("VELORA_RESCAN_INTERVAL")); err == nil && every > 0 {
		loops.Go(func() {
			t := time.NewTicker(every)
			defer t.Stop()
			for {
				select {
				case <-jobsCtx.Done():
					return
				case <-t.C:
					registry.StartOnce("scan", func(ctx context.Context, j *jobs.Job) (any, error) { return lib.Scan(ctx) })
				}
			}
		})
	}

	srv := &http.Server{
		Addr: addr,
		Handler: api.NewHandler(api.Deps{
			Media: repo, Library: lib, Jobs: registry, Files: root, Cache: cache,
			Progress:   postgres.NewProgressRepo(db),
			Auth:       &auth.Service{Store: postgres.NewAuthRepo(db)},
			Shorts:     repo,
			TrustProxy: os.Getenv("VELORA_TRUSTED_PROXY") == "1",
		}),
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
	// Order: the HTTP server has drained; now stop background work (killing any ffmpeg child),
	// wait for it, and only then let the deferred db.Close run.
	cancelJobs()
	registry.Wait()
	loops.Wait()
	slog.Info("stopped")
	return nil
}

// cacheDirFromEnv returns VELORA_CACHE_DIR, defaulting to the OS cache dir + /velora.
func cacheDirFromEnv() (string, error) {
	dir := os.Getenv("VELORA_CACHE_DIR")
	if dir == "" {
		base, err := os.UserCacheDir()
		if err != nil {
			return "", errors.New("VELORA_CACHE_DIR is not set and there is no user cache dir")
		}
		dir = filepath.Join(base, "velora")
	}
	dir, err := filepath.Abs(dir)
	if err != nil {
		return "", err
	}
	return dir, os.MkdirAll(dir, 0o755)
}

func envInt(key string, def int) int {
	if v, err := strconv.Atoi(os.Getenv(key)); err == nil && v > 0 {
		return v
	}
	return def
}

func envOr(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}
