package log

import (
	"bytes"
	"encoding/json"
	"log/slog"
	"strings"
	"testing"
)

func TestJSONAndRedaction(t *testing.T) {
	var buf bytes.Buffer
	l := Setup(&buf, "json", "debug")
	l.Info("login", "username", "me", "password", "hunter2", "Authorization", "Bearer abc", "db_dsn", "postgres://u:p@h/db")
	line := buf.String()
	for _, leak := range []string{"hunter2", "Bearer abc", "u:p@h"} {
		if strings.Contains(line, leak) {
			t.Fatalf("leaked %q: %s", leak, line)
		}
	}
	var m map[string]any
	if err := json.Unmarshal(buf.Bytes(), &m); err != nil || m["username"] != "me" || m["service"] != "velora" {
		t.Fatalf("not structured JSON: %s", line)
	}
	slog.SetDefault(slog.New(slog.NewTextHandler(&bytes.Buffer{}, nil)))
}
