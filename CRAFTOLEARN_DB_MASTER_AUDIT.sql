-- =============================================================================
-- CRAFTOLEARN_DB_MASTER_AUDIT.sql
-- Consolidated Read-Only Live DB Health & Drift-Check Queries (SECTION A)
-- + Idempotent V7 Repair & Reference Schema (SECTION B)
--
-- Grounded directly against:
--   - supabase/schema.sql (23 tables, 6 callable RPCs, 2 triggers, 12 policies)
--   - server/lib/addresses.ts (public.user_addresses)
--   - server/lib/notifications.ts (public.user_notifications)
--   - server/lib/storePolicy.ts (public.products.product_type)
--   - server/lib/storage.ts & src/services/storageService.ts (catalog-media, student-uploads)
--   - server/lib/mobileRouter.ts & src/pages/PaymentSessionPage.tsx (minus-paise UPI discount)
--   - server/lib/orderLab.ts (strict kit-only Digital Lab unlock)
--
-- HOW TO USE:
--   1. Run SECTION A first (100% READ-ONLY SELECT queries). Review drift output.
--   2. Review and run SECTION B only when you are ready to apply idempotent repairs.
--   3. Ends with NOTIFY pgrst, 'reload schema'; so PostgREST picks up changes immediately.
-- =============================================================================


-- #############################################################################
-- SECTION A: READ-ONLY LIVE DB HEALTH & DRIFT CHECKS (SAFE — NO MUTATIONS)
-- #############################################################################

-- A1. Check all 25 expected public tables (flags any MISSING table)
with expected_tables(table_name) as (
  values
    ('users'),
    ('products'),
    ('projects'),
    ('categories'),
    ('orders'),
    ('coupons'),
    ('certificates'),
    ('user_entitlements'),
    ('user_progress'),
    ('submissions'),
    ('wishlists'),
    ('feedback'),
    ('faqs'),
    ('announcements'),
    ('hero_banners'),
    ('site_content'),
    ('digital_lab_sessions'),
    ('lab_evidence'),
    ('profiles'),
    ('payment_sessions'),
    ('webhook_events'),
    ('upi_sessions'),
    ('unmatched_upi_credits'),
    ('user_addresses'),
    ('user_notifications')
)
select
  e.table_name,
  case when t.table_name is not null then 'PRESENT' else 'MISSING' end as status,
  coalesce(c.relrowsecurity, false) as rls_enabled
from expected_tables e
left join information_schema.tables t
  on t.table_schema = 'public' and t.table_name = e.table_name
left join pg_class c
  on c.relname = e.table_name
  and c.relnamespace = 'public'::regnamespace
order by status asc, e.table_name asc;

-- A2. Check critical drifted columns across public.*
with expected_cols(table_name, column_name) as (
  values
    ('products', 'product_type'),
    ('orders', 'items'),
    ('orders', 'inventory_deducted'),
    ('orders', 'entitlements_granted'),
    ('orders', 'total_amount'),
    ('user_addresses', 'custom_label'),
    ('user_addresses', 'full_name'),
    ('user_addresses', 'alt_phone'),
    ('user_addresses', 'address_line1'),
    ('user_addresses', 'address_line2'),
    ('user_addresses', 'delivery_instructions'),
    ('user_addresses', 'formatted_map_address'),
    ('user_addresses', 'is_default'),
    ('user_notifications', 'user_id'),
    ('user_notifications', 'type'),
    ('user_notifications', 'title'),
    ('user_notifications', 'body'),
    ('user_notifications', 'action_url'),
    ('user_notifications', 'is_read'),
    ('user_notifications', 'metadata'),
    ('user_notifications', 'created_at')
)
select
  e.table_name,
  e.column_name,
  case when c.column_name is not null then 'PRESENT' else 'MISSING' end as status,
  c.data_type,
  c.is_nullable,
  c.column_default
from expected_cols e
left join information_schema.columns c
  on c.table_schema = 'public'
  and c.table_name = e.table_name
  and c.column_name = e.column_name
order by status asc, e.table_name asc, e.column_name asc;

-- A3. Inspect all public.* RPC signatures and security mode
select
  p.proname as function_name,
  pg_get_function_identity_arguments(p.oid) as identity_args,
  p.prosecdef as security_definer,
  p.proconfig as config_settings
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
order by p.proname asc;

