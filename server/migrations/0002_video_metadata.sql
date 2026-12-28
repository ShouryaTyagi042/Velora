-- Filled by metadata extraction (ffprobe). One row per video, removed with it.
create table video_metadata (
    media_id     bigint primary key references media (id) on delete cascade,
    duration_ms  bigint check (duration_ms >= 0),
    width        int check (width > 0),
    height       int check (height > 0),
    codec        text,
    fps          double precision check (fps > 0),
    extracted_at timestamptz
);
