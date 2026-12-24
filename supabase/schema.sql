-- ============================================================
-- CraftoLearn V2 — Supabase (PostgreSQL) Primary Database Schema
-- Run this once in your Supabase Dashboard -> SQL Editor.
-- All tables use Row Level Security (RLS): server-side API routes
-- connect with SUPABASE_SECRET_KEY (sb_secret_..., never exposed to browser)
-- after verifying Firebase ID tokens & resource ownership.
-- ============================================================

-- Helper function to keep updated_at fresh
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. Users (keyed by Firebase Auth UID)
create table if not exists public.users (
  id text primary key,
  email text,
  name text,
  role text not null default 'customer' check (role in ('customer', 'educator', 'admin')),
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_users_email on public.users (lower(email));

-- 2. Products
create table if not exists public.products (
  id text primary key,
  slug text unique,
  name text not null default '',
  category_id text,
  status text not null default 'draft',
  price numeric not null default 0,
  stock integer not null default 0,
  featured boolean not null default false,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_products_status on public.products (status);
create index if not exists idx_products_category on public.products (category_id);

-- 3. Projects
create table if not exists public.projects (
  id text primary key,
  slug text unique,
  title text not null default '',
  category text,
  difficulty text,
  status text not null default 'draft',
  price numeric,
  stock integer,
  featured boolean not null default false,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_projects_status on public.projects (status);
create index if not exists idx_projects_category on public.projects (category);

-- 4. Categories
create table if not exists public.categories (
  id text primary key,
  slug text unique,
  name text not null default '',
  sort_order integer not null default 0,
  status text not null default 'active',
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. Orders (server-authoritative — created & finalized exclusively via Express API)
create table if not exists public.orders (
  id text primary key,
  order_number text unique,
  user_id text not null,
  customer_email text,
  customer_phone text,
  payment_status text not null default 'pending',
  fulfillment_status text not null default 'pending',
  order_status text not null default 'pending',
  razorpay_order_id text,
  razorpay_payment_id text,
  total_amount numeric not null default 0,
  inventory_deducted boolean not null default false,
  entitlements_granted boolean not null default false,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_orders_user_id on public.orders (user_id);
create index if not exists idx_orders_rzp_order_id on public.orders (razorpay_order_id);
create index if not exists idx_orders_payment_status on public.orders (payment_status);

-- 6. Razorpay Webhook Events (idempotency log)
create table if not exists public.razorpay_webhook_events (
  id text primary key,
  event_type text,
  razorpay_order_id text,
  razorpay_payment_id text,
  result jsonb not null default '{}'::jsonb,
  processed_at timestamptz not null default now()
);

-- 7. Coupons (server-validated at checkout)
create table if not exists public.coupons (
  id text primary key,
  code text unique not null,
  is_active boolean not null default true,
  used_count integer not null default 0,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 8. Certificates (server-issued)
create table if not exists public.certificates (
  id text primary key,
  certificate_id text unique not null,
  user_id text not null,
  project_id text not null,
  submission_id text,
  status text not null default 'active',
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_certificates_user_id on public.certificates (user_id);
create index if not exists idx_certificates_project_id on public.certificates (project_id);

-- 9. User Entitlements (server-granted after verified payment)
create table if not exists public.user_entitlements (
  id text primary key,
  user_id text not null,
  project_id text,
  product_id text,
  order_id text,
  status text not null default 'active',
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_entitlements_user_id on public.user_entitlements (user_id);

-- 10. User Project Progress
create table if not exists public.user_progress (
  id text primary key,
  user_id text not null,
  project_id text not null,
  is_completed boolean not null default false,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_user_progress_user_id on public.user_progress (user_id);

-- 11. Project Submissions
create table if not exists public.submissions (
  id text primary key,
  user_id text not null,
  project_id text not null,
  status text not null default 'pending',
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_submissions_user_id on public.submissions (user_id);
create index if not exists idx_submissions_project_id on public.submissions (project_id);

-- 12. Wishlists
create table if not exists public.wishlists (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 13. Feedback & Reviews
create table if not exists public.feedback (
  id text primary key,
  user_id text,
  user_email text,
  is_approved boolean not null default true,
  is_featured boolean not null default true,
  rating integer,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_feedback_approved on public.feedback (is_approved);

-- 14. FAQs
create table if not exists public.faqs (
  id text primary key,
  sort_order integer not null default 0,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 15. Site Announcements
create table if not exists public.announcements (
  id text primary key,
  active boolean not null default false,
  sort_order integer not null default 0,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 16. Hero Banners
create table if not exists public.hero_banners (
  id text primary key,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 17. Site Content & Settings (site_settings, certificate_config, hero_banners_meta)
create table if not exists public.site_content (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 18. Public Maker Profiles
create table if not exists public.maker_profiles (
  id text primary key,
  username text unique,
  is_public boolean not null default true,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 19. Community Project Showcases
create table if not exists public.showcases (
  id text primary key,
  user_id text not null,
  project_id text not null,
  visibility text not null default 'draft',
  moderation_status text not null default 'pending_review',
  is_featured boolean not null default false,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_showcases_user_id on public.showcases (user_id);
create index if not exists idx_showcases_public on public.showcases (visibility, moderation_status);

-- 20. Classrooms
create table if not exists public.classrooms (
  id text primary key,
  owner_educator_id text not null,
  join_code text unique,
  status text not null default 'active',
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 21. Classroom Enrollments
create table if not exists public.classroom_enrollments (
  id text primary key,
  classroom_id text not null,
  student_user_id text not null,
  status text not null default 'active',
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_enrollments_classroom on public.classroom_enrollments (classroom_id);
create index if not exists idx_enrollments_student on public.classroom_enrollments (student_user_id);

-- 22. Classroom Assignments
create table if not exists public.classroom_assignments (
  id text primary key,
  classroom_id text not null,
  project_id text not null,
  status text not null default 'active',
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_assignments_classroom on public.classroom_assignments (classroom_id);

-- 23. Classroom Feedback
create table if not exists public.classroom_feedback (
  id text primary key,
  classroom_id text not null,
  assignment_id text not null,
  submission_id text not null,
  student_user_id text not null,
  educator_id text not null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 24. Digital Lab Sessions
create table if not exists public.digital_lab_sessions (
  id text primary key,
  user_id text not null,
  project_id text not null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_lab_sessions_user on public.digital_lab_sessions (user_id);

-- 25. Lab Evidence Snapshots
create table if not exists public.lab_evidence (
  id text primary key,
  user_id text not null,
  project_id text not null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_lab_evidence_user on public.lab_evidence (user_id);

-- Enable Row Level Security (RLS) on every table — deny all direct anon writes/reads by default.
-- Express API uses SUPABASE_SECRET_KEY (sb_secret_...) after verifying Firebase ID tokens & ownership.
alter table public.users enable row level security;
alter table public.products enable row level security;
alter table public.projects enable row level security;
alter table public.categories enable row level security;
alter table public.orders enable row level security;
alter table public.razorpay_webhook_events enable row level security;
alter table public.coupons enable row level security;
alter table public.certificates enable row level security;
alter table public.user_entitlements enable row level security;
alter table public.user_progress enable row level security;
alter table public.submissions enable row level security;
alter table public.wishlists enable row level security;
alter table public.feedback enable row level security;
alter table public.faqs enable row level security;
alter table public.announcements enable row level security;
alter table public.hero_banners enable row level security;
alter table public.site_content enable row level security;
alter table public.maker_profiles enable row level security;
alter table public.showcases enable row level security;
alter table public.classrooms enable row level security;
alter table public.classroom_enrollments enable row level security;
alter table public.classroom_assignments enable row level security;
alter table public.classroom_feedback enable row level security;
alter table public.digital_lab_sessions enable row level security;
alter table public.lab_evidence enable row level security;

-- Narrow read-only public RLS policies for catalog & marketing tables (if read directly via anon key)
drop policy if exists "public_read_published_products" on public.products;
create policy "public_read_published_products" on public.products
  for select using (status = 'published');

drop policy if exists "public_read_published_projects" on public.projects;
create policy "public_read_published_projects" on public.projects
  for select using (status = 'published');

drop policy if exists "public_read_categories" on public.categories;
create policy "public_read_categories" on public.categories
  for select using (true);

drop policy if exists "public_read_faqs" on public.faqs;
create policy "public_read_faqs" on public.faqs
  for select using (true);

drop policy if exists "public_read_active_announcements" on public.announcements;
create policy "public_read_active_announcements" on public.announcements
  for select using (active = true);

drop policy if exists "public_read_active_banners" on public.hero_banners;
create policy "public_read_active_banners" on public.hero_banners
  for select using (is_active = true);

drop policy if exists "public_read_site_settings" on public.site_content;
create policy "public_read_site_settings" on public.site_content
  for select using (id in ('site_settings', 'certificate_config'));

drop policy if exists "public_read_approved_showcases" on public.showcases;
create policy "public_read_approved_showcases" on public.showcases
  for select using (visibility = 'published' and moderation_status = 'approved');

drop policy if exists "public_read_public_maker_profiles" on public.maker_profiles;
create policy "public_read_public_maker_profiles" on public.maker_profiles
  for select using (is_public = true);

-- Triggers for automatic updated_at
do $$
declare
  t text;
begin
  foreach t in array array[
    'users','products','projects','categories','orders','coupons',
    'certificates','user_entitlements','user_progress','submissions',
    'wishlists','feedback','faqs','announcements','hero_banners',
    'site_content','maker_profiles','showcases','classrooms',
    'classroom_enrollments','classroom_assignments','classroom_feedback',
    'digital_lab_sessions','lab_evidence'
  ] loop
    execute format('drop trigger if exists trg_%I_updated_at on public.%I', t, t);
    execute format('create trigger trg_%I_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
  end loop;
end $$;

-- ============================================================
-- Explicit Data API Grants (Required for Supabase 2026+ projects)
-- Since May 2026 (new projects) / Oct 2026 (all projects), newly
-- created public tables are NOT automatically exposed to Data APIs.
-- Least-privilege grants:
--   - service_role (used by server-side SUPABASE_SECRET_KEY): full CRUD
--   - anon / authenticated: SELECT-only on narrow public catalog/marketing tables
-- ============================================================
grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on table
  public.users,
  public.products,
  public.projects,
  public.categories,
  public.orders,
  public.razorpay_webhook_events,
  public.coupons,
  public.certificates,
  public.user_entitlements,
  public.user_progress,
  public.submissions,
  public.wishlists,
  public.feedback,
  public.faqs,
  public.announcements,
  public.hero_banners,
  public.site_content,
  public.maker_profiles,
  public.showcases,
  public.classrooms,
  public.classroom_enrollments,
  public.classroom_assignments,
  public.classroom_feedback,
  public.digital_lab_sessions,
  public.lab_evidence
to service_role;

grant select on table
  public.products,
  public.projects,
  public.categories,
  public.faqs,
  public.announcements,
  public.hero_banners,
  public.site_content,
  public.maker_profiles,
  public.showcases
to anon, authenticated;