-- A4. CRITICAL DRIFT CHECK: create_locked_upi_session plus-paise vs minus-paise
--     and finalize_paid_order part-exclusion guard
select
  p.proname as function_name,
  case
    when p.proname = 'create_locked_upi_session' and pg_get_functiondef(p.oid) ilike '%v_base_paise - v_offset%'
      then 'OK: MINUS-PAISE DISCOUNT'
    when p.proname = 'create_locked_upi_session' and pg_get_functiondef(p.oid) ilike '%v_base_paise + v_offset%'
      then 'DRIFT (P0): STILL PLUS-PAISE (OVERCHARGING!)'
    when p.proname = 'finalize_paid_order' and pg_get_functiondef(p.oid) ilike '%''part''%'
      then 'OK: PART GUARD PRESENT'
    when p.proname = 'finalize_paid_order'
      then 'DRIFT (P0): MISSING EXPLICIT PART EXCLUSION GUARD'
    else 'REVIEW'
  end as audit_verdict
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('create_locked_upi_session', 'finalize_paid_order');

-- A5. Inspect RLS policies on public.* and storage.objects
select
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
from pg_policies
where schemaname in ('public', 'storage')
order by schemaname asc, tablename asc, policyname asc;

-- A6. Audit supabase_realtime publication membership (expect upi_sessions & user_notifications)
select
  pubname,
  schemaname,
  tablename
from pg_publication_tables
where pubname = 'supabase_realtime'
  and schemaname = 'public'
order by tablename asc;

-- A7. Audit storage.buckets (flags legacy or unexpected buckets)
select
  id as bucket_id,
  name,
  public as is_public,
  file_size_limit,
  allowed_mime_types,
  case
    when id in ('catalog-media', 'student-uploads') then 'EXPECTED (V7)'
    when id = 'craftolearn-uploads' then 'LEGACY / UNUSED'
    else 'UNEXPECTED — REVIEW'
  end as audit_status
from storage.buckets
order by id asc;

-- A8. Audit explicit table grants for service_role, authenticated, anon
select
  table_schema,
  table_name,
  grantee,
  string_agg(privilege_type, ', ' order by privilege_type) as privileges
from information_schema.role_table_grants
where table_schema = 'public'
  and grantee in ('service_role', 'authenticated', 'anon')
group by table_schema, table_name, grantee
order by table_name asc, grantee asc;

-- A9. Audit routine EXECUTE privileges for public / anon / authenticated / service_role
select
  routine_name,
  grantee,
  privilege_type
from information_schema.routine_privileges
where routine_schema = 'public'
  and grantee in ('PUBLIC', 'anon', 'authenticated', 'service_role')
order by routine_name asc, grantee asc;


-- #############################################################################
-- SECTION B: CONSOLIDATED IDEMPOTENT V7 REPAIR & REFERENCE SCHEMA
-- Safe to run on fresh DB or existing V6/V7 DB (uses IF NOT EXISTS / OR REPLACE)
-- #############################################################################

create extension if not exists pgcrypto;

-- B1. Shared updated_at trigger helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- B2. Core tables (idempotent reference for all 25 tables)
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

