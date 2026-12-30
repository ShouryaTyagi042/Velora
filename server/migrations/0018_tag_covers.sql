-- The video the owner chose to stand for a tag and play on its page. Null: the newest item that has it.
-- Used only while that video still carries the tag.
alter table tags add column cover_media_id bigint references media (id) on delete set null;
create index tags_cover_media on tags (cover_media_id) where cover_media_id is not null;
