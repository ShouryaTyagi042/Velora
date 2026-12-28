-- Bounds from the validation table (README "Input bounds"), enforced by the database too, so a
-- bug in one handler can't write what every other reader assumes impossible.
-- Two steps per constraint: add NOT VALID (instant, checks new rows only), then VALIDATE (scans
-- existing rows without blocking writes). On a big table that keeps the migration from locking.
alter table watch_progress add constraint watch_progress_position_le_duration
    check (position_ms <= duration_ms) not valid;
alter table watch_progress validate constraint watch_progress_position_le_duration;

alter table watch_progress add constraint watch_progress_duration_bound
    check (duration_ms <= 7 * 24 * 3600 * 1000) not valid;
alter table watch_progress validate constraint watch_progress_duration_bound;

alter table reading_progress add constraint reading_progress_page_count_bound
    check (page_count <= 100000) not valid;
alter table reading_progress validate constraint reading_progress_page_count_bound;

alter table media add constraint media_title_length
    check (length(title) between 1 and 1000) not valid;
alter table media validate constraint media_title_length;

alter table media add constraint media_rel_path_relative
    check (rel_path <> '' and left(rel_path, 1) <> '/' and rel_path not like '%..%') not valid;
alter table media validate constraint media_rel_path_relative;

alter table comic_metadata add constraint comic_page_count_bound
    check (page_count <= 100000) not valid;
alter table comic_metadata validate constraint comic_page_count_bound;
