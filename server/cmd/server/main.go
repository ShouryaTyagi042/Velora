// Command server runs the Velora API. `server migrate` applies migrations and exits.
package main

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"io/fs"
	"log/slog"
	"net/http"
	"net/http/pprof"
	"os"
	"os/signal"
	"path/filepath"
	"strconv"
	"sync"
	"syscall"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/api"
	"github.com/ShouryaTyagi042/Velora/server/internal/auth"
	"github.com/ShouryaTyagi042/Velora/server/internal/cleanup"
	"github.com/ShouryaTyagi042/Velora/server/internal/extractor"
	"github.com/ShouryaTyagi042/Velora/server/internal/ffmpeg"
	"github.com/ShouryaTyagi042/Velora/server/internal/jobs"
	"github.com/ShouryaTyagi042/Velora/server/internal/library"
	vlog "github.com/ShouryaTyagi042/Velora/server/internal/log"
	"github.com/ShouryaTyagi042/Velora/server/internal/metrics"
	"github.com/ShouryaTyagi042/Velora/server/internal/postgres"
	"github.com/ShouryaTyagi042/Velora/server/internal/shorts"
	"github.com/ShouryaTyagi042/Velora/server/migrations"
)

func main() {
	vlog.FromEnv()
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
	var frames api.Framer
	minFree := uint64(envInt("VELORA_MIN_FREE_MB", 2048)) << 20
	tools, err := ffmpeg.Find()
	tools.Nice = envInt("VELORA_FFMPEG_NICE", 10) // ffmpeg yields the CPU to request handling
	if err != nil {
		slog.Warn("metadata extraction disabled; thumbnails stay pending", "err", err)
	} else {
		absMedia, _ := filepath.Abs(mediaDir)
		ext = &extractor.Extractor{Store: repo, Tools: tools, MediaDir: absMedia, CacheDir: cacheDir,
			Workers: envInt("VELORA_WORKERS", 4), Jobs: registry,
			MinFreeBytes: minFree, FreeBytes: func() (uint64, error) { return metrics.DiskFree(cacheDir) }}
		frames = extractor.Frames{Tools: tools, MediaDir: absMedia, CacheDir: cacheDir}
		ext.Stages = append(ext.Stages,
			extractor.PreviewStage(repo, tools, absMedia, cacheDir, 3),
			extractor.StoryboardStage(repo, tools, absMedia, cacheDir, 3),
			extractor.ShortsStage(repo, tools, absMedia, cacheDir,
				envInt("SHORTS_CLIPS_PER_VIDEO", shorts.DefaultClips), int64(envInt("SHORTS_CLIP_MS", shorts.DefaultClipMs)), 3))
		loops.Go(func() { ext.Run(jobsCtx) })
	}

	authRepo := postgres.NewAuthRepo(db)
	// One folder per account under the media dir: <dir>/<username>/movies|comics (ADR 016).
	lib := &library.Library{FS: root.FS(), Store: repo, Users: authRepo}
	if ext != nil {
		lib.OnScanned = ext.Wake
	}
	if _, err := lib.Scan(ctx); err != nil {
		if !errors.Is(err, library.ErrNotMounted) {
			return fmt.Errorf("startup scan: %w", err)
		}
		// Serve what the database already knows; /health reports the library as unmounted.
		slog.Error("startup scan skipped", "err", err)
	}

	// Cleanup: at startup nothing is generating yet, so every leftover temp file is from a crash.
	cleanStore := cleanupStore{repo, authRepo}
	if _, err := cleanup.Run(ctx, cacheDir, cleanStore, time.Now(), time.Hour, 0, 30*24*time.Hour); err != nil {
		slog.Warn("startup cleanup", "err", err)
	}
	loops.Go(func() {
		t := time.NewTicker(time.Hour)
		defer t.Stop()
		for {
			select {
			case <-jobsCtx.Done():
				return
			case <-t.C:
				registry.StartOnce("cleanup", func(ctx context.Context, j *jobs.Job) (any, error) {
					return cleanup.Run(ctx, cacheDir, cleanStore, time.Now(), time.Hour, time.Hour, 30*24*time.Hour)
				})
			}
		}
	})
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
					registry.StartOnce("scan", func(ctx context.Context, j *jobs.Job) (any, error) {
						// A system job every user can see: counts only, the warnings name files.
						rep, err := lib.Scan(ctx)
						return rep.Summary(), err
					})
				}
			}
		})
	}

	reg := metrics.New()
	registerMetrics(reg, db, registry, ext, mediaDir, cacheDir)
	trustProxy := os.Getenv("VELORA_TRUSTED_PROXY") == "1"
	limits := api.NewRateLimits(trustProxy, api.TierMedia, api.TierAPI, api.TierAnon)
	reg.Samples("velora_rate_limited_total", "Requests refused with 429, by tier.", "counter", func() []metrics.Sample {
		var out []metrics.Sample
		for tier, n := range limits.Rejected {
			out = append(out, metrics.Sample{Labels: map[string]string{"tier": tier}, Value: float64(n.Load())})
		}
		return out
	})
	health := []api.Check{
		{Name: "database", Run: func(ctx context.Context) error { return db.PingContext(ctx) }},
		{Name: "library", Run: func(context.Context) error { return libraryMounted(root.FS()) }},
		{Name: "disk", Run: func(context.Context) error {
			free, err := metrics.DiskFree(cacheDir)
			if err != nil {
				return err
			}
			if free < minFree {
				return fmt.Errorf("%d MB free in the cache dir, below %d MB: generation paused", free>>20, minFree>>20)
			}
			return nil
		}},
	}
	if os.Getenv("VELORA_PPROF") == "1" {
		loops.Go(func() { servePprof(jobsCtx) })
	}

	srv := &http.Server{
		Addr: addr,
		Handler: api.NewHandler(api.Deps{
			Media: repo, Library: lib, Jobs: registry, Files: root, Cache: cache,
			Progress:   postgres.NewProgressRepo(db),
			Auth:       &auth.Service{Store: authRepo},
			Shorts:     repo,
			Frames:     frames,
			Bin:        &library.Bin{Library: lib, Store: repo, Media: root, Cache: cache},
			Metrics:    reg,
			TrustProxy: trustProxy,
			CORS:       api.NewCORS(api.ParseOrigins(os.Getenv("VELORA_CORS_ORIGINS"))),
			Health:     health,
			Limits:     limits,
		}),
		ReadHeaderTimeout: 5 * time.Second,   // Slowloris: a silent client can't hold a goroutine forever
		ReadTimeout:       30 * time.Second,  // request bodies are tiny JSON; nothing legitimate takes longer
		MaxHeaderBytes:    64 << 10,          // 64 KB of headers is generous; the default is 1 MB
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

// libraryMounted is the readiness view of the unmounted-drive guard.
func libraryMounted(fsys fs.FS) error {
	if library.Mounted(fsys) {
		return nil
	}
	return errors.New("no <username>/movies or <username>/comics under the media dir: is the drive mounted?")
}

// cleanupStore joins the two repositories cleanup needs.
type cleanupStore struct {
	*postgres.MediaRepo
	*postgres.AuthRepo
}

func registerMetrics(reg *metrics.Registry, db *sql.DB, jobs *jobs.Registry, ext *extractor.Extractor, mediaDir, cacheDir string) {
	reg.Samples("velora_db_connections", "Database pool connections by state.", "gauge", func() []metrics.Sample {
		st := db.Stats()
		return []metrics.Sample{
			{Labels: map[string]string{"state": "open"}, Value: float64(st.OpenConnections)},
			{Labels: map[string]string{"state": "in_use"}, Value: float64(st.InUse)},
			{Labels: map[string]string{"state": "idle"}, Value: float64(st.Idle)},
		}
	})
	reg.Counter("velora_db_wait_total", "Times a query waited for a free connection.", func() float64 { return float64(db.Stats().WaitCount) })
	reg.Counter("velora_db_wait_seconds_total", "Time spent waiting for a connection.", func() float64 { return db.Stats().WaitDuration.Seconds() })
	reg.Gauge("velora_jobs_running", "Background jobs running.", func() float64 { return float64(jobs.Running()) })
	if ext != nil {
		reg.Gauge("velora_generation_paused", "1 while generation is paused for low disk.", func() float64 {
			if ext.Paused.Load() {
				return 1
			}
			return 0
		})
		reg.Counter("velora_extract_done_total", "Videos extracted.", func() float64 { return float64(ext.Done.Load()) })
		reg.Counter("velora_extract_failed_total", "Extraction failures.", func() float64 { return float64(ext.Failed.Load()) })
	}
	reg.Samples("velora_disk_free_bytes", "Free space where media and generated files live.", "gauge", func() []metrics.Sample {
		var out []metrics.Sample
		for name, dir := range map[string]string{"media": mediaDir, "cache": cacheDir} {
			if n, err := metrics.DiskFree(dir); err == nil {
				out = append(out, metrics.Sample{Labels: map[string]string{"dir": name}, Value: float64(n)})
			}
		}
		return out
	})
}

// servePprof exposes net/http/pprof on localhost only, while VELORA_PPROF=1.
func servePprof(ctx context.Context) {
	mux := http.NewServeMux()
	mux.HandleFunc("/debug/pprof/", pprof.Index)
	mux.HandleFunc("/debug/pprof/cmdline", pprof.Cmdline)
	mux.HandleFunc("/debug/pprof/profile", pprof.Profile)
	mux.HandleFunc("/debug/pprof/symbol", pprof.Symbol)
	mux.HandleFunc("/debug/pprof/trace", pprof.Trace)
	srv := &http.Server{Addr: "127.0.0.1:6060", Handler: mux, ReadHeaderTimeout: 5 * time.Second}
	go func() {
		<-ctx.Done()
		srv.Close()
	}()
	slog.Info("pprof listening", "addr", srv.Addr)
	if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		slog.Error("pprof", "err", err)
	}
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
