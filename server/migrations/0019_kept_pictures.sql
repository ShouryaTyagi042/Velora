-- The video whose thumbnail stays an actor's picture although another was chosen to play on their
-- page. Null: the picture is the thumbnail of media_id, the chosen video, as before.
alter table actor_portraits add column picture_media_id bigint references media (id) on delete set null;
create index actor_portraits_picture on actor_portraits (picture_media_id) where picture_media_id is not null;
