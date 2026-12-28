-- Shorts (ADR 015): K pre-generated 30-second clips per video, chosen deterministically from
-- the file; comics need no files (a short is a run of existing pages).
create table video_shorts (
    media_id     bigint      not null references media (id) on delete cascade,
    n            int         not null check (n >= 0),
    start_ms     bigint      not null check (start_ms >= 0),
    duration_ms  bigint      not null check (duration_ms > 0),
    path         text        not null,            -- relative to VELORA_CACHE_DIR
    generated_at timestamptz not null default now(),
    primary key (media_id, n)
);

alter table video_metadata
    add column shorts_source_mod_time timestamptz,
    add column shorts_attempts        int not null default 0 check (shorts_attempts >= 0),
    add column shorts_error           text;
