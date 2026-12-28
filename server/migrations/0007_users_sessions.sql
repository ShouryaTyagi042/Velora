-- Users and their sessions. No signup endpoint: accounts are made with `velora-admin create-user`.
create table users (
    id            bigint generated always as identity primary key,
    username      text        not null check (length(username) between 1 and 64),
    password_hash text        not null,
    created_at    timestamptz not null default now()
);
create unique index users_username_lower on users (lower(username));

-- An opaque session token, stored only as its SHA-256: a leaked table can't be replayed.
-- expires_at slides forward on use (at most once a day), so active sessions don't expire.
create table sessions (
    token_hash  text        primary key,
    user_id     bigint      not null references users (id) on delete cascade,
    created_at  timestamptz not null default now(),
    expires_at  timestamptz not null
);
create index sessions_user on sessions (user_id);
create index sessions_expires on sessions (expires_at);

-- Progress now belongs to real users. NOT VALID keeps rows written before accounts existed
-- (all user 1): the first account created gets id 1 and owns them. New rows are checked.
alter table watch_progress alter column user_id drop default;
alter table reading_progress alter column user_id drop default;
alter table watch_progress add constraint watch_progress_user_fk
    foreign key (user_id) references users (id) on delete cascade not valid;
alter table reading_progress add constraint reading_progress_user_fk
    foreign key (user_id) references users (id) on delete cascade not valid;
