-- One row per library item. Files are the source of truth (ADR 004): a scan that no longer
-- sees a file sets missing_since; rows are never deleted, so progress and manual actors survive
-- a drive that was briefly unmounted.
create table media (
    id            bigint generated always as identity primary key,
    fingerprint   text        not null unique,          -- identity across scans: hash of rel_path today
    kind          text        not null check (kind in ('video', 'comic')),
    title         text        not null,
    rel_path      text        not null unique,          -- relative to VELORA_MEDIA_DIR, slash-separated
    mime_type     text        not null default '',
    size_bytes    bigint      not null check (size_bytes >= 0),
    mod_time      timestamptz not null,
    added_at      timestamptz not null default now(),
    last_seen_at  timestamptz not null,
    missing_since timestamptz
);

create index media_visible_kind_title on media (kind, lower(title), id) where missing_since is null;
