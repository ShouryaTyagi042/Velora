// Package log sets up the process-wide slog logger: JSON by default (one object per line,
// greppable and ingestible), text for a terminal, and redaction of anything that looks like a
// secret, whichever code logged it.
package log

import (
	"io"
	"log/slog"
	"os"
	"strings"
)

// secretKeys are attribute names whose values never reach a log line.
var secretKeys = []string{"password", "token", "authorization", "cookie", "dsn", "database_url", "secret"}

func isSecret(key string) bool {
	k := strings.ToLower(key)
	for _, s := range secretKeys {
		if strings.Contains(k, s) {
			return true
		}
	}
	return false
}

// Redact hides secret-looking attributes. Exported for tests and other handlers.
func Redact(_ []string, a slog.Attr) slog.Attr {
	if isSecret(a.Key) {
		return slog.String(a.Key, "[redacted]")
	}
	return a
}

// Setup installs the default logger. format: "json" (default) or "text"; level: debug, info
// (default), warn, error.
func Setup(w io.Writer, format, level string) *slog.Logger {
	var lv slog.Level
	if err := lv.UnmarshalText([]byte(level)); err != nil {
		lv = slog.LevelInfo
	}
	opts := &slog.HandlerOptions{Level: lv, ReplaceAttr: Redact}
	var h slog.Handler
	if format == "text" {
		h = slog.NewTextHandler(w, opts)
	} else {
		h = slog.NewJSONHandler(w, opts)
	}
	l := slog.New(h).With("service", "velora")
	slog.SetDefault(l)
	return l
}

// FromEnv is Setup with VELORA_LOG_FORMAT and VELORA_LOG_LEVEL, writing to stderr.
func FromEnv() *slog.Logger {
	return Setup(os.Stderr, os.Getenv("VELORA_LOG_FORMAT"), os.Getenv("VELORA_LOG_LEVEL"))
}
