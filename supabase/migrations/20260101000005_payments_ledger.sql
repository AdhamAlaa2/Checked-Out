-- =============================================================================
-- 0005: payments, wallets, double-entry ledger, subscriptions, refunds, payouts
--
-- Ledger convention ("flow" convention): every ledger entry carries a signed
-- amount; the entries of one transaction always sum to zero. A positive amount
-- increases the balance of that account, a negative amount decreases it.
--   Card top-up of 1,000 EGP:   platform:gateway_clearing  -100000
--                               wallet_available (user)    +100000
-- Wallet balances are cached on public.wallets and updated in the same
-- statement; CHECK constraints make overdraft impossible.
-- =============================================================================

create table public.platform_settings (
  key        text primary key,
  value      jsonb not null,
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now()
);

insert into public.platform_settings (key, value) values
  ('buyer_fee_bps',               '500'),     -- 5.00% buyer platform fee
  ('seller_commission_bps',       '1000'),    -- 10.00% seller commission (configurable, may be 0)
  ('checkout_reservation_minutes','15'),
  ('return_window_hours',         '72'),
  ('auction_payment_window_hours','48'),
  ('auction_extension_window_sec','300'),     -- bids in last 5 min extend the auction...
  ('auction_extension_sec',       '300'),     -- ...by 5 minutes
  ('auction_max_extensions',      '24'),      -- hard cap = 2h of extensions
  ('min_payout_amount',           '20000'),   -- 200 EGP
  ('usd_egp_rate',                '50.00');

