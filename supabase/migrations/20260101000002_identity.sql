-- =============================================================================
-- 0002: identity — profiles, roles, user_roles, KYC, RBAC helpers
-- auth.users is owned by Supabase Auth; public.profiles mirrors 1:1.
-- =============================================================================

create table public.roles (
  code        public.app_role primary key,
  name        text not null,
  description text,
  is_staff    boolean not null default false
);

insert into public.roles (code, name, description, is_staff) values
  ('buyer',             'Buyer',             'Can browse, buy and bid',                         false),
  ('seller',            'Seller',            'Can submit items (requires active subscription)', false),
  ('admin',             'Administrator',     'Full platform access',                            true),
  ('authenticator',     'Authenticator',     'Authenticity & brand verification',               true),
  ('quality_inspector', 'Quality Inspector', 'Condition, measurements, defects, pricing',       true),
  ('photographer',      'Photographer',      'Professional product photos',                     true),
  ('warehouse',         'Warehouse Staff',   'Intake, storage, packing',                        true),
  ('delivery',          'Delivery Team',     'Last-mile delivery',                              true),
  ('support',           'Customer Support',  'Tickets, disputes, customer care',                true),
  ('finance',           'Finance',           'Refunds, payouts, reconciliation',                true);

create table public.profiles (
  id                uuid primary key references auth.users (id) on delete cascade,
  email             extensions.citext unique,
  phone             text unique,
  phone_verified_at timestamptz,
  full_name         text,
  display_name      text,
  avatar_url        text,
  bio               text,
  city              text,
  preferred_locale  text not null default 'en' check (preferred_locale in ('en', 'ar')),
  status            public.account_status not null default 'active',
  kyc_status        public.kyc_status not null default 'none',
  seller_rating     numeric(3, 2) check (seller_rating between 0 and 5),
  seller_sales_count integer not null default 0,
  risk_score        smallint not null default 0 check (risk_score between 0 and 100),
  onboarded_at      timestamptz,
  last_seen_at      timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint phone_e164 check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$')
);
create trigger trg_profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();
create index idx_profiles_status on public.profiles (status);
create index idx_profiles_name_trgm on public.profiles using gin (full_name extensions.gin_trgm_ops);

create table public.user_roles (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  role       public.app_role not null references public.roles (code),
  granted_by uuid references public.profiles (id),
  granted_at timestamptz not null default now(),
  primary key (user_id, role)
);
create index idx_user_roles_role on public.user_roles (role);

-- National ID / passport verification for sellers & high-value buyers.
-- Documents live in the private `kyc` storage bucket; only paths are stored.
create table public.identity_verifications (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles (id) on delete cascade,
  document_type    text not null check (document_type in ('national_id', 'passport')),
  document_last4   text check (document_last4 ~ '^[0-9A-Z]{4}$'),
  front_path       text not null,
  back_path        text,
  selfie_path      text,
  status           public.kyc_status not null default 'pending',
  reviewed_by      uuid references public.profiles (id),
  reviewed_at      timestamptz,
  rejection_reason text,
  created_at       timestamptz not null default now()
);
create index idx_kyc_user on public.identity_verifications (user_id, created_at desc);
create index idx_kyc_pending on public.identity_verifications (created_at) where status = 'pending';

-- ---------------------------------------------------------------------------
-- RBAC helpers (SECURITY DEFINER so they can be used inside RLS policies
-- without recursive policy evaluation on user_roles).
-- ---------------------------------------------------------------------------
create or replace function public.has_role(p_role public.app_role, p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = p_user and role = p_role);
$$;

create or replace function public.has_any_role(p_roles public.app_role[], p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = p_user and role = any (p_roles));
$$;

create or replace function public.is_staff(p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_roles ur join public.roles r on r.code = ur.role
    where ur.user_id = p_user and r.is_staff
  );
$$;

create or replace function public.is_admin(p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role('admin', p_user);
$$;

-- ---------------------------------------------------------------------------
-- New auth user -> profile + buyer role + wallet (wallet table created later,
-- so the wallet insert lives in 0005 via a second trigger).
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_phone text := nullif(new.raw_user_meta_data ->> 'phone', '');
  v_phone_taken boolean;
begin
  -- A phone already linked to another account must not block sign-up (the
  -- auth insert would fail); store it as unverified-null and raise risk instead.
  v_phone_taken := v_phone is not null and exists (select 1 from public.profiles where phone = v_phone);
  if v_phone is not null and v_phone !~ '^\+[1-9][0-9]{7,14}$' then v_phone := null; end if;

  insert into public.profiles (id, email, full_name, phone, risk_score)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    case when v_phone_taken then null else v_phone end,
    case when v_phone_taken then 20 else 0 end
  )
  on conflict (id) do nothing;

  insert into public.user_roles (user_id, role) values (new.id, 'buyer')
  on conflict do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Public-safe seller card (no email/phone).
create view public.public_seller_profiles
with (security_invoker = false) as
  select p.id, p.display_name, coalesce(p.display_name, split_part(p.full_name, ' ', 1)) as name,
         p.avatar_url, p.city, p.seller_rating, p.seller_sales_count,
         (p.kyc_status = 'verified') as is_verified, p.created_at as member_since
  from public.profiles p
  where p.status = 'active' and exists (select 1 from public.user_roles r where r.user_id = p.id and r.role = 'seller');
