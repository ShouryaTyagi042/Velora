-- Where each user is in each item. One row per (user, item): PUT is a state, not an event.
-- updated_at is the client's timestamp of the observation; the upsert only moves it forward,
-- so a late or replayed request can't rewind anyone (the timestamp guard).
-- user_id defaults to 1 until users exist (M11 adds the table, the FK, and drops the default).
create table watch_progress (
    user_id     bigint      not null default 1,
    media_id    bigint      not null references media (id) on delete cascade,
    position_ms bigint      not null check (position_ms >= 0),
    duration_ms bigint      not null check (duration_ms > 0),
    completed   boolean     not null,
    updated_at  timestamptz not null,
    primary key (user_id, media_id)
);

create table reading_progress (
    user_id    bigint      not null default 1,
    media_id   bigint      not null references media (id) on delete cascade,
    page       int         not null check (page >= 1),
    page_count int         not null check (page_count >= 1),
    completed  boolean     not null,
    updated_at timestamptz not null,
    primary key (user_id, media_id),
    check (page <= page_count)
);

-- Continue Watching / Reading: newest unfinished first, per user.
create index watch_progress_continue on watch_progress (user_id, updated_at desc) where not completed;
create index reading_progress_continue on reading_progress (user_id, updated_at desc) where not completed;
