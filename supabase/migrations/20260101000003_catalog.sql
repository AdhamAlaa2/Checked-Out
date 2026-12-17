-- =============================================================================
-- 0003: catalog — brands, categories, item submissions, products, inspection
-- =============================================================================

create table public.brands (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  slug           text not null unique check (slug ~ '^[a-z0-9-]+$'),
  logo_url       text,
  tier           text not null default 'premium' check (tier in ('mainstream', 'premium', 'luxury')),
  requires_expert_auth boolean not null default false,  -- luxury: senior authenticator only
  is_active      boolean not null default true,
  created_at     timestamptz not null default now()
);
create unique index uq_brands_name_ci on public.brands (lower(name));
create index idx_brands_name_trgm on public.brands using gin (name extensions.gin_trgm_ops);

create table public.categories (
  id                   uuid primary key default gen_random_uuid(),
  parent_id            uuid references public.categories (id) on delete restrict,
  name                 text not null,
  name_ar              text,
  slug                 text not null unique check (slug ~ '^[a-z0-9-]+$'),
  gender               public.gender_target,
  -- measurement keys inspectors must fill, e.g. {chest,length,shoulder,sleeve}
  measurement_template text[] not null default '{}',
  sort_order           integer not null default 0,
  is_active            boolean not null default true,
  created_at           timestamptz not null default now(),
  constraint no_self_parent check (parent_id is null or parent_id <> id)
);
create index idx_categories_parent on public.categories (parent_id, sort_order);

-- ---------------------------------------------------------------------------
-- Item submissions: the seller's request. A product row is created once the
-- physical item is received so inspection artefacts can attach to it.
-- ---------------------------------------------------------------------------
create table public.item_submissions (
  id                    uuid primary key default gen_random_uuid(),
  code                  text not null unique default public.short_code('SUB'),
  seller_id             uuid not null references public.profiles (id) on delete restrict,
  category_id           uuid references public.categories (id),
  brand_id              uuid references public.brands (id),
  claimed_brand         text,
  title                 text not null check (char_length(title) between 3 and 140),
  seller_description    text check (char_length(seller_description) <= 4000),
  size_label            text,
  expected_price        bigint check (expected_price is null or expected_price > 0),
  purchase_proof_path   text,                    -- private bucket path (receipt)
  seller_photo_paths    text[] not null default '{}',
  handover_method       text not null default 'dropoff' check (handover_method in ('dropoff', 'pickup')),
  pickup_address_id     uuid,                    -- FK added in 0004 (shipping_addresses)
  pickup_scheduled_for  timestamptz,
  status                public.submission_status not null default 'submitted',
  received_at           timestamptz,
  received_by           uuid references public.profiles (id),
  storage_location      text,                    -- bin/shelf code
  rejection_reason      text,
  -- seller decision on the assessment
  decided_at            timestamptz,
  chosen_listing_type   public.listing_type,
  auction_duration_days smallint check (auction_duration_days in (7, 14, 21, 28)),
  auction_start_price   bigint check (auction_start_price is null or auction_start_price > 0),
  auction_reserve_price bigint check (auction_reserve_price is null or auction_reserve_price > 0),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint auction_choice_complete check (
    chosen_listing_type is distinct from 'auction'
    or (auction_duration_days is not null and auction_start_price is not null)
  ),
  constraint reserve_gte_start check (
    auction_reserve_price is null or auction_start_price is null or auction_reserve_price >= auction_start_price
  )
);
create trigger trg_submissions_updated before update on public.item_submissions
  for each row execute function public.set_updated_at();
create index idx_submissions_seller on public.item_submissions (seller_id, created_at desc);
create index idx_submissions_status on public.item_submissions (status, created_at);

-- ---------------------------------------------------------------------------
-- Products
-- ---------------------------------------------------------------------------
create table public.products (
  id                  uuid primary key default gen_random_uuid(),
  sku                 text not null unique default public.short_code('CO'),
  submission_id       uuid not null unique references public.item_submissions (id) on delete restrict,
  seller_id           uuid not null references public.profiles (id) on delete restrict,
  brand_id            uuid references public.brands (id),
  category_id         uuid references public.categories (id),
  title               text not null,
  slug                text not null unique,
  description         text,
  gender              public.gender_target,
  size_label          text,
  fit                 public.fit_type,
  material            text,
  color               text,
  -- denormalised inspection summary for fast listing queries
  authenticity        public.authenticity_result,
  quality_score       numeric(2, 1) check (quality_score between 0 and 5 and (quality_score * 2) = trunc(quality_score * 2)),
  condition_grade     text check (condition_grade in ('new_with_tags', 'like_new', 'excellent', 'very_good', 'good', 'fair')),
  defect_count        smallint not null default 0,
  recommended_price   bigint check (recommended_price > 0),
  price               bigint check (price > 0),     -- fixed price, or current/start price mirror for auctions
  currency            char(3) not null default 'EGP',
  listing_type        public.listing_type not null default 'fixed',
  status              public.product_status not null default 'draft',
  primary_image_url   text,
  reserved_by         uuid references public.profiles (id),
  reserved_until      timestamptz,
  listed_at           timestamptz,
  sold_at             timestamptz,
  view_count          integer not null default 0,
  wishlist_count      integer not null default 0,
  search_vector       tsvector,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint listed_requires_price check (status not in ('listed', 'in_auction') or price is not null),
  constraint listed_requires_authentic check (status not in ('listed', 'in_auction', 'sold') or authenticity = 'authentic')
);
create trigger trg_products_updated before update on public.products
  for each row execute function public.set_updated_at();

