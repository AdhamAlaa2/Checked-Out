-- =============================================================================
-- 0004: commerce — delivery zones, addresses, cart, orders, shipments
-- All inventory is held in the Checked Out warehouse, so one order = one
-- shipment even when the cart contains items from several sellers.
-- =============================================================================

create table public.delivery_zones (
  id            uuid primary key default gen_random_uuid(),
  code          text not null unique check (code ~ '^[a-z0-9_]+$'),
  name          text not null,
  name_ar       text,
  governorate   text not null,
  fee           bigint not null check (fee >= 0),
  eta_hours_min smallint not null default 24,
  eta_hours_max smallint not null default 72,
  cod_allowed   boolean not null default false,
  is_active     boolean not null default true,
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now(),
  check (eta_hours_max >= eta_hours_min)
);

create table public.shipping_addresses (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles (id) on delete cascade,
  label          text not null default 'Home',
  recipient_name text not null,
  phone          text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  zone_id        uuid not null references public.delivery_zones (id),
  district       text not null,
  street         text not null,
  building       text,
  floor          text,
  apartment      text,
  landmark       text,
  latitude       numeric(9, 6) check (latitude between -90 and 90),
  longitude      numeric(9, 6) check (longitude between -180 and 180),
  is_default     boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create trigger trg_addresses_updated before update on public.shipping_addresses
  for each row execute function public.set_updated_at();
create index idx_addresses_user on public.shipping_addresses (user_id);
create unique index uq_addresses_default on public.shipping_addresses (user_id) where is_default;

alter table public.item_submissions
  add constraint fk_submissions_pickup_address
  foreign key (pickup_address_id) references public.shipping_addresses (id) on delete set null;

create table public.cart_items (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  added_at   timestamptz not null default now(),
  primary key (user_id, product_id)
);
create index idx_cart_product on public.cart_items (product_id);

create table public.orders (
  id                  uuid primary key default gen_random_uuid(),
  code                text not null unique default public.short_code('ORD'),
  buyer_id            uuid not null references public.profiles (id) on delete restrict,
  source              text not null default 'checkout' check (source in ('checkout', 'auction')),
  auction_id          uuid,                                 -- FK added in 0006
  status              public.order_status not null default 'pending_payment',
  subtotal            bigint not null check (subtotal >= 0),
  platform_fee        bigint not null check (platform_fee >= 0),   -- 5% buyer fee
  delivery_fee        bigint not null check (delivery_fee >= 0),
  discount            bigint not null default 0 check (discount >= 0),
  total               bigint not null check (total >= 0),
  prepaid_amount      bigint not null default 0 check (prepaid_amount >= 0),  -- e.g. captured auction hold
  currency            char(3) not null default 'EGP',
  shipping_address_id uuid references public.shipping_addresses (id) on delete set null,
  shipping_snapshot   jsonb,                                -- immutable copy of address at purchase
  zone_id             uuid references public.delivery_zones (id),
  payment_due_at      timestamptz,
  paid_at             timestamptz,
  delivered_at        timestamptz,
  return_window_ends_at timestamptz,
  completed_at        timestamptz,
  cancelled_at        timestamptz,
  cancel_reason       text,
  buyer_note          text check (char_length(buyer_note) <= 500),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint total_math check (total = subtotal + platform_fee + delivery_fee - discount),
  constraint prepaid_lte_total check (prepaid_amount <= total)
);
create trigger trg_orders_updated before update on public.orders
  for each row execute function public.set_updated_at();
create index idx_orders_buyer on public.orders (buyer_id, created_at desc);
create index idx_orders_status on public.orders (status, created_at desc);
create index idx_orders_pending_due on public.orders (payment_due_at) where status = 'pending_payment';
create index idx_orders_return_window on public.orders (return_window_ends_at) where status = 'delivered';

create table public.order_items (
  id                 uuid primary key default gen_random_uuid(),
  order_id           uuid not null references public.orders (id) on delete cascade,
  product_id         uuid not null references public.products (id) on delete restrict,
  seller_id          uuid not null references public.profiles (id) on delete restrict,
  price              bigint not null check (price > 0),
  seller_commission  bigint not null default 0 check (seller_commission >= 0),
  seller_net         bigint not null check (seller_net >= 0),
  is_cancelled       boolean not null default false,
  escrow_released_at timestamptz,
  created_at         timestamptz not null default now(),
  constraint net_math check (seller_net = price - seller_commission)
);
create index idx_order_items_order on public.order_items (order_id);
create index idx_order_items_seller on public.order_items (seller_id, created_at desc);
-- A product can be in at most one live order at a time (double-sell guard).
create unique index uq_order_items_live_product on public.order_items (product_id) where not is_cancelled;

create table public.shipments (
  id               uuid primary key default gen_random_uuid(),
  order_id         uuid not null unique references public.orders (id) on delete cascade,
  tracking_code    text not null unique default public.short_code('TRK'),
  zone_id          uuid references public.delivery_zones (id),
  courier_id       uuid references public.profiles (id),
  status           public.shipment_status not null default 'pending',
  scheduled_for    date,
  packed_by        uuid references public.profiles (id),
  packed_at        timestamptz,
  picked_up_at     timestamptz,
  delivered_at     timestamptz,
  delivery_otp_hash text,                 -- buyer reads a 4-digit OTP to the courier
  proof_photo_path text,
  attempts         smallint not null default 0,
  failure_reason   text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create trigger trg_shipments_updated before update on public.shipments
  for each row execute function public.set_updated_at();
create index idx_shipments_courier on public.shipments (courier_id, status);
create index idx_shipments_status on public.shipments (status, scheduled_for);
