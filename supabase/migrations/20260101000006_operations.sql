-- =============================================================================
-- 0006: operations — support, staff tasks, inventory, fraud, audit logs
-- =============================================================================

create table public.support_tickets (
  id            uuid primary key default gen_random_uuid(),
  code          text not null unique default public.short_code('TKT'),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  category      public.ticket_category not null,
  subject       text not null check (char_length(subject) between 3 and 160),
  status        public.ticket_status not null default 'open',
  priority      public.ticket_priority not null default 'normal',
  order_id      uuid references public.orders (id) on delete set null,
  product_id    uuid references public.products (id) on delete set null,
  assigned_to   uuid references public.profiles (id) on delete set null,
  sla_due_at    timestamptz,
  first_response_at timestamptz,
  resolved_at   timestamptz,
  satisfaction  smallint check (satisfaction between 1 and 5),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create trigger trg_tickets_updated before update on public.support_tickets
  for each row execute function public.set_updated_at();
create index idx_tickets_user on public.support_tickets (user_id, created_at desc);
create index idx_tickets_queue on public.support_tickets (status, priority, created_at) where status in ('open', 'pending_internal');
create index idx_tickets_assignee on public.support_tickets (assigned_to, status);

create or replace function public.ticket_sla()
returns trigger language plpgsql as $$
begin
  new.sla_due_at := coalesce(new.sla_due_at, now() + case new.priority
    when 'urgent' then interval '2 hours' when 'high' then interval '8 hours'
    when 'normal' then interval '24 hours' else interval '72 hours' end);
  return new;
end $$;
create trigger trg_ticket_sla before insert on public.support_tickets
  for each row execute function public.ticket_sla();

create table public.ticket_messages (
  id           uuid primary key default gen_random_uuid(),
  ticket_id    uuid not null references public.support_tickets (id) on delete cascade,
  author_id    uuid not null references public.profiles (id),
  body         text not null check (char_length(body) between 1 and 5000),
  is_internal  boolean not null default false,       -- staff-only notes
  attachment_paths text[] not null default '{}',
  created_at   timestamptz not null default now()
);
create index idx_ticket_messages on public.ticket_messages (ticket_id, created_at);

-- Work queue for every internal role.
create table public.staff_tasks (
  id            uuid primary key default gen_random_uuid(),
  type          public.staff_task_type not null,
  status        public.staff_task_status not null default 'queued',
  submission_id uuid references public.item_submissions (id) on delete cascade,
  product_id    uuid references public.products (id) on delete cascade,
  order_id      uuid references public.orders (id) on delete cascade,
  ticket_id     uuid references public.support_tickets (id) on delete cascade,
  assigned_to   uuid references public.profiles (id) on delete set null,
  assigned_by   uuid references public.profiles (id) on delete set null,
  priority      smallint not null default 3 check (priority between 1 and 5),
  due_at        timestamptz,
  started_at    timestamptz,
  completed_at  timestamptz,
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create trigger trg_tasks_updated before update on public.staff_tasks
  for each row execute function public.set_updated_at();
create index idx_tasks_queue on public.staff_tasks (type, status, priority, created_at) where status in ('queued', 'in_progress', 'blocked');
create index idx_tasks_assignee on public.staff_tasks (assigned_to, status);
create unique index uq_tasks_open_per_product on public.staff_tasks (product_id, type) where status in ('queued', 'in_progress') and product_id is not null;

-- Physical inventory
create table public.inventory_locations (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique,            -- WH1-A-03-2 (warehouse-aisle-shelf-bin)
  warehouse  text not null default 'WH1',
  zone       text,
  capacity   integer check (capacity > 0),
  is_active  boolean not null default true
);

create table public.inventory_movements (
  id            bigint generated always as identity primary key,
  product_id    uuid not null references public.products (id) on delete cascade,
  from_location uuid references public.inventory_locations (id),
  to_location   uuid references public.inventory_locations (id),
  movement      text not null check (movement in ('intake', 'move', 'photo_studio', 'packed', 'dispatched', 'returned', 'released_to_seller')),
  actor_id      uuid references public.profiles (id),
  note          text,
  created_at    timestamptz not null default now()
);
create index idx_inventory_movements_product on public.inventory_movements (product_id, created_at desc);

alter table public.products add column location_id uuid references public.inventory_locations (id);
create index idx_products_location on public.products (location_id);

-- Fraud
create table public.fraud_flags (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references public.profiles (id) on delete cascade,
  entity_type text not null,          -- user, bid, order, payment, submission
  entity_id   uuid,
  rule        text not null,          -- shill_bidding, velocity, ip_cluster, chargeback, counterfeit_repeat ...
  severity    public.fraud_severity not null,
  score       smallint not null default 0 check (score between 0 and 100),
  details     jsonb not null default '{}',
  status      public.fraud_status not null default 'open',
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  resolution  text,
  created_at  timestamptz not null default now()
);
create index idx_fraud_open on public.fraud_flags (severity, created_at desc) where status in ('open', 'reviewing');
create index idx_fraud_user on public.fraud_flags (user_id, created_at desc);

-- Request fingerprints for velocity and device-cluster rules.
create table public.risk_events (
  id         bigint generated always as identity primary key,
  user_id    uuid references public.profiles (id) on delete cascade,
  action     text not null,           -- login, bid, checkout, payout_request
  ip         inet,
  device_id  text,
  user_agent text,
  created_at timestamptz not null default now()
);
create index idx_risk_events_user on public.risk_events (user_id, action, created_at desc);
create index idx_risk_events_ip on public.risk_events (ip, created_at desc);
create index idx_risk_events_device on public.risk_events (device_id, created_at desc) where device_id is not null;

-- Seller ratings after completed orders
create table public.seller_reviews (
  id         uuid primary key default gen_random_uuid(),
  order_id   uuid not null references public.orders (id) on delete cascade,
  seller_id  uuid not null references public.profiles (id) on delete cascade,
  buyer_id   uuid not null references public.profiles (id) on delete cascade,
  rating     smallint not null check (rating between 1 and 5),
  comment    text check (char_length(comment) <= 1000),
  created_at timestamptz not null default now(),
  unique (order_id, seller_id)
);
create index idx_seller_reviews_seller on public.seller_reviews (seller_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Audit log: generic row-change capture for sensitive tables
-- ---------------------------------------------------------------------------
create table public.audit_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid,
  actor_role  text,
  action      text not null,          -- INSERT / UPDATE / DELETE or semantic (login, role_grant)
  table_name  text,
  record_id   text,
  old_data    jsonb,
  new_data    jsonb,
  ip          inet,
  created_at  timestamptz not null default now()
);
create index idx_audit_table_record on public.audit_logs (table_name, record_id, created_at desc);
create index idx_audit_actor on public.audit_logs (actor_id, created_at desc);
create trigger trg_audit_immutable before update or delete on public.audit_logs
  for each row execute function public.forbid_mutation();

create or replace function public.audit_row()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_id text;
begin
  v_id := coalesce(to_jsonb(new) ->> 'id', to_jsonb(old) ->> 'id', to_jsonb(new) ->> 'user_id', to_jsonb(old) ->> 'user_id');
  insert into public.audit_logs (actor_id, actor_role, action, table_name, record_id, old_data, new_data)
  values (auth.uid(), current_setting('request.jwt.claim.role', true), tg_op, tg_table_name, v_id,
          case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'user_roles', 'profiles', 'products', 'item_submissions', 'authentication_reports', 'quality_reports',
    'orders', 'payments', 'refunds', 'payout_requests', 'wallets', 'seller_subscriptions',
    'platform_settings', 'identity_verifications', 'fraud_flags'
  ] loop
    execute format('create trigger trg_audit_%1$s after insert or update or delete on public.%1$I
                    for each row execute function public.audit_row()', t);
  end loop;
end $$;
