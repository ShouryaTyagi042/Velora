-- Long-press previews (ADR 011): one short muted montage per video, pre-generated.
-- Same bookkeeping as metadata: keyed on the file's mod time, bounded retries per version.
alter table video_metadata
    add column preview_path            text,          -- relative to VELORA_CACHE_DIR
    add column preview_generated_at    timestamptz,
    add column preview_source_mod_time timestamptz,
    add column preview_attempts        int not null default 0 check (preview_attempts >= 0),
    add column preview_error           text;