create or replace function public.products_search_vector()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_brand text; v_cat text;
begin
  select name into v_brand from public.brands where id = new.brand_id;
  select name into v_cat from public.categories where id = new.category_id;
  new.search_vector :=
      setweight(to_tsvector('simple', coalesce(new.title, '')), 'A')
   || setweight(to_tsvector('simple', coalesce(v_brand, '')), 'A')
   || setweight(to_tsvector('simple', coalesce(v_cat, '')), 'B')
   || setweight(to_tsvector('simple', coalesce(new.material, '') || ' ' || coalesce(new.color, '') || ' ' || coalesce(new.size_label, '')), 'C')
   || setweight(to_tsvector('simple', coalesce(new.description, '')), 'D');
  return new;
end $$;
create trigger trg_products_search before insert or update of title, description, brand_id, category_id, material, color, size_label
  on public.products for each row execute function public.products_search_vector();

-- Storefront queries: status + recency, filters, full-text, trigram title search
create index idx_products_storefront on public.products (status, listed_at desc) where status in ('listed', 'in_auction');
create index idx_products_brand on public.products (brand_id, status);
create index idx_products_category on public.products (category_id, status);
create index idx_products_price on public.products (price) where status in ('listed', 'in_auction');
create index idx_products_seller on public.products (seller_id, status);
create index idx_products_search on public.products using gin (search_vector);
create index idx_products_title_trgm on public.products using gin (title extensions.gin_trgm_ops);
create index idx_products_reserved on public.products (reserved_until) where status = 'reserved';

create table public.product_measurements (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references public.products (id) on delete cascade,
  name        text not null check (name ~ '^[a-z_]+$'),   -- chest, length, shoulder, sleeve, waist, inseam...
  value_mm    integer not null check (value_mm > 0 and value_mm < 5000),
  measured_by uuid references public.profiles (id),
  created_at  timestamptz not null default now(),
  unique (product_id, name)
);

create table public.product_images (
  id           uuid primary key default gen_random_uuid(),
  product_id   uuid not null references public.products (id) on delete cascade,
  storage_path text not null,
  url          text not null,
  kind         text not null default 'gallery' check (kind in ('gallery', 'detail', 'defect', 'label', 'authentication')),
  is_public    boolean not null default true,       -- authentication close-ups can stay internal
  width        integer,
  height       integer,
  sort_order   integer not null default 0,
  alt_text     text,
  uploaded_by  uuid references public.profiles (id),
  created_at   timestamptz not null default now()
);
create index idx_product_images_product on public.product_images (product_id, sort_order);

create table public.authentication_reports (
  id              uuid primary key default gen_random_uuid(),
  product_id      uuid not null references public.products (id) on delete cascade,
  authenticator_id uuid not null references public.profiles (id),
  result          public.authenticity_result not null,
  brand_verified  boolean not null,
  confidence      smallint not null check (confidence between 0 and 100),
  methods         text[] not null default '{}',   -- stitching, tags, serial, hardware, uv, smell, third_party
  serial_number   text,
  notes           text,
  second_opinion_by uuid references public.profiles (id),
  is_current      boolean not null default true,
  created_at      timestamptz not null default now()
);
create unique index uq_auth_report_current on public.authentication_reports (product_id) where is_current;

create table public.quality_reports (
  id                uuid primary key default gen_random_uuid(),
  product_id        uuid not null references public.products (id) on delete cascade,
  inspector_id      uuid not null references public.profiles (id),
  quality_score     numeric(2, 1) not null check (quality_score between 0 and 5 and (quality_score * 2) = trunc(quality_score * 2)),
  condition_grade   text not null check (condition_grade in ('new_with_tags', 'like_new', 'excellent', 'very_good', 'good', 'fair')),
  condition_summary text not null,
  material          text,
  fit               public.fit_type,
  color             text,
  size_label        text,
  recommended_price bigint not null check (recommended_price > 0),
  price_rationale   text,
  is_current        boolean not null default true,
  created_at        timestamptz not null default now()
);
create unique index uq_quality_report_current on public.quality_reports (product_id) where is_current;

create table public.product_defects (
  id                uuid primary key default gen_random_uuid(),
  product_id        uuid not null references public.products (id) on delete cascade,
  quality_report_id uuid references public.quality_reports (id) on delete set null,
  location          text not null,          -- "left sleeve cuff"
  description       text not null,
  severity          public.defect_severity not null,
  image_id          uuid references public.product_images (id) on delete set null,
  created_at        timestamptz not null default now()
);
create index idx_defects_product on public.product_defects (product_id);

-- Public product history / chain of custody.
create table public.product_events (
  id          bigint generated always as identity primary key,
  product_id  uuid not null references public.products (id) on delete cascade,
  event_type  text not null,                 -- received, authenticated, graded, photographed, listed, price_changed, sold, delivered
  is_public   boolean not null default true,
  actor_id    uuid references public.profiles (id),
  data        jsonb not null default '{}',
  created_at  timestamptz not null default now()
);
create index idx_product_events_product on public.product_events (product_id, created_at);

create table public.wishlists (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);
create index idx_wishlists_product on public.wishlists (product_id);

create or replace function public.wishlist_counter()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update public.products set wishlist_count = wishlist_count + 1 where id = new.product_id;
  else
    update public.products set wishlist_count = greatest(wishlist_count - 1, 0) where id = old.product_id;
  end if;
  return null;
end $$;
create trigger trg_wishlist_count after insert or delete on public.wishlists
  for each row execute function public.wishlist_counter();

-- Keep defect_count in sync.
create or replace function public.defect_counter()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_pid uuid := coalesce(new.product_id, old.product_id);
begin
  update public.products set defect_count = (select count(*) from public.product_defects where product_id = v_pid)
  where id = v_pid;
  return null;
end $$;
create trigger trg_defect_count after insert or delete on public.product_defects
  for each row execute function public.defect_counter();
