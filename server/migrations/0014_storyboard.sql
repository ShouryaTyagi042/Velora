-- Seek thumbnails: one JPEG sheet of evenly spaced frames per video, shown over the player's
-- seek bar. storyboard holds the sheet's layout (interval, count, columns, tile size) as the
-- API sends it. Same bookkeeping as previews: keyed on the file's mod time, bounded retries.
alter table video_metadata
    add column storyboard_path            text,          -- relative to VELORA_CACHE_DIR
    add column storyboard                 jsonb,
    add column storyboard_source_mod_time timestamptz,
    add column storyboard_attempts        int not null default 0 check (storyboard_attempts >= 0),
    add column storyboard_error           text,
    add constraint storyboard_path_has_layout check ((storyboard_path is null) = (storyboard is null));
