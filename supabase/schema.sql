-- ============================================================
-- CraftoLearn V2 — Supabase (PostgreSQL) Primary Database Schema
-- Run this once in your Supabase Dashboard -> SQL Editor.
-- All tables use Row Level Security (RLS): server-side API routes
-- connect with SUPABASE_SECRET_KEY (sb_secret_..., never exposed to browser)
-- after verifying Supabase Auth JWTs & resource ownership.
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

-- 1. Users (keyed by Supabase Auth UID)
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

-- 6. Coupons (server-validated at checkout)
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
  is_approved boolean not null default false,
  is_featured boolean not null default false,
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

-- 18. Digital Lab Sessions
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
-- Express API uses SUPABASE_SECRET_KEY (sb_secret_...) after verifying Supabase Auth JWTs & ownership.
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

-- Triggers for automatic updated_at
do $$
declare
  t text;
begin
  foreach t in array array[
    'users','products','projects','categories','orders','coupons',
    'certificates','user_entitlements','user_progress','submissions',
    'wishlists','feedback','faqs','announcements','hero_banners',
    'site_content','digital_lab_sessions','lab_evidence'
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
  public.site_content
to anon, authenticated;

-- ============================================================
-- 26. Profiles (Supabase Auth Email & Password user profiles)
-- Mirrors auth.users with role ('student' | 'educator' | 'admin')
-- ============================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text not null default '',
  phone text not null default '',
  avatar_url text,
  role text not null default 'student' check (role in ('student', 'customer', 'educator', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_profiles_email on public.profiles (lower(email));

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "profiles_insert_own_student" on public.profiles;
create policy "profiles_insert_own_student" on public.profiles
  for insert with check (auth.uid() = id and role = 'student');

drop policy if exists "profiles_update_own_no_role_change" on public.profiles;
create policy "profiles_update_own_no_role_change" on public.profiles
  for update using (auth.uid() = id)
  with check (
    auth.uid() = id
    and role = (select p.role from public.profiles p where p.id = auth.uid())
  );

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, phone, role)
  values (
    new.id,
    lower(new.email),
    coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), split_part(new.email, '@', 1)),
    coalesce(trim(new.raw_user_meta_data->>'phone'), ''),
    'student'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

grant select, insert, update, delete on table public.profiles to service_role;
grant select, insert, update on table public.profiles to authenticated;

-- ============================================================
-- 27. Pluggable Payment Gateway Layer
-- Adds standardized orders.items column, payment_sessions,
-- webhook_events (idempotency log), and atomic RPCs:
--   - finalize_paid_order(...)
--   - mark_payment_failed(...)
-- ============================================================
alter table public.orders
  add column if not exists items jsonb not null default '[]'::jsonb;

create table if not exists public.payment_sessions (
  id uuid primary key default gen_random_uuid(),
  order_id text not null references public.orders(id) on delete cascade,
  user_id text not null,
  provider text not null check (provider in ('mock', 'custom_gateway', 'razorpay', 'hyperswitch')),
  amount_inr numeric not null check (amount_inr >= 0),
  status text not null default 'created' check (status in ('created', 'pending', 'succeeded', 'failed', 'expired')),
  gateway_order_id text,
  gateway_payment_id text,
  checkout_url text,
  upi_intent text,
  return_url text,
  webhook_url text,
  utr_number text,
  failure_reason text,
  client_payload jsonb not null default '{}'::jsonb,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_payment_sessions_order on public.payment_sessions (order_id);
create index if not exists idx_payment_sessions_user on public.payment_sessions (user_id);
create index if not exists idx_payment_sessions_status_expires on public.payment_sessions (status, expires_at);
create index if not exists idx_payment_sessions_gateway_order on public.payment_sessions (gateway_order_id);

drop trigger if exists trg_payment_sessions_updated_at on public.payment_sessions;
create trigger trg_payment_sessions_updated_at
  before update on public.payment_sessions
  for each row execute function public.set_updated_at();

alter table public.payment_sessions enable row level security;

drop policy if exists "payment_sessions_select_own" on public.payment_sessions;
create policy "payment_sessions_select_own" on public.payment_sessions
  for select using (auth.uid()::text = user_id);

create table if not exists public.webhook_events (
  event_id text primary key,
  provider text not null,
  event_type text not null,
  order_id text,
  session_id uuid,
  payload jsonb not null default '{}'::jsonb,
  processed_at timestamptz not null default now()
);

create index if not exists idx_webhook_events_order on public.webhook_events (order_id);
alter table public.webhook_events enable row level security;

-- Atomic payment finalization RPC (service_role only)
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
  v_now text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  v_order_data jsonb;
  v_coupon_code text;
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
    'paymentProvider', coalesce(p_provider, 'mock'),
    'paymentMethod', coalesce(p_provider, 'mock'),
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
          -- Fallback if v_product_id points to public.products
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
        -- Fallback if a client stored a public.projects.id inside product_id with item_type = 'product'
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

    -- Unlock digital lab entitlement strictly for kits / projects (NEVER skip item_type = 'project')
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

-- Atomic payment failure RPC (service_role only)
create or replace function public.mark_payment_failed(
  p_order_id text,
  p_session_id uuid default null,
  p_provider text default 'mock',
  p_reason text default null
)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_order public.orders;
  v_now text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  v_reason text := coalesce(nullif(trim(p_reason), ''), 'Payment failed at gateway.');
begin
  select * into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    return jsonb_build_object('found', false, 'ignored', false, 'order_id', p_order_id);
  end if;

  if v_order.payment_status = 'paid' then
    return jsonb_build_object('found', true, 'ignored', true, 'order_id', v_order.id);
  end if;

  if p_session_id is not null then
    update public.payment_sessions
    set status = 'failed',
        failure_reason = v_reason
    where id = p_session_id and order_id = v_order.id and status <> 'succeeded';
  end if;

  update public.orders
  set payment_status = 'failed',
      data = coalesce(data, '{}'::jsonb) || jsonb_build_object(
        'paymentStatus', 'failed',
        'paymentProvider', coalesce(p_provider, 'mock'),
        'paymentFailureReason', v_reason,
        'updatedAt', v_now
      )
  where id = v_order.id;

  return jsonb_build_object('found', true, 'ignored', false, 'order_id', v_order.id);
end;
$$;

grant select, insert, update, delete on table public.payment_sessions, public.webhook_events to service_role;
grant select on table public.payment_sessions to authenticated;

revoke all on function public.finalize_paid_order(text, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.finalize_paid_order(text, uuid, text, text, text) to service_role;

revoke all on function public.mark_payment_failed(text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.mark_payment_failed(text, uuid, text, text) to service_role;

-- ============================================================
-- 28. Unique-Paise Lock UPI Gateway, Realtime & Hybrid UTR Fallback
-- Adds:
--   - public.upi_sessions (integer paise locks + Realtime enabled)
--   - public.unmatched_upi_credits (unmatched bridge credits for reconciliation)
--   - Atomic RPCs (service_role only):
--       create_locked_upi_session(...)
--       verify_upi_webhook_payment(...)
--       submit_manual_utr(...)
--       admin_resolve_manual_utr(...)
-- ============================================================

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

drop trigger if exists trg_upi_sessions_updated_at on public.upi_sessions;
create trigger trg_upi_sessions_updated_at
  before update on public.upi_sessions
  for each row execute function public.set_updated_at();

alter table public.upi_sessions enable row level security;

drop policy if exists "upi_sessions_select_own" on public.upi_sessions;
create policy "upi_sessions_select_own" on public.upi_sessions
  for select using (auth.uid()::text = user_id);

-- Enable Supabase Realtime postgres_changes on public.upi_sessions (idempotent)
do $$
begin
  alter publication supabase_realtime add table public.upi_sessions;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;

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

alter table public.unmatched_upi_credits enable row level security;

-- 1. Create or reuse a unique-paise locked UPI session (service_role only)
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

  -- Serialize concurrent paise-offset allocation
  perform pg_advisory_xact_lock(hashtext('craftolearn_upi_paise_lock'));

  -- Release expired locks first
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
  if v_base_paise <= 0 then
    raise exception 'Invalid order payable amount.';
  end if;

  -- Reuse active session for the same order if at least 45 seconds remain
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

  -- Allocate lowest available unique paise offset (1..99)
  select s.offset_val into v_offset
  from generate_series(1, 99) as s(offset_val)
  where not exists (
    select 1
    from public.upi_sessions u
    where u.status = 'pending'
      and u.locked_amount_paise = v_base_paise + s.offset_val
  )
  order by s.offset_val asc
  limit 1;

  if v_offset is null then
    raise exception 'All unique UPI slots for this amount are temporarily busy. Please try again in a minute.';
  end if;

  v_locked_paise := v_base_paise + v_offset;
  v_formatted := (v_locked_paise / 100)::text || '.' || lpad((v_locked_paise % 100)::text, 2, '0');
  v_safe_note := regexp_replace('Order ' || p_order_id, '[^a-zA-Z0-9 _-]', '', 'g');
  v_intent := 'upi://pay?pa=' || v_vpa
    || '&pn=' || replace(v_merchant, ' ', '%20')
    || '&am=' || v_formatted
    || '&cu=INR'
    || '&tn=' || replace(v_safe_note, ' ', '%20');

  v_expires := now() + make_interval(mins => v_ttl);

  insert into public.upi_sessions (
    order_id,
    user_id,
    base_amount_paise,
    paise_offset,
    locked_amount_paise,
    upi_vpa,
    merchant_name,
    upi_intent,
    status,
    expires_at
  )
  values (
    p_order_id,
    p_user_id,
    v_base_paise,
    v_offset,
    v_locked_paise,
    v_vpa,
    v_merchant,
    v_intent,
    'pending',
    v_expires
  )
  returning * into v_created;

  return jsonb_build_object(
    'session_id', v_created.id,
    'order_id', v_created.order_id,
    'base_amount_paise', v_created.base_amount_paise,
    'paise_offset', v_created.paise_offset,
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

-- 2. Verify incoming Android Notification Bridge webhook payment by exact integer paise (service_role only)
create or replace function public.verify_upi_webhook_payment(
  p_amount_paise integer,
  p_utr_number text default null,
  p_sender_name text default null,
  p_sender_vpa text default null,
  p_source_app text default null,
  p_raw_payload jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_clean_utr text := nullif(trim(coalesce(p_utr_number, '')), '');
  v_existing_paid public.upi_sessions;
  v_session public.upi_sessions;
  v_finalize jsonb;
begin
  if p_amount_paise is null or p_amount_paise <= 0 then
    raise exception 'amount_paise must be a positive integer.';
  end if;

  perform pg_advisory_xact_lock(hashtext('craftolearn_upi_paise_lock'));

  update public.upi_sessions
  set status = 'expired'
  where status = 'pending' and expires_at <= now();

  -- Idempotency check if UTR already finalized
  if v_clean_utr is not null then
    select * into v_existing_paid
    from public.upi_sessions
    where utr_number = v_clean_utr and status = 'paid'
    limit 1;

    if found then
      return jsonb_build_object(
        'matched', true,
        'already_processed', true,
        'session_id', v_existing_paid.id,
        'order_id', v_existing_paid.order_id,
        'locked_amount_paise', v_existing_paid.locked_amount_paise,
        'utr_number', v_existing_paid.utr_number
      );
    end if;
  end if;

  -- Exact integer-paise match against active pending session
  select * into v_session
  from public.upi_sessions
  where status = 'pending'
    and locked_amount_paise = p_amount_paise
    and expires_at > now()
  limit 1
  for update;

  -- Secondary match: manual_review session with exact amount AND exact UTR
  if not found and v_clean_utr is not null then
    select * into v_session
    from public.upi_sessions
    where status = 'manual_review'
      and locked_amount_paise = p_amount_paise
      and utr_number = v_clean_utr
    limit 1
    for update;
  end if;

  if not found then
    insert into public.unmatched_upi_credits (
      amount_paise,
      utr_number,
      sender_name,
      sender_vpa,
      source_app,
      raw_payload
    )
    values (
      p_amount_paise,
      v_clean_utr,
      nullif(trim(coalesce(p_sender_name, '')), ''),
      nullif(trim(coalesce(p_sender_vpa, '')), ''),
      nullif(trim(coalesce(p_source_app, '')), ''),
      coalesce(p_raw_payload, '{}'::jsonb)
    )
    on conflict (utr_number) where utr_number is not null do nothing;

    return jsonb_build_object(
      'matched', false,
      'unmatched_logged', true,
      'amount_paise', p_amount_paise,
      'utr_number', v_clean_utr
    );
  end if;

  update public.upi_sessions
  set status = 'paid',
      utr_number = coalesce(v_clean_utr, utr_number),
      matched_via = 'bridge_webhook',
      raw_bridge_payload = coalesce(p_raw_payload, '{}'::jsonb),
      paid_at = now()
  where id = v_session.id;

  if v_clean_utr is not null then
    update public.unmatched_upi_credits
    set reconciled = true,
        reconciled_session_id = v_session.id
    where utr_number = v_clean_utr and reconciled = false;
  end if;

  v_finalize := public.finalize_paid_order(
    p_order_id => v_session.order_id,
    p_session_id => null,
    p_provider => 'upi_bridge',
    p_gateway_payment_id => coalesce(v_clean_utr, v_session.id::text),
    p_utr_number => v_clean_utr
  );

  return jsonb_build_object(
    'matched', true,
    'already_processed', false,
    'session_id', v_session.id,
    'order_id', v_session.order_id,
    'locked_amount_paise', v_session.locked_amount_paise,
    'utr_number', v_clean_utr,
    'finalize_result', v_finalize
  );
end;
$$;

-- 3. Hybrid 12-digit UTR fallback (auto-matches unmatched bridge credit or routes to manual_review)
create or replace function public.submit_manual_utr(
  p_session_id uuid,
  p_user_id text,
  p_utr_number text
)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_clean_utr text := trim(coalesce(p_utr_number, ''));
  v_session public.upi_sessions;
  v_credit public.unmatched_upi_credits;
  v_finalize jsonb;
  v_now text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
  if v_clean_utr !~ '^\d{12}$' then
    raise exception 'UTR must be a valid 12-digit numeric reference number.';
  end if;

  perform pg_advisory_xact_lock(hashtext('craftolearn_upi_paise_lock'));

  select * into v_session
  from public.upi_sessions
  where id = p_session_id
  for update;

  if not found then
    raise exception 'UPI payment session not found.';
  end if;

  if v_session.user_id is distinct from p_user_id then
    raise exception 'Forbidden: session does not belong to this user.';
  end if;

  if v_session.status = 'paid' then
    return jsonb_build_object(
      'ok', true,
      'status', 'paid',
      'auto_matched', false,
      'already_paid', true,
      'session_id', v_session.id,
      'order_id', v_session.order_id,
      'utr_number', v_session.utr_number
    );
  end if;

  -- Reject duplicate UTR already claimed by another order
  if exists (
    select 1
    from public.upi_sessions
    where utr_number = v_clean_utr
      and status in ('paid', 'manual_review')
      and id <> v_session.id
  ) then
    raise exception 'This 12-digit UTR has already been submitted for another order.';
  end if;

  -- Auto-match if an unmatched bridge webhook already arrived with exact UTR + exact integer paise
  select * into v_credit
  from public.unmatched_upi_credits
  where reconciled = false
    and utr_number = v_clean_utr
    and amount_paise = v_session.locked_amount_paise
  limit 1
  for update;

  if found then
    update public.unmatched_upi_credits
    set reconciled = true,
        reconciled_session_id = v_session.id
    where id = v_credit.id;

    update public.upi_sessions
    set status = 'paid',
        utr_number = v_clean_utr,
        matched_via = 'utr_auto_match',
        raw_bridge_payload = v_credit.raw_payload,
        paid_at = now()
    where id = v_session.id;

    v_finalize := public.finalize_paid_order(
      p_order_id => v_session.order_id,
      p_session_id => null,
      p_provider => 'upi_bridge',
      p_gateway_payment_id => v_clean_utr,
      p_utr_number => v_clean_utr
    );

    return jsonb_build_object(
      'ok', true,
      'status', 'paid',
      'auto_matched', true,
      'session_id', v_session.id,
      'order_id', v_session.order_id,
      'utr_number', v_clean_utr,
      'finalize_result', v_finalize
    );
  end if;

  -- Otherwise queue for 1-click Admin verification
  update public.upi_sessions
  set status = 'manual_review',
      utr_number = v_clean_utr,
      admin_note = null
  where id = v_session.id;

  update public.orders
  set payment_status = 'verification_pending',
      data = coalesce(data, '{}'::jsonb) || jsonb_build_object(
        'paymentStatus', 'verification_pending',
        'paymentProvider', 'upi_bridge',
        'utrNumber', v_clean_utr,
        'updatedAt', v_now
      )
  where id = v_session.order_id
    and payment_status <> 'paid';

  return jsonb_build_object(
    'ok', true,
    'status', 'manual_review',
    'auto_matched', false,
    'session_id', v_session.id,
    'order_id', v_session.order_id,
    'utr_number', v_clean_utr
  );
end;
$$;

-- 4. Admin 1-click Approve / Reject manual UTR review (service_role only)
create or replace function public.admin_resolve_manual_utr(
  p_session_id uuid,
  p_action text,
  p_admin_note text default null
)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_action text := lower(trim(coalesce(p_action, '')));
  v_session public.upi_sessions;
  v_finalize jsonb;
  v_note text := nullif(trim(coalesce(p_admin_note, '')), '');
  v_now text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
  if v_action not in ('approve', 'reject') then
    raise exception 'Action must be either approve or reject.';
  end if;

  select * into v_session
  from public.upi_sessions
  where id = p_session_id
  for update;

  if not found then
    raise exception 'UPI payment session not found.';
  end if;

  if v_action = 'approve' then
    if v_session.status = 'paid' then
      return jsonb_build_object(
        'ok', true,
        'already_processed', true,
        'status', 'paid',
        'session_id', v_session.id,
        'order_id', v_session.order_id
      );
    end if;

    update public.upi_sessions
    set status = 'paid',
        matched_via = 'admin_approved',
        admin_note = v_note,
        paid_at = now()
    where id = v_session.id;

    if v_session.utr_number is not null then
      update public.unmatched_upi_credits
      set reconciled = true,
          reconciled_session_id = v_session.id
      where utr_number = v_session.utr_number and reconciled = false;
    end if;

    v_finalize := public.finalize_paid_order(
      p_order_id => v_session.order_id,
      p_session_id => null,
      p_provider => 'upi_bridge',
      p_gateway_payment_id => coalesce(v_session.utr_number, v_session.id::text),
      p_utr_number => v_session.utr_number
    );

    return jsonb_build_object(
      'ok', true,
      'status', 'paid',
      'session_id', v_session.id,
      'order_id', v_session.order_id,
      'utr_number', v_session.utr_number,
      'finalize_result', v_finalize
    );
  end if;

  if v_session.status = 'paid' then
    raise exception 'Cannot reject an already paid UPI session.';
  end if;

  update public.upi_sessions
  set status = 'rejected',
      admin_note = coalesce(v_note, 'UTR could not be verified against bank records.')
  where id = v_session.id;

  update public.orders
  set payment_status = 'rejected',
      data = coalesce(data, '{}'::jsonb) || jsonb_build_object(
        'paymentStatus', 'rejected',
        'paymentProvider', 'upi_bridge',
        'paymentFailureReason', coalesce(v_note, 'UTR could not be verified against bank records.'),
        'updatedAt', v_now
      )
  where id = v_session.order_id
    and payment_status <> 'paid';

  return jsonb_build_object(
    'ok', true,
    'status', 'rejected',
    'session_id', v_session.id,
    'order_id', v_session.order_id
  );
end;
$$;

grant select, insert, update, delete on table public.upi_sessions, public.unmatched_upi_credits to service_role;
grant select on table public.upi_sessions to authenticated;

revoke all on function public.create_locked_upi_session(text, text, text, text, integer) from public, anon, authenticated;
grant execute on function public.create_locked_upi_session(text, text, text, text, integer) to service_role;

revoke all on function public.verify_upi_webhook_payment(integer, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.verify_upi_webhook_payment(integer, text, text, text, text, jsonb) to service_role;

revoke all on function public.submit_manual_utr(uuid, text, text) from public, anon, authenticated;
grant execute on function public.submit_manual_utr(uuid, text, text) to service_role;

revoke all on function public.admin_resolve_manual_utr(uuid, text, text) from public, anon, authenticated;
grant execute on function public.admin_resolve_manual_utr(uuid, text, text) to service_role;

-- ============================================================
-- 29. FCM Device Push Tokens (Native Android App)
-- ============================================================
create table if not exists public.user_device_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  fcm_token text not null unique,
  platform text not null default 'android',
  app_version text,
  is_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_user_device_tokens_user on public.user_device_tokens (user_id);
create index if not exists idx_user_device_tokens_admin on public.user_device_tokens (is_admin) where is_admin = true;

drop trigger if exists trg_user_device_tokens_updated_at on public.user_device_tokens;
create trigger trg_user_device_tokens_updated_at
  before update on public.user_device_tokens
  for each row execute function public.set_updated_at();

alter table public.user_device_tokens enable row level security;

drop policy if exists "user_device_tokens_select_own" on public.user_device_tokens;
create policy "user_device_tokens_select_own" on public.user_device_tokens
  for select using (auth.uid()::text = user_id);

drop policy if exists "user_device_tokens_insert_own" on public.user_device_tokens;
create policy "user_device_tokens_insert_own" on public.user_device_tokens
  for insert with check (auth.uid()::text = user_id);

drop policy if exists "user_device_tokens_update_own" on public.user_device_tokens;
create policy "user_device_tokens_update_own" on public.user_device_tokens
  for update using (auth.uid()::text = user_id);

drop policy if exists "user_device_tokens_delete_own" on public.user_device_tokens;
create policy "user_device_tokens_delete_own" on public.user_device_tokens
  for delete using (auth.uid()::text = user_id);

grant select, insert, update, delete on table public.user_device_tokens to service_role;
grant select, insert, update, delete on table public.user_device_tokens to authenticated;

-- ============================================================
-- 30. Dedicated Gmail SMTP Logs & 6-Digit Email OTP Storage
-- ============================================================
create table if not exists public.email_otps (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  purpose text not null default 'signup',
  code_hash text not null,
  attempts integer not null default 0,
  max_attempts integer not null default 5,
  client_ip text,
  source text not null default 'web',
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_email_otps_lookup on public.email_otps (lower(email), purpose, created_at desc);
create index if not exists idx_email_otps_ip on public.email_otps (client_ip, created_at desc);

alter table public.email_otps enable row level security;
revoke all on table public.email_otps from anon, authenticated;
grant select, insert, update, delete on table public.email_otps to service_role;

create table if not exists public.email_logs (
  id uuid primary key default gen_random_uuid(),
  to_email text not null,
  from_email text not null,
  subject text not null,
  category text not null default 'general',
  source text not null default 'server',
  status text not null check (status in ('sent', 'failed')),
  message_id text,
  error_message text,
  triggered_by text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_email_logs_created_at on public.email_logs (created_at desc);
create index if not exists idx_email_logs_status_created_at on public.email_logs (status, created_at desc);

alter table public.email_logs enable row level security;
revoke all on table public.email_logs from anon, authenticated;
grant select, insert, update, delete on table public.email_logs to service_role;

-- ============================================================
-- 31. Unified User Sync Columns & Self-Hosted WhatsApp OTP Storage
-- ============================================================
alter table public.users add column if not exists phone text;
alter table public.users add column if not exists phone_verified boolean not null default false;
alter table public.users add column if not exists auth_provider text;
alter table public.users add column if not exists last_login_at timestamptz;
alter table public.users add column if not exists is_blocked boolean not null default false;

create index if not exists idx_users_phone on public.users (phone);
create unique index if not exists uq_users_verified_phone
  on public.users (phone)
  where phone is not null and phone_verified = true;
create index if not exists idx_users_auth_provider on public.users (auth_provider);
create index if not exists idx_users_is_blocked on public.users (is_blocked);

create table if not exists public.whatsapp_otps (
  id uuid primary key default gen_random_uuid(),
  phone text not null,
  purpose text not null default 'login',
  code_hash text not null,
  attempts integer not null default 0,
  max_attempts integer not null default 5,
  client_ip text,
  source text not null default 'web',
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_whatsapp_otps_lookup on public.whatsapp_otps (phone, purpose, created_at desc);
create index if not exists idx_whatsapp_otps_ip on public.whatsapp_otps (client_ip, created_at desc);

alter table public.whatsapp_otps enable row level security;
revoke all on table public.whatsapp_otps from anon, authenticated;
grant select, insert, update, delete on table public.whatsapp_otps to service_role;