create table if not exists public.products (
  id text primary key,
  slug text unique,
  name text not null default '',
  category_id text,
  product_type text not null default 'kit' check (product_type in ('kit', 'part')),
  status text not null default 'draft',
  price numeric not null default 0,
  stock integer not null default 0,
  featured boolean not null default false,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.products
  add column if not exists product_type text not null default 'kit';
do $$
begin
  alter table public.products
    add constraint products_product_type_check check (product_type in ('kit', 'part'));
exception
  when duplicate_object then null;
end;
$$;
create index if not exists idx_products_status on public.products (status);
create index if not exists idx_products_category on public.products (category_id);
create index if not exists idx_products_product_type on public.products (product_type);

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
  items jsonb not null default '[]'::jsonb,
  inventory_deducted boolean not null default false,
  entitlements_granted boolean not null default false,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.orders
  add column if not exists items jsonb not null default '[]'::jsonb;
create index if not exists idx_orders_user_id on public.orders (user_id);
create index if not exists idx_orders_rzp_order_id on public.orders (razorpay_order_id);
create index if not exists idx_orders_payment_status on public.orders (payment_status);

create table if not exists public.coupons (
  id text primary key,
  code text unique not null,
  is_active boolean not null default true,
  used_count integer not null default 0,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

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

create table if not exists public.wishlists (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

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

create table if not exists public.faqs (
  id text primary key,
  sort_order integer not null default 0,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.announcements (
  id text primary key,
  active boolean not null default false,
  sort_order integer not null default 0,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.hero_banners (
  id text primary key,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.site_content (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.digital_lab_sessions (
  id text primary key,
  user_id text not null,
  project_id text not null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_lab_sessions_user on public.digital_lab_sessions (user_id);

create table if not exists public.lab_evidence (
  id text primary key,
  user_id text not null,
  project_id text not null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_lab_evidence_user on public.lab_evidence (user_id);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  role text not null default 'student' check (role in ('student', 'customer', 'educator', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.payment_sessions (
  id uuid primary key default gen_random_uuid(),
  order_id text not null references public.orders(id) on delete cascade,
  user_id text not null,
  provider text not null default 'mock',
  amount numeric not null default 0,
  currency text not null default 'INR',
  status text not null default 'pending',
  gateway_order_id text,
  gateway_payment_id text,
  utr_number text,
  failure_reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_payment_sessions_order on public.payment_sessions (order_id);
create index if not exists idx_payment_sessions_user on public.payment_sessions (user_id);

create table if not exists public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  event_id text,
  event_type text,
  payload jsonb not null default '{}'::jsonb,
  processed boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.upi_sessions (
  id uuid primary key default gen_random_uuid(),
  order_id text not null references public.orders(id) on delete cascade,
  user_id text not null,
  base_amount_paise integer not null check (base_amount_paise > 0),
  paise_offset integer not null check (paise_offset >= 1 and paise_offset <= 99),
  locked_amount_paise integer not null check (locked_amount_paise > 0),
  upi_vpa text not null,
  merchant_name text not null default 'CraftoLearn',
  upi_intent text not null,
  status text not null default 'pending' check (status in ('pending', 'paid', 'expired', 'manual_review', 'rejected')),
  utr_number text,
  matched_via text,
  admin_note text,
  raw_bridge_payload jsonb,
  paid_at timestamptz,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists uq_upi_sessions_pending_locked_amount
  on public.upi_sessions (locked_amount_paise)
  where status = 'pending';
create unique index if not exists uq_upi_sessions_utr_claimed
  on public.upi_sessions (utr_number)
  where utr_number is not null and status in ('paid', 'manual_review');
create index if not exists idx_upi_sessions_order on public.upi_sessions (order_id);
create index if not exists idx_upi_sessions_user on public.upi_sessions (user_id);
create index if not exists idx_upi_sessions_status_expires on public.upi_sessions (status, expires_at);

create table if not exists public.unmatched_upi_credits (
  id uuid primary key default gen_random_uuid(),
  amount_paise integer not null check (amount_paise > 0),
  utr_number text,
  sender_name text,
  sender_vpa text,
  source_app text,
  raw_payload jsonb not null default '{}'::jsonb,
  received_at timestamptz not null default now(),
  reconciled boolean not null default false,
  reconciled_session_id uuid references public.upi_sessions(id) on delete set null
);
create unique index if not exists uq_unmatched_upi_credits_utr
  on public.unmatched_upi_credits (utr_number)
  where utr_number is not null;
create index if not exists idx_unmatched_upi_credits_amount_reconciled
  on public.unmatched_upi_credits (amount_paise, reconciled);

-- B3. Previously MISSING from schema.sql: public.user_addresses (Saved Addresses)
create table if not exists public.user_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  label text not null default 'Home',
  custom_label text not null default '',
  full_name text not null,
  phone text not null,
  alt_phone text not null default '',
  address_line1 text not null,
  address_line2 text not null default '',
  landmark text not null default '',
  city text not null,
  state text not null,
  pincode text not null,
  delivery_instructions text not null default '',
  latitude double precision,
  longitude double precision,
  formatted_map_address text not null default '',
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_user_addresses_user_id on public.user_addresses (user_id);
create unique index if not exists uq_user_addresses_single_default
  on public.user_addresses (user_id)
  where is_default = true;

drop trigger if exists trg_user_addresses_updated_at on public.user_addresses;
create trigger trg_user_addresses_updated_at
  before update on public.user_addresses
  for each row execute function public.set_updated_at();

alter table public.user_addresses enable row level security;

drop policy if exists "user_addresses_select_own" on public.user_addresses;
create policy "user_addresses_select_own" on public.user_addresses
  for select using (auth.uid()::text = user_id);

drop policy if exists "user_addresses_insert_own" on public.user_addresses;
create policy "user_addresses_insert_own" on public.user_addresses
  for insert with check (auth.uid()::text = user_id);

drop policy if exists "user_addresses_update_own" on public.user_addresses;
create policy "user_addresses_update_own" on public.user_addresses
  for update using (auth.uid()::text = user_id)
  with check (auth.uid()::text = user_id);

drop policy if exists "user_addresses_delete_own" on public.user_addresses;
create policy "user_addresses_delete_own" on public.user_addresses
  for delete using (auth.uid()::text = user_id);

-- B4. Previously MISSING from schema.sql: public.user_notifications (V7 Realtime)
create table if not exists public.user_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  type text not null default 'system'
    check (type in ('order', 'payment', 'shipping', 'lab', 'stock', 'promo', 'system')),
  title text not null,
  body text not null,
  action_url text,
  is_read boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_user_notifications_user_created
  on public.user_notifications (user_id, created_at desc);
create index if not exists idx_user_notifications_unread
  on public.user_notifications (user_id, is_read)
  where is_read = false;

alter table public.user_notifications enable row level security;

drop policy if exists "user_notifications_select_own" on public.user_notifications;
create policy "user_notifications_select_own" on public.user_notifications
  for select using (auth.uid()::text = user_id);

drop policy if exists "user_notifications_update_own" on public.user_notifications;
create policy "user_notifications_update_own" on public.user_notifications
  for update using (auth.uid()::text = user_id)
  with check (auth.uid()::text = user_id);

drop policy if exists "user_notifications_delete_own" on public.user_notifications;
create policy "user_notifications_delete_own" on public.user_notifications
  for delete using (auth.uid()::text = user_id);

-- Enable Realtime postgres_changes on upi_sessions and user_notifications
do $$
begin
  alter publication supabase_realtime add table public.upi_sessions;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;
do $$
begin
  alter publication supabase_realtime add table public.user_notifications;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;

-- Ensure RLS is enabled on all 25 tables
alter table public.users enable row level security;
alter table public.products enable row level security;
alter table public.projects enable row level security;
alter table public.categories enable row level security;
alter table public.orders enable row level security;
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
alter table public.digital_lab_sessions enable row level security;
alter table public.lab_evidence enable row level security;
alter table public.profiles enable row level security;
alter table public.payment_sessions enable row level security;
alter table public.webhook_events enable row level security;
alter table public.upi_sessions enable row level security;
alter table public.unmatched_upi_credits enable row level security;

-- B5. HARDENED finalize_paid_order RPC (strict kit-only Digital Lab unlock + item_type='project' resolution)
create or replace function public.finalize_paid_order(
  p_order_id text,
  p_session_id uuid default null,
  p_provider text default 'mock',
  p_gateway_payment_id text default null,
  p_utr_number text default null
)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_order public.orders;
  v_order_data jsonb;
  v_items jsonb;
  v_item jsonb;
  v_item_type text;
  v_product_type text;
  v_product_id text;
  v_project_id text;
  v_project_slug text;
  v_synced_product_id text;
  v_resolved_slug text;
  v_resolved_proj_id text;
  v_qty integer;
  v_stock integer;
  v_prod_data jsonb;
  v_proj_data jsonb;
  v_ent_data jsonb;
  v_ent_projects jsonb;
  v_ent_ids jsonb;
  v_coupon_code text;
  v_now text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
  select * into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    return jsonb_build_object('found', false, 'already_processed', false, 'order_id', p_order_id);
  end if;

  if v_order.inventory_deducted = true or v_order.payment_status = 'paid' then
    if p_session_id is not null then
      update public.payment_sessions
      set status = 'succeeded',
          gateway_payment_id = coalesce(p_gateway_payment_id, gateway_payment_id),
          utr_number = coalesce(p_utr_number, utr_number)
      where id = p_session_id and order_id = p_order_id;
    end if;
    return jsonb_build_object('found', true, 'already_processed', true, 'order_id', v_order.id);
  end if;

  v_order_data := coalesce(v_order.data, '{}'::jsonb) || jsonb_build_object(
    'paymentStatus', 'paid',
    'orderStatus', case when v_order.order_status = 'pending' then 'confirmed' else v_order.order_status end,
    'fulfillmentStatus', case when v_order.fulfillment_status = 'created' then 'paid' else v_order.fulfillment_status end,
    'paymentProvider', coalesce(p_provider, 'upi_bridge'),
    'paymentMethod', coalesce(p_provider, 'upi_bridge'),
    'gatewayPaymentId', coalesce(p_gateway_payment_id, v_order.data->>'gatewayPaymentId'),
    'utrNumber', coalesce(p_utr_number, v_order.data->>'utrNumber'),
    'paidAt', v_now,
    'paymentVerifiedAt', v_now,
    'inventoryDeducted', true,
    'entitlementsGranted', true,
    'updatedAt', v_now
  );

  update public.orders
  set payment_status = 'paid',
      order_status = case when order_status = 'pending' then 'confirmed' else order_status end,
      fulfillment_status = case when fulfillment_status = 'created' then 'paid' else fulfillment_status end,
      razorpay_payment_id = case when p_provider = 'razorpay' then coalesce(p_gateway_payment_id, razorpay_payment_id) else razorpay_payment_id end,
      inventory_deducted = true,
      entitlements_granted = true,
      data = v_order_data
  where id = v_order.id;

  if p_session_id is not null then
    update public.payment_sessions
    set status = 'succeeded',
        gateway_payment_id = coalesce(p_gateway_payment_id, gateway_payment_id),
        utr_number = coalesce(p_utr_number, utr_number),
        failure_reason = null
    where id = p_session_id and order_id = v_order.id;
  end if;

  v_items := case
    when jsonb_typeof(v_order.items) = 'array' and jsonb_array_length(v_order.items) > 0 then v_order.items
    when jsonb_typeof(v_order.data->'items') = 'array' then v_order.data->'items'
    else '[]'::jsonb
  end;

  for v_item in select * from jsonb_array_elements(v_items)
  loop
    v_item_type := lower(trim(coalesce(v_item->>'item_type', v_item->>'itemType', 'product')));
    v_product_type := lower(trim(coalesce(v_item->>'product_type', v_item->>'productType', '')));
    v_product_id := nullif(trim(coalesce(v_item->>'product_id', v_item->>'productId', v_item->>'itemId', '')), '');
    v_project_id := nullif(trim(coalesce(v_item->>'project_id', v_item->>'projectId', '')), '');
    v_project_slug := nullif(trim(coalesce(v_item->>'project_slug', v_item->>'projectSlug', v_item->>'linkedProjectSlug', '')), '');
    v_synced_product_id := nullif(trim(coalesce(v_item->>'synced_product_id', v_item->>'syncedProductId', '')), '');
    v_qty := greatest(1, coalesce((v_item->>'quantity')::integer, 1));
    v_resolved_slug := null;
    v_resolved_proj_id := null;
    v_stock := null;
    v_prod_data := null;
    v_proj_data := null;

    if v_item_type = 'project' then
      -- Never treat item_type = 'project' as a spare part even if legacy client wrote product_type = 'part'
      v_product_type := 'kit';

      if coalesce(v_project_id, v_product_id) is not null then
        select id, slug, stock, data
        into v_resolved_proj_id, v_resolved_slug, v_stock, v_proj_data
        from public.projects
        where id = coalesce(v_project_id, v_product_id)
        for update;

        if found then
          v_project_id := v_resolved_proj_id;
          v_project_slug := coalesce(v_project_slug, nullif(trim(coalesce(v_resolved_slug, v_proj_data->>'slug', '')), ''));
          if v_stock is not null then
            update public.projects
            set stock = greatest(0, v_stock - v_qty),
                data = coalesce(v_proj_data, '{}'::jsonb) || jsonb_build_object('stock', greatest(0, v_stock - v_qty), 'updatedAt', v_now)
            where id = v_project_id;
          end if;

          -- Also decrement synced public.products kit stock accurately
          declare
            v_prod_lookup_id text := coalesce(v_synced_product_id, nullif(trim(coalesce(v_proj_data->>'productId', '')), ''));
            v_matched_prod_id text;
            v_matched_prod_stock integer;
            v_matched_prod_data jsonb;
          begin
            if v_prod_lookup_id is not null then
              select id, stock, data
              into v_matched_prod_id, v_matched_prod_stock, v_matched_prod_data
              from public.products
              where id = v_prod_lookup_id
              for update;
            end if;

            if v_matched_prod_id is null and v_project_slug is not null then
              select p.id, p.stock, p.data
              into v_matched_prod_id, v_matched_prod_stock, v_matched_prod_data
              from public.products p
              where p.slug = v_project_slug
                and lower(coalesce(to_jsonb(p)->>'product_type', p.data->>'product_type', p.data->>'productType', 'kit')) <> 'part'
              limit 1
              for update;
            end if;

            if v_matched_prod_id is not null then
              v_synced_product_id := v_matched_prod_id;
              if v_matched_prod_stock is not null then
                update public.products
                set stock = greatest(0, v_matched_prod_stock - v_qty),
                    data = coalesce(v_matched_prod_data, '{}'::jsonb) || jsonb_build_object('stock', greatest(0, v_matched_prod_stock - v_qty), 'updatedAt', v_now)
                where id = v_matched_prod_id;
              end if;
            end if;
          end;
        elsif v_product_id is not null then
          select stock, data, slug
          into v_stock, v_prod_data, v_resolved_slug
          from public.products
          where id = v_product_id
          for update;

          if found then
            v_synced_product_id := v_product_id;
            v_project_slug := coalesce(
              v_project_slug,
              nullif(trim(coalesce(v_prod_data->>'linkedProjectSlug', v_prod_data->>'projectSlug', v_prod_data->>'project_slug', v_resolved_slug, '')), '')
            );
            v_project_id := coalesce(v_project_id, nullif(trim(coalesce(v_prod_data->>'projectId', v_prod_data->>'linkedProjectId', '')), ''));
            if v_stock is not null then
              update public.products
              set stock = greatest(0, v_stock - v_qty),
                  data = coalesce(v_prod_data, '{}'::jsonb) || jsonb_build_object('stock', greatest(0, v_stock - v_qty), 'updatedAt', v_now)
              where id = v_product_id;
            end if;
          end if;
        end if;
      end if;
    elsif v_product_id is not null then
      select p.stock, p.data, p.slug,
             lower(coalesce(to_jsonb(p)->>'product_type', p.data->>'product_type', p.data->>'productType', v_product_type))
      into v_stock, v_prod_data, v_resolved_slug, v_product_type
      from public.products p
      where p.id = v_product_id
      for update;

      if found then
        if v_stock is not null then
          update public.products
          set stock = greatest(0, v_stock - v_qty),
              data = coalesce(v_prod_data, '{}'::jsonb) || jsonb_build_object('stock', greatest(0, v_stock - v_qty), 'updatedAt', v_now)
          where id = v_product_id;
        end if;

        if v_item_type <> 'part' and v_product_type <> 'part' then
          v_synced_product_id := coalesce(v_synced_product_id, v_product_id);
          v_project_slug := coalesce(
            v_project_slug,
            nullif(trim(coalesce(
              v_prod_data->>'linkedProjectSlug',
              v_prod_data->>'projectSlug',
              v_prod_data->>'project_slug',
              case when v_product_type = 'kit' then v_resolved_slug else null end,
              ''
            )), '')
          );
          v_project_id := coalesce(v_project_id, nullif(trim(coalesce(v_prod_data->>'projectId', v_prod_data->>'linkedProjectId', '')), ''));
        end if;
      else
        select id, slug, stock, data
        into v_resolved_proj_id, v_resolved_slug, v_stock, v_proj_data
        from public.projects
        where id = v_product_id
        for update;

        if found then
          v_item_type := 'project';
          v_product_type := 'kit';
          v_project_id := v_resolved_proj_id;
          v_project_slug := coalesce(v_project_slug, nullif(trim(coalesce(v_resolved_slug, v_proj_data->>'slug', '')), ''));
          if v_stock is not null then
            update public.projects
            set stock = greatest(0, v_stock - v_qty),
                data = coalesce(v_proj_data, '{}'::jsonb) || jsonb_build_object('stock', greatest(0, v_stock - v_qty), 'updatedAt', v_now)
            where id = v_project_id;
          end if;
        end if;
      end if;
    end if;

    -- Resolve missing slug/project_id from public.projects or public.products before granting entitlement
    if (v_item_type = 'project' or v_product_type = 'kit') and v_project_slug is null then
      if coalesce(v_project_id, v_product_id) is not null then
        select nullif(trim(coalesce(slug, data->>'slug', '')), '')
        into v_project_slug
        from public.projects
        where id = coalesce(v_project_id, v_product_id)
        limit 1;
      end if;
      if v_project_slug is null and v_product_id is not null then
        select nullif(trim(coalesce(data->>'linkedProjectSlug', data->>'projectSlug', data->>'project_slug', slug, '')), '')
        into v_project_slug
        from public.products
        where id = v_product_id
        limit 1;
      end if;
    end if;

    if (v_item_type = 'project' or v_product_type = 'kit') and v_project_id is null and v_project_slug is not null then
      select id into v_project_id
      from public.projects
      where slug = v_project_slug
      limit 1;
    end if;

    -- STRICT KIT-ONLY GUARD: Never unlock Digital Lab for genuine spare parts; NEVER skip item_type = 'project'
    if v_order.user_id is not null
       and (
         v_item_type = 'project'
         or (
           v_item_type <> 'part'
           and v_product_type <> 'part'
           and (v_project_slug is not null or v_product_type = 'kit' or v_project_id is not null)
         )
       ) then
      select data into v_ent_data from public.user_entitlements where id = v_order.user_id for update;
      v_ent_projects := coalesce(v_ent_data->'projects', '{}'::jsonb);
      v_ent_ids := coalesce(v_ent_data->'projectIds', '[]'::jsonb);

      if coalesce(v_project_id, case when v_item_type = 'project' then v_product_id else null end) is not null then
        declare v_pid text := coalesce(v_project_id, v_product_id);
        begin
          v_ent_projects := v_ent_projects || jsonb_build_object(
            v_pid,
            jsonb_build_object(
              'granted', true,
              'orderId', v_order.id,
              'product_type', 'kit',
              'projectId', v_pid,
              'projectSlug', v_project_slug,
              'source', coalesce(p_provider, 'payment') || '_paid_order',
              'grantedAt', v_now
            )
          );
          if not (v_ent_ids ? v_pid) then
            v_ent_ids := v_ent_ids || to_jsonb(v_pid);
          end if;
        end;
      end if;

      if v_project_slug is not null then
        v_ent_projects := v_ent_projects || jsonb_build_object(
          v_project_slug,
          jsonb_build_object(
            'granted', true,
            'orderId', v_order.id,
            'product_type', 'kit',
            'projectId', v_project_id,
            'projectSlug', v_project_slug,
            'source', coalesce(p_provider, 'payment') || '_paid_order',
            'grantedAt', v_now
          )
        );
        if not (v_ent_ids ? v_project_slug) then
          v_ent_ids := v_ent_ids || to_jsonb(v_project_slug);
        end if;
      end if;

      if v_synced_product_id is not null and not (v_ent_ids ? v_synced_product_id) then
        v_ent_ids := v_ent_ids || to_jsonb(v_synced_product_id);
      end if;

      insert into public.user_entitlements (id, user_id, status, data)
      values (
        v_order.user_id,
        v_order.user_id,
        'active',
        jsonb_build_object('userId', v_order.user_id, 'projects', v_ent_projects, 'projectIds', v_ent_ids, 'updatedAt', v_now)
      )
      on conflict (id) do update
      set status = 'active',
          data = excluded.data;
    end if;
  end loop;

  v_coupon_code := upper(trim(coalesce(v_order.data->>'couponCode', '')));
  if v_coupon_code <> '' then
    update public.coupons
    set used_count = used_count + 1,
        data = coalesce(data, '{}'::jsonb) || jsonb_build_object('usedCount', used_count + 1, 'updatedAt', v_now)
    where code = v_coupon_code;
  end if;

  return jsonb_build_object('found', true, 'already_processed', false, 'order_id', v_order.id);
end;
$$;

-- B6. FIXED MINUS-PAISE create_locked_upi_session RPC (Instant UPI Discount + 60-min cooldown)
create or replace function public.create_locked_upi_session(
  p_order_id text,
  p_user_id text,
  p_upi_vpa text,
  p_merchant_name text default 'CraftoLearn',
  p_ttl_minutes integer default 10
)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_order public.orders;
  v_existing public.upi_sessions;
  v_base_paise integer;
  v_offset integer;
  v_locked_paise integer;
  v_formatted text;
  v_merchant text := coalesce(nullif(trim(p_merchant_name), ''), 'CraftoLearn');
  v_vpa text := trim(coalesce(p_upi_vpa, ''));
  v_intent text;
  v_ttl integer := greatest(1, least(30, coalesce(p_ttl_minutes, 10)));
  v_expires timestamptz;
  v_created public.upi_sessions;
  v_safe_note text;
begin
  if v_vpa = '' then
    raise exception 'MERCHANT_UPI_VPA is not configured on the server.';
  end if;

  perform pg_advisory_xact_lock(hashtext('craftolearn_upi_paise_lock'));

  -- Release expired locks
  update public.upi_sessions
  set status = 'expired'
  where status = 'pending' and expires_at <= now();

  select * into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'Order not found.';
  end if;

  if v_order.user_id is distinct from p_user_id then
    raise exception 'Forbidden: order does not belong to this user.';
  end if;

  if v_order.payment_status in ('paid', 'verified') then
    raise exception 'This order has already been paid.';
  end if;

  v_base_paise := round(coalesce(v_order.total_amount, (v_order.data->>'totalAmount')::numeric, 0) * 100)::integer;
  if v_base_paise <= 100 then
    raise exception 'Invalid order payable amount.';
  end if;

  -- Reuse active session if >45s remain
  select * into v_existing
  from public.upi_sessions
  where order_id = p_order_id
    and user_id = p_user_id
    and status = 'pending'
    and expires_at > now() + interval '45 seconds'
  order by created_at desc
  limit 1;

  if found then
    v_formatted := (v_existing.locked_amount_paise / 100)::text || '.' || lpad((v_existing.locked_amount_paise % 100)::text, 2, '0');
    return jsonb_build_object(
      'session_id', v_existing.id,
      'order_id', v_existing.order_id,
      'base_amount_paise', v_existing.base_amount_paise,
      'paise_offset', v_existing.paise_offset,
      'discount_paise', greatest(0, v_existing.base_amount_paise - v_existing.locked_amount_paise),
      'locked_amount_paise', v_existing.locked_amount_paise,
      'formatted_amount', v_formatted,
      'upi_vpa', v_existing.upi_vpa,
      'merchant_name', v_existing.merchant_name,
      'upi_intent', v_existing.upi_intent,
      'status', v_existing.status,
      'expires_at', v_existing.expires_at,
      'reused', true
    );
  end if;

  -- Allocate lowest available MINUS-paise offset (1..99), avoiding active locks and 60-min cooldown
  select s.offset_val into v_offset
  from generate_series(1, 99) as s(offset_val)
  where (v_base_paise - s.offset_val) > 0
    and not exists (
      select 1
      from public.upi_sessions u
      where u.locked_amount_paise = v_base_paise - s.offset_val
        and (
          u.status = 'pending'
          or (u.status in ('expired', 'paid', 'manual_review') and u.updated_at > now() - interval '60 minutes')
        )
    )
  order by s.offset_val asc
  limit 1;

  if v_offset is null then
    raise exception 'All unique UPI discount slots for this amount are temporarily busy. Please try again in a minute.';
  end if;

  v_locked_paise := v_base_paise - v_offset;
  v_formatted := (v_locked_paise / 100)::text || '.' || lpad((v_locked_paise % 100)::text, 2, '0');
  v_safe_note := regexp_replace('Order ' || p_order_id, '[^a-zA-Z0-9 _-]', '', 'g');
  v_intent := 'upi://pay?pa=' || v_vpa
    || '&pn=' || replace(v_merchant, ' ', '%20')
    || '&am=' || v_formatted
    || '&cu=INR'
    || '&tn=' || replace(v_safe_note, ' ', '%20');

  v_expires := now() + make_interval(mins => v_ttl);

  insert into public.upi_sessions (
    order_id, user_id, base_amount_paise, paise_offset, locked_amount_paise,
    upi_vpa, merchant_name, upi_intent, status, expires_at
  )
  values (
    p_order_id, p_user_id, v_base_paise, v_offset, v_locked_paise,
    v_vpa, v_merchant, v_intent, 'pending', v_expires
  )
  returning * into v_created;

  return jsonb_build_object(
    'session_id', v_created.id,
    'order_id', v_created.order_id,
    'base_amount_paise', v_created.base_amount_paise,
    'paise_offset', v_created.paise_offset,
    'discount_paise', greatest(0, v_created.base_amount_paise - v_created.locked_amount_paise),
    'locked_amount_paise', v_created.locked_amount_paise,
    'formatted_amount', v_formatted,
    'upi_vpa', v_created.upi_vpa,
    'merchant_name', v_created.merchant_name,
    'upi_intent', v_created.upi_intent,
    'status', v_created.status,
    'expires_at', v_created.expires_at,
    'reused', false
  );
end;
$$;

-- B7. Storage Buckets & RLS Policies (catalog-media PUBLIC 5MB, student-uploads PRIVATE 10MB)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'catalog-media',
  'catalog-media',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'student-uploads',
  'student-uploads',
  false,
  10485760,
  null
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit;

drop policy if exists "catalog_media_public_read" on storage.objects;
create policy "catalog_media_public_read" on storage.objects
  for select using (bucket_id = 'catalog-media');

drop policy if exists "student_uploads_select_own" on storage.objects;
create policy "student_uploads_select_own" on storage.objects
  for select using (
    bucket_id = 'student-uploads'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "student_uploads_insert_own" on storage.objects;
create policy "student_uploads_insert_own" on storage.objects
  for insert with check (
    bucket_id = 'student-uploads'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "student_uploads_delete_own" on storage.objects;
create policy "student_uploads_delete_own" on storage.objects
  for delete using (
    bucket_id = 'student-uploads'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- B8. Explicit Least-Privilege Grants
grant select, insert, update, delete on table
  public.user_addresses,
  public.user_notifications,
  public.payment_sessions,
  public.webhook_events,
  public.upi_sessions,
  public.unmatched_upi_credits
to service_role;

grant select, insert, update, delete on table public.user_addresses to authenticated;
grant select, update, delete on table public.user_notifications to authenticated;
grant select on table public.payment_sessions, public.upi_sessions to authenticated;

revoke all on function public.finalize_paid_order(text, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.finalize_paid_order(text, uuid, text, text, text) to service_role;

revoke all on function public.create_locked_upi_session(text, text, text, text, integer) from public, anon, authenticated;
grant execute on function public.create_locked_upi_session(text, text, text, text, integer) to service_role;

-- Reload PostgREST schema cache
notify pgrst, 'reload schema';
