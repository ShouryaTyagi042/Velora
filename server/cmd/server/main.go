package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/api"
	"github.com/ShouryaTyagi042/Velora/server/internal/memstore"
)

func main() {
	if err := run(); err != nil {
		slog.Error("fatal", "err", err)
		os.Exit(1)
	}
}

func run() error {
	addr := envOr("VELORA_ADDR", ":8080") // all interfaces, so the phone on the LAN can reach it

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	repo := memstore.New()

	srv := &http.Server{
		Addr:              addr,
		Handler:           api.NewHandler(api.Deps{Media: repo}),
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
