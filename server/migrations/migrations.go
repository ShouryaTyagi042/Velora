// Package migrations embeds the SQL migrations into the binary, so a deploy is one file.
package migrations

import "embed"

// FS holds NNNN_name.sql files, applied in order, each once, each in its own transaction.
//
//go:embed *.sql
var FS embed.FS
