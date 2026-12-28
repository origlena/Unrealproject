-- CraftoLearn V9: 5-Day Expiring Photo Submission Review Columns (Idempotent)
-- Safe to run multiple times on existing Supabase PostgreSQL databases.

alter table if exists public.submissions
  add column if not exists project_slug text,
  add column if not exists photo_path text,
  add column if not exists photo_expires_at timestamptz,
  add column if not exists photo_purged_at timestamptz,
  add column if not exists review_note text not null default '',
  add column if not exists reviewed_by text,
  add column if not exists reviewed_at timestamptz;

create index if not exists idx_submissions_status on public.submissions (status);
create index if not exists idx_submissions_project_slug on public.submissions (project_slug);
create index if not exists idx_submissions_photo_expires_at
  on public.submissions (photo_expires_at)
  where photo_path is not null and photo_purged_at is null;
