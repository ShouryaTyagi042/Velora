// Command listbench times the list queries the API runs, against a database seeded by
// bench/seed.sql. Run it before and after an index migration; record both in ADR 009.
//
//	VELORA_BENCH_DSN=postgres:///velora_bench?sslmode=disable go run ./bench/listbench
package main

import (
	"context"
	"fmt"
	"os"
	"slices"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/postgres"
)

func main() {
	ctx := context.Background()
	db, err := postgres.Open(ctx, os.Getenv("VELORA_BENCH_DSN"))
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	defer db.Close()
	repo := postgres.NewMediaRepo(db)
	// Lists run as the seeded account 'bench'; 'other' owns as many rows again (ADR 016).
	var owner int64
	if err := db.QueryRow(`select id from users where username = 'bench'`).Scan(&owner); err != nil {
		fmt.Fprintln(os.Stderr, "seed the database with bench/seed.sql first:", err)
		os.Exit(1)
	}

	// A cursor half-way through the title order: the "deep page" an OFFSET would make slow.
	var mid media.Cursor
	var id int64
	if err := db.QueryRow(`select title, id from media where owner_id = $1 and missing_since is null
		order by lower(title), id offset (select count(*)/2 from media where owner_id = $1)`, owner).Scan(&mid.Title, &id); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	mid.ID = fmt.Sprint(id)
	var midRecent media.Cursor
	db.QueryRow(`select added_at, id from media where owner_id = $1 order by added_at desc, id desc
		offset (select count(*)/2 from media where owner_id = $1)`, owner).Scan(&midRecent.AddedAt, &id)
	midRecent.ID = fmt.Sprint(id)

	cases := []struct {
		name string
		f    media.ListFilter
	}{
		{"title, page 1", media.ListFilter{Limit: 61}},
		{"title, deep page", media.ListFilter{Limit: 61, After: &mid}},
		{"videos by title, page 1", media.ListFilter{Kind: media.KindVideo, Limit: 61}},
		{"recent, page 1 (Home)", media.ListFilter{Sort: media.SortRecent, Limit: 11}},
		{"recent, deep page", media.ListFilter{Sort: media.SortRecent, Limit: 61, After: &midRecent}},
		{"actor filter", media.ListFilter{Actor: "Actor 042", Limit: 61}},
		{"search, common word", media.ListFilter{Query: "golden", Limit: 61}},
		{"search, rare", media.ListFilter{Query: "4242", Limit: 61}},
	}
	fmt.Printf("%-26s %9s %9s %6s\n", "query", "p50", "p95", "rows")
	for _, c := range cases {
		var ds []time.Duration
		n := 0
		for i := range 60 {
			start := time.Now()
			items, err := repo.List(ctx, owner, c.f)
			d := time.Since(start)
			if err != nil {
				fmt.Fprintln(os.Stderr, c.name, err)
				os.Exit(1)
			}
			if i >= 10 { // warm-up
				ds = append(ds, d)
			}
			n = len(items)
		}
		slices.Sort(ds)
		fmt.Printf("%-26s %9s %9s %6d\n", c.name, ds[len(ds)/2].Round(10*time.Microsecond), ds[len(ds)*95/100].Round(10*time.Microsecond), n)
	}
}