create or replace function public.setting_int(p_key text)
returns bigint language sql stable security definer set search_path = public as $$
  select (value #>> '{}')::bigint from public.platform_settings where key = p_key;
$$;

-- ---------------------------------------------------------------------------
-- Notifications (defined early: most workflow functions emit them)
-- ---------------------------------------------------------------------------
create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  type       text not null,       -- outbid, auction_won, assessment_ready, order_shipped, payout_paid ...
  title      text not null,
  body       text,
  link       text,
  data       jsonb not null default '{}',
  channels   public.notification_channel[] not null default '{in_app}',
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index idx_notifications_user on public.notifications (user_id, created_at desc);
create index idx_notifications_unread on public.notifications (user_id) where read_at is null;

create or replace function public.notify(p_user uuid, p_type text, p_title text, p_body text default null,
                                         p_link text default null, p_data jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, type, title, body, link, data)
  values (p_user, p_type, p_title, p_body, p_link, coalesce(p_data, '{}'));
$$;

-- ---------------------------------------------------------------------------
-- Subscriptions
-- ---------------------------------------------------------------------------
create table public.subscription_plans (
  id              uuid primary key default gen_random_uuid(),
  code            text not null unique,
  name            text not null,
  price_usd_cents integer not null check (price_usd_cents >= 0),
  price           bigint not null check (price >= 0),     -- EGP piasters actually charged
  interval_months smallint not null default 1 check (interval_months > 0),
  max_active_submissions integer,
  perks           jsonb not null default '[]',
  is_active       boolean not null default true,
  created_at      timestamptz not null default now()
);

create table public.seller_subscriptions (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null references public.profiles (id) on delete cascade,
  plan_id                uuid not null references public.subscription_plans (id),
  status                 public.subscription_status not null default 'pending',
  current_period_start   timestamptz,
  current_period_end     timestamptz,
  cancel_at_period_end   boolean not null default false,
  provider               text,
  provider_subscription_id text,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  check (current_period_end is null or current_period_end > current_period_start)
);
create trigger trg_subs_updated before update on public.seller_subscriptions
  for each row execute function public.set_updated_at();
create unique index uq_subs_one_live on public.seller_subscriptions (user_id) where status in ('pending', 'active', 'past_due');
create index idx_subs_period_end on public.seller_subscriptions (current_period_end) where status = 'active';

create or replace function public.has_active_subscription(p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.seller_subscriptions
    where user_id = p_user and status = 'active' and current_period_end > now()
  );
$$;

-- ---------------------------------------------------------------------------
-- Payments (gateway-agnostic; provider = paymob | stripe | wallet | mock)
-- ---------------------------------------------------------------------------
create table public.payments (
  id                      uuid primary key default gen_random_uuid(),
  code                    text not null unique default public.short_code('PAY'),
  user_id                 uuid not null references public.profiles (id) on delete restrict,
  purpose                 public.payment_purpose not null,
  order_id                uuid references public.orders (id) on delete restrict,
  subscription_id         uuid references public.seller_subscriptions (id) on delete restrict,
  amount                  bigint not null check (amount > 0),
  refunded_amount         bigint not null default 0 check (refunded_amount >= 0),
  currency                char(3) not null default 'EGP',
  method                  public.payment_method not null default 'card',
  provider                text not null,
  provider_intent_id      text,
  provider_transaction_id text,
  status                  public.payment_status not null default 'pending',
  idempotency_key         text not null unique,
  failure_reason          text,
  authorized_at           timestamptz,
  captured_at             timestamptz,
  metadata                jsonb not null default '{}',
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  constraint refund_lte_amount check (refunded_amount <= amount),
  constraint purpose_reference check (
    (purpose = 'order' and order_id is not null) or
    (purpose = 'auction_delivery' and order_id is not null) or
    (purpose = 'subscription' and subscription_id is not null) or
    (purpose = 'wallet_topup')
  )
);
create trigger trg_payments_updated before update on public.payments
  for each row execute function public.set_updated_at();
create unique index uq_payments_provider_intent on public.payments (provider, provider_intent_id) where provider_intent_id is not null;
create index idx_payments_user on public.payments (user_id, created_at desc);
create index idx_payments_order on public.payments (order_id);
create index idx_payments_status on public.payments (status, created_at);

-- Raw webhook inbox. UNIQUE(provider, event_id) makes processing idempotent.
create table public.payment_webhook_events (
  id              bigint generated always as identity primary key,
  provider        text not null,
  event_id        text not null,
  event_type      text,
  payload         jsonb not null,
  signature_valid boolean not null,
  payment_id      uuid references public.payments (id),
  processed_at    timestamptz,
  error           text,
  received_at     timestamptz not null default now(),
  unique (provider, event_id)
);
create index idx_webhooks_unprocessed on public.payment_webhook_events (received_at) where processed_at is null;

-- ---------------------------------------------------------------------------
-- Wallets & ledger
-- ---------------------------------------------------------------------------
create table public.wallets (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null unique references public.profiles (id) on delete restrict,
  currency          char(3) not null default 'EGP',
  available_balance bigint not null default 0 check (available_balance >= 0),
  held_balance      bigint not null default 0 check (held_balance >= 0),
  is_frozen         boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create trigger trg_wallets_updated before update on public.wallets
  for each row execute function public.set_updated_at();

create table public.transactions (
  id              uuid primary key default gen_random_uuid(),
  code            text not null unique default public.short_code('TXN'),
  type            public.txn_type not null,
  status          public.txn_status not null default 'posted',
  amount          bigint not null check (amount >= 0),     -- headline amount for display
  currency        char(3) not null default 'EGP',
  user_id         uuid references public.profiles (id),
  reference_type  text,                                    -- order, payment, auction, payout, refund, subscription
  reference_id    uuid,
  idempotency_key text unique,
  description     text,
  created_by      uuid references public.profiles (id),
  created_at      timestamptz not null default now()
);
create index idx_txn_user on public.transactions (user_id, created_at desc);
create index idx_txn_reference on public.transactions (reference_type, reference_id);

create table public.ledger_entries (
  id             bigint generated always as identity primary key,
  transaction_id uuid not null references public.transactions (id) on delete restrict,
  account        text not null check (account ~ '^(wallet_available|wallet_held|platform:[a-z_]+)$'),
  wallet_id      uuid references public.wallets (id) on delete restrict,
  amount         bigint not null check (amount <> 0),
  created_at     timestamptz not null default now(),
  constraint wallet_account_has_wallet check ((account like 'wallet_%') = (wallet_id is not null))
);
create index idx_ledger_txn on public.ledger_entries (transaction_id);
create index idx_ledger_wallet on public.ledger_entries (wallet_id, created_at desc) where wallet_id is not null;
create index idx_ledger_account on public.ledger_entries (account, created_at);

-- Balanced-transaction guard, checked at commit time.
-- SECURITY DEFINER: must see every leg, not just the rows the caller's RLS exposes.
create or replace function public.assert_txn_balanced()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_sum bigint;
begin
  select coalesce(sum(amount), 0) into v_sum from public.ledger_entries where transaction_id = new.transaction_id;
  if v_sum <> 0 then
    raise exception 'ledger transaction % is unbalanced (sum=%)', new.transaction_id, v_sum;
  end if;
  return null;
end $$;
create constraint trigger trg_ledger_balanced after insert on public.ledger_entries
  deferrable initially deferred for each row execute function public.assert_txn_balanced();

-- Ledger rows are append-only.
create or replace function public.forbid_mutation()
returns trigger language plpgsql as $$
begin
  raise exception '% is append-only', tg_table_name;
end $$;
create trigger trg_ledger_immutable before update or delete on public.ledger_entries
  for each row execute function public.forbid_mutation();

create or replace function public.ensure_wallet(p_user uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  select id into v_id from public.wallets where user_id = p_user;
  if v_id is null then
    insert into public.wallets (user_id) values (p_user)
    on conflict (user_id) do update set user_id = excluded.user_id
    returning id into v_id;
  end if;
  return v_id;
end $$;

create or replace function public.handle_new_profile_wallet()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.ensure_wallet(new.id);
  return new;
end $$;
create trigger trg_profile_wallet after insert on public.profiles
  for each row execute function public.handle_new_profile_wallet();

/*
  post_transaction: the ONLY way balances move.
  p_entries: [{"account":"wallet_available","wallet_id":"...","amount":-5000},
              {"account":"platform:escrow","amount":5000}]
  Idempotent on p_idempotency_key: a replay returns the original transaction id.
*/
create or replace function public.post_transaction(
  p_type public.txn_type,
  p_user uuid,
  p_amount bigint,
  p_reference_type text,
  p_reference_id uuid,
  p_idempotency_key text,
  p_description text,
  p_entries jsonb
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_txn uuid;
  v_entry jsonb;
  v_amount bigint;
  v_wallet uuid;
  v_account text;
begin
  if p_idempotency_key is not null then
    select id into v_txn from public.transactions where idempotency_key = p_idempotency_key;
    if v_txn is not null then return v_txn; end if;
  end if;

  insert into public.transactions (type, amount, user_id, reference_type, reference_id, idempotency_key, description, created_by)
  values (p_type, p_amount, p_user, p_reference_type, p_reference_id, p_idempotency_key, p_description, auth.uid())
  returning id into v_txn;

  for v_entry in select * from jsonb_array_elements(p_entries) loop
    v_account := v_entry ->> 'account';
    v_amount  := (v_entry ->> 'amount')::bigint;
    v_wallet  := nullif(v_entry ->> 'wallet_id', '')::uuid;
    continue when v_amount = 0;   -- callers may pass zero legs (e.g. no discount)

    insert into public.ledger_entries (transaction_id, account, wallet_id, amount)
    values (v_txn, v_account, v_wallet, v_amount);

    if v_account = 'wallet_available' then
      update public.wallets set available_balance = available_balance + v_amount
      where id = v_wallet and (not is_frozen or v_amount > 0);
      if not found then raise exception 'wallet % not found or frozen', v_wallet; end if;
    elsif v_account = 'wallet_held' then
      update public.wallets set held_balance = held_balance + v_amount where id = v_wallet;
      if not found then raise exception 'wallet % not found', v_wallet; end if;
    end if;
  end loop;

  return v_txn;
exception
  when check_violation then
    raise exception 'insufficient wallet balance' using errcode = 'P0001';
end $$;

-- ---------------------------------------------------------------------------
-- Holds (auction bids). The money moves available -> held; release moves it
-- back; capture moves held -> platform:escrow.
-- ---------------------------------------------------------------------------
create table public.wallet_holds (
  id             uuid primary key default gen_random_uuid(),
  wallet_id      uuid not null references public.wallets (id) on delete restrict,
  user_id        uuid not null references public.profiles (id) on delete restrict,
  amount         bigint not null check (amount > 0),
  reason         text not null default 'auction_bid',
  reference_id   uuid not null,                 -- auction id
  status         text not null default 'active' check (status in ('active', 'released', 'captured')),
  hold_txn_id    uuid references public.transactions (id),
  settle_txn_id  uuid references public.transactions (id),
  created_at     timestamptz not null default now(),
  settled_at     timestamptz
);
create unique index uq_active_hold_per_reference on public.wallet_holds (user_id, reference_id) where status = 'active';
create index idx_holds_reference on public.wallet_holds (reference_id, status);

create or replace function public.place_hold(p_user uuid, p_amount bigint, p_reference uuid, p_reason text default 'auction_bid')
returns uuid language plpgsql security definer set search_path = public as $$
declare v_wallet uuid := public.ensure_wallet(p_user); v_hold uuid; v_txn uuid;
begin
  insert into public.wallet_holds (wallet_id, user_id, amount, reason, reference_id)
  values (v_wallet, p_user, p_amount, p_reason, p_reference) returning id into v_hold;
  v_txn := public.post_transaction('auction_hold', p_user, p_amount, 'auction', p_reference, 'hold:' || v_hold,
    'Funds held for bid', jsonb_build_array(
      jsonb_build_object('account', 'wallet_available', 'wallet_id', v_wallet, 'amount', -p_amount),
      jsonb_build_object('account', 'wallet_held',      'wallet_id', v_wallet, 'amount',  p_amount)));
  update public.wallet_holds set hold_txn_id = v_txn where id = v_hold;
  return v_hold;
end $$;

create or replace function public.release_hold(p_hold uuid)
returns void language plpgsql security definer set search_path = public as $$
declare h public.wallet_holds; v_txn uuid;
begin
  select * into h from public.wallet_holds where id = p_hold for update;
  if h.status <> 'active' then return; end if;
  v_txn := public.post_transaction('auction_release', h.user_id, h.amount, 'auction', h.reference_id, 'release:' || h.id,
    'Bid funds released', jsonb_build_array(
      jsonb_build_object('account', 'wallet_held',      'wallet_id', h.wallet_id, 'amount', -h.amount),
      jsonb_build_object('account', 'wallet_available', 'wallet_id', h.wallet_id, 'amount',  h.amount)));
  update public.wallet_holds set status = 'released', settle_txn_id = v_txn, settled_at = now() where id = h.id;
end $$;

create or replace function public.capture_hold(p_hold uuid, p_amount bigint)
returns uuid language plpgsql security definer set search_path = public as $$
declare h public.wallet_holds; v_txn uuid; v_rest bigint;
begin
  select * into h from public.wallet_holds where id = p_hold for update;
  if h.status <> 'active' then raise exception 'hold % is not active', p_hold; end if;
  if p_amount > h.amount then raise exception 'capture exceeds hold'; end if;
  v_rest := h.amount - p_amount;
  v_txn := public.post_transaction('auction_capture', h.user_id, p_amount, 'auction', h.reference_id, 'capture:' || h.id,
    'Winning bid captured',
    jsonb_build_array(
      jsonb_build_object('account', 'wallet_held', 'wallet_id', h.wallet_id, 'amount', -h.amount),
      jsonb_build_object('account', 'platform:escrow', 'amount', p_amount))
    || case when v_rest > 0 then jsonb_build_array(
      jsonb_build_object('account', 'wallet_available', 'wallet_id', h.wallet_id, 'amount', v_rest)) else '[]'::jsonb end);
  update public.wallet_holds set status = 'captured', settle_txn_id = v_txn, settled_at = now() where id = h.id;
  return v_txn;
end $$;

-- ---------------------------------------------------------------------------
-- Refunds & payouts
-- ---------------------------------------------------------------------------
create table public.refunds (
  id                 uuid primary key default gen_random_uuid(),
  code               text not null unique default public.short_code('RFD'),
  order_id           uuid references public.orders (id) on delete restrict,
  payment_id         uuid references public.payments (id) on delete restrict,
  user_id            uuid not null references public.profiles (id) on delete restrict,
  amount             bigint not null check (amount > 0),
  destination        public.refund_destination not null default 'wallet',
  reason             text not null,
  status             public.refund_status not null default 'requested',
  requested_by       uuid references public.profiles (id),
  approved_by        uuid references public.profiles (id),
  provider_refund_id text,
  transaction_id     uuid references public.transactions (id),
  processed_at       timestamptz,
  failure_reason     text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create trigger trg_refunds_updated before update on public.refunds
  for each row execute function public.set_updated_at();
create index idx_refunds_status on public.refunds (status, created_at);
create index idx_refunds_order on public.refunds (order_id);

create table public.payout_requests (
  id                 uuid primary key default gen_random_uuid(),
  code               text not null unique default public.short_code('PO'),
  seller_id          uuid not null references public.profiles (id) on delete restrict,
  amount             bigint not null check (amount > 0),
  method             public.payout_method not null,
  destination_masked text not null,          -- "EG** **** 4821" / "+2010****321"
  destination_ref    text,                   -- tokenised reference in payout provider vault
  status             public.payout_status not null default 'requested',
  reviewed_by        uuid references public.profiles (id),
  reviewed_at        timestamptz,
  paid_at            timestamptz,
  provider_reference text,
  rejection_reason   text,
  request_txn_id     uuid references public.transactions (id),
  settle_txn_id      uuid references public.transactions (id),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create trigger trg_payouts_updated before update on public.payout_requests
  for each row execute function public.set_updated_at();
create index idx_payouts_seller on public.payout_requests (seller_id, created_at desc);
create index idx_payouts_status on public.payout_requests (status, created_at);

-- Seller requests a payout: funds leave available balance immediately.
create or replace function public.request_payout(p_amount bigint, p_method public.payout_method, p_destination_masked text, p_destination_ref text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_user uuid := auth.uid(); v_wallet uuid; v_id uuid; v_txn uuid;
begin
  if v_user is null or not public.has_role('seller', v_user) then raise exception 'not a seller'; end if;
  if p_amount < public.setting_int('min_payout_amount') then raise exception 'amount below minimum payout'; end if;
  if exists (select 1 from public.profiles where id = v_user and kyc_status <> 'verified') then
    raise exception 'identity verification required before payouts';
  end if;
  v_wallet := public.ensure_wallet(v_user);
  insert into public.payout_requests (seller_id, amount, method, destination_masked, destination_ref)
  values (v_user, p_amount, p_method, p_destination_masked, p_destination_ref) returning id into v_id;
  v_txn := public.post_transaction('payout', v_user, p_amount, 'payout', v_id, 'payout-req:' || v_id, 'Payout requested',
    jsonb_build_array(
      jsonb_build_object('account', 'wallet_available', 'wallet_id', v_wallet, 'amount', -p_amount),
      jsonb_build_object('account', 'platform:payouts_pending', 'amount', p_amount)));
  update public.payout_requests set request_txn_id = v_txn where id = v_id;
  return v_id;
end $$;

-- Finance marks payout paid / rejected.
create or replace function public.settle_payout(p_payout uuid, p_paid boolean, p_reference text default null, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare p public.payout_requests; v_wallet uuid; v_txn uuid;
begin
  if not public.has_any_role('{admin,finance}') then raise exception 'forbidden'; end if;
  select * into p from public.payout_requests where id = p_payout for update;
  if p.status not in ('requested', 'approved', 'processing') then raise exception 'payout already settled'; end if;
  v_wallet := public.ensure_wallet(p.seller_id);
  if p_paid then
    v_txn := public.post_transaction('payout', p.seller_id, p.amount, 'payout', p.id, 'payout-paid:' || p.id, 'Payout sent',
      jsonb_build_array(
        jsonb_build_object('account', 'platform:payouts_pending', 'amount', -p.amount),
        jsonb_build_object('account', 'platform:bank_clearing', 'amount', p.amount)));
    update public.payout_requests set status = 'paid', paid_at = now(), provider_reference = p_reference,
      reviewed_by = auth.uid(), reviewed_at = coalesce(reviewed_at, now()), settle_txn_id = v_txn where id = p.id;
    perform public.notify(p.seller_id, 'payout_paid', 'Payout sent', 'Your payout ' || p.code || ' has been sent.', '/seller/payouts');
  else
    v_txn := public.post_transaction('payout', p.seller_id, p.amount, 'payout', p.id, 'payout-rej:' || p.id, 'Payout rejected - funds returned',
      jsonb_build_array(
        jsonb_build_object('account', 'platform:payouts_pending', 'amount', -p.amount),
        jsonb_build_object('account', 'wallet_available', 'wallet_id', v_wallet, 'amount', p.amount)));
    update public.payout_requests set status = 'rejected', rejection_reason = p_reason,
      reviewed_by = auth.uid(), reviewed_at = now(), settle_txn_id = v_txn where id = p.id;
    perform public.notify(p.seller_id, 'payout_rejected', 'Payout rejected', p_reason, '/seller/payouts');
  end if;
end $$;

-- Wallet top-up confirmed by gateway webhook (service role only).
create or replace function public.credit_wallet_topup(p_payment uuid)
returns void language plpgsql security definer set search_path = public as $$
declare pay public.payments; v_wallet uuid;
begin
  select * into pay from public.payments where id = p_payment for update;
  if pay.purpose <> 'wallet_topup' then raise exception 'not a top-up payment'; end if;
  if pay.status = 'captured' then return; end if;
  v_wallet := public.ensure_wallet(pay.user_id);
  perform public.post_transaction('wallet_topup', pay.user_id, pay.amount, 'payment', pay.id, 'topup:' || pay.id, 'Wallet top-up',
    jsonb_build_array(
      jsonb_build_object('account', 'platform:gateway_clearing', 'amount', -pay.amount),
      jsonb_build_object('account', 'wallet_available', 'wallet_id', v_wallet, 'amount', pay.amount)));
  update public.payments set status = 'captured', captured_at = now() where id = pay.id;
  perform public.notify(pay.user_id, 'wallet_topup', 'Wallet topped up', null, '/account/wallet');
end $$;

-- Subscription payment confirmed (webhook or wallet).
create or replace function public.activate_subscription(p_payment uuid)
returns void language plpgsql security definer set search_path = public as $$
declare pay public.payments; sub public.seller_subscriptions; plan public.subscription_plans; v_start timestamptz;
begin
  select * into pay from public.payments where id = p_payment for update;
  if pay.purpose <> 'subscription' then raise exception 'not a subscription payment'; end if;
  if pay.status = 'captured' then return; end if;
  select * into sub from public.seller_subscriptions where id = pay.subscription_id for update;
  select * into plan from public.subscription_plans where id = sub.plan_id;

  v_start := greatest(now(), coalesce(sub.current_period_end, now()));
  update public.seller_subscriptions
     set status = 'active',
         current_period_start = coalesce(current_period_start, now()),
         current_period_end = v_start + make_interval(months => plan.interval_months)
   where id = sub.id;

  if pay.method = 'wallet' then
    perform public.post_transaction('subscription_payment', pay.user_id, pay.amount, 'subscription', sub.id, 'sub:' || pay.id,
      'Seller subscription', jsonb_build_array(
        jsonb_build_object('account', 'wallet_available', 'wallet_id', public.ensure_wallet(pay.user_id), 'amount', -pay.amount),
        jsonb_build_object('account', 'platform:revenue_subscription', 'amount', pay.amount)));
  else
    perform public.post_transaction('subscription_payment', pay.user_id, pay.amount, 'subscription', sub.id, 'sub:' || pay.id,
      'Seller subscription', jsonb_build_array(
        jsonb_build_object('account', 'platform:gateway_clearing', 'amount', -pay.amount),
        jsonb_build_object('account', 'platform:revenue_subscription', 'amount', pay.amount)));
  end if;

  update public.payments set status = 'captured', captured_at = now() where id = pay.id;
  insert into public.user_roles (user_id, role) values (pay.user_id, 'seller') on conflict do nothing;
  perform public.notify(pay.user_id, 'subscription_active', 'You are now a seller',
    'Your seller subscription is active. Submit your first item!', '/seller/submit');
end $$;
