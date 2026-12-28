-- Extraction bookkeeping. source_mod_time is the media.mod_time the row was produced from:
-- when the file changes, the row is stale and extraction runs again (idempotent on mod_time).
-- attempts bounds retries of a file that ffprobe/ffmpeg can't read.
alter table video_metadata
    add column attempts        int not null default 0 check (attempts >= 0),
    add column last_error      text,
    add column thumbnail_path  text,          -- relative to VELORA_CACHE_DIR
    add column source_mod_time timestamptz;
