# Benchmarks

`listbench` times `MediaRepo.List` (the exact query the API runs) on 100k rows.

```sh
dropdb --if-exists velora_bench && createdb velora_bench
for f in migrations/000[1-7]_*.sql; do psql -q -d velora_bench -f "$f"; done   # schema before 0008
psql -q -d velora_bench -f bench/seed.sql
VELORA_BENCH_DSN=postgres:///velora_bench?sslmode=disable go run ./bench/listbench   # before
psql -q -d velora_bench -f migrations/0008_indexes.sql
VELORA_BENCH_DSN=postgres:///velora_bench?sslmode=disable go run ./bench/listbench   # after
```

Results are recorded in ADR 009 (and below).

## Results (2026-12-28, M-series Mac, PostgreSQL 14, 100k rows, 60 runs after 10 warm-up)

```text
before 0008:
query                            p50       p95   rows
title, page 1                24.77ms   29.58ms     61
title, deep page             18.41ms   28.47ms     61
videos by title, page 1        950µs    1.09ms     61
recent, page 1 (Home)         20.5ms   38.82ms     11
recent, deep page            13.25ms   14.15ms     61
actor filter                  7.75ms   13.32ms     61
search, common word          13.97ms   14.97ms     61
search, rare                 11.17ms   12.21ms     20

after 0008:
query                            p50       p95   rows
title, page 1                  280µs     530µs     61
title, deep page               790µs     840µs     61
videos by title, page 1        780µs     870µs     61
recent, page 1 (Home)          220µs     250µs     11
recent, deep page              740µs     850µs     61
actor filter                   4.8ms    4.96ms     61
search, common word           2.83ms    2.91ms     61
search, rare                   510µs     530µs     20
```

Every list query was a sort of the whole visible table before 0008 (11–25 ms at 100k); after, an index seek plus LIMIT rows (0.2–0.8 ms), deep pages included. Search moves from a sequential ILIKE to the trigram index. The actor filter stays at ~5 ms (an EXISTS per candidate row) — acceptable; revisit with a join-first plan if a library gets far bigger. None of this points at Redis: the slowest query is single-digit milliseconds on a laptop, on 100× a realistic personal library (ADR 009).

## Extraction workers (extractbench, 2026-12-28)

```text
10 CPUs
workers        wall  speedup
1            1.688s    1.00x
2             903ms    1.87x
4             539ms    3.13x
8             407ms    4.14x
```

4 workers is the default: 3.1× over one; 8 adds only a third more (each ffmpeg decode is already multi-threaded) while starving the request path.

## Shutdown drill (2026-12-28)

40 hardlinked 235 MB films, VELORA_WORKERS=1, SIGTERM 2 s into extraction with an ffprobe child running: exit code 0 after 0.01 s; no ffmpeg/ffprobe left; no .tmp files in the cache; 20 complete video_metadata rows, no half rows, no attempts counted for the interrupted file.
