-- =============================================================================
-- 0008: auction engine + seller assessment decision
--
-- Model: proxy (max) bidding with wallet holds.
--  * A bidder needs a default delivery address and wallet funds covering
--    max_bid + 5% buyer fee + delivery fee. That amount is HELD.
--  * Only the current leader keeps an active hold. Outbid bidders are released
--    (refunded to available balance) immediately; any stragglers are released
--    at settlement.
--  * Bids in the last N seconds extend the auction (anti-sniping).
--  * At settlement the winner's hold is captured and a PAID order is created,
--    so "the winner is charged" automatically, with no second checkout step.
-- =============================================================================

create table public.auctions (
  id                uuid primary key default gen_random_uuid(),
  product_id        uuid not null references public.products (id) on delete restrict,
  seller_id         uuid not null references public.profiles (id) on delete restrict,
  status            public.auction_status not null default 'scheduled',
  start_price       bigint not null check (start_price > 0),
  reserve_price     bigint check (reserve_price is null or reserve_price >= start_price),
  current_price     bigint not null,
  bid_count         integer not null default 0,
  bidder_count      integer not null default 0,
  leading_bid_id    uuid,
  leading_bidder_id uuid references public.profiles (id),
  duration_days     smallint not null check (duration_days in (7, 14, 21, 28)),
  starts_at         timestamptz not null default now(),
  ends_at           timestamptz not null,
  original_ends_at  timestamptz not null,
  extension_count   integer not null default 0,
  winner_id         uuid references public.profiles (id),
  winning_amount    bigint,
  order_id          uuid references public.orders (id),
  settled_at        timestamptz,
  cancelled_reason  text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (ends_at > starts_at),
  check (current_price >= start_price)
);
create trigger trg_auctions_updated before update on public.auctions
  for each row execute function public.set_updated_at();
create unique index uq_auction_live_product on public.auctions (product_id) where status in ('scheduled', 'live', 'ended');
create index idx_auctions_live_ending on public.auctions (ends_at) where status = 'live';
create index idx_auctions_scheduled on public.auctions (starts_at) where status = 'scheduled';
create index idx_auctions_seller on public.auctions (seller_id, created_at desc);

alter table public.orders add constraint fk_orders_auction foreign key (auction_id) references public.auctions (id);

create table public.auction_bids (
  id            uuid primary key default gen_random_uuid(),
  auction_id    uuid not null references public.auctions (id) on delete cascade,
  bidder_id     uuid not null references public.profiles (id) on delete restrict,
  amount        bigint not null check (amount > 0),        -- visible bid price
  max_amount    bigint not null,                           -- proxy ceiling (private)
  status        public.bid_status not null default 'active',
  is_auto       boolean not null default false,
  hold_id       uuid references public.wallet_holds (id),
  zone_id       uuid references public.delivery_zones (id),
  delivery_fee  bigint not null default 0,
  ip            inet,
  device_id     text,
  created_at    timestamptz not null default now(),
  check (max_amount >= amount)
);
create index idx_bids_auction on public.auction_bids (auction_id, created_at desc);
create index idx_bids_bidder on public.auction_bids (bidder_id, created_at desc);
create index idx_bids_active on public.auction_bids (auction_id) where status = 'active';

alter table public.auctions add constraint fk_auctions_leading_bid foreign key (leading_bid_id) references public.auction_bids (id);

-- Public bid history without the private max_amount.
create view public.auction_bid_history as
  select b.id, b.auction_id, b.amount, b.status, b.created_at,
         'Bidder ' || upper(substr(md5(b.bidder_id::text || b.auction_id::text), 1, 4)) as bidder_alias
  from public.auction_bids b where b.status <> 'cancelled';

-- Increment ladder (piasters)
create or replace function public.auction_increment(p_price bigint)
returns bigint language sql immutable as $$
  select case
    when p_price <    50000 then  2500   -- < 500 EGP     -> 25 EGP
    when p_price <   100000 then  5000   -- < 1,000 EGP   -> 50 EGP
    when p_price <   500000 then 10000   -- < 5,000 EGP   -> 100 EGP
    when p_price <  1000000 then 25000   -- < 10,000 EGP  -> 250 EGP
    when p_price <  5000000 then 50000   -- < 50,000 EGP  -> 500 EGP
    else 100000                          -- >= 50,000 EGP -> 1,000 EGP
  end;
$$;

create or replace function public.auction_min_next_bid(a public.auctions)
returns bigint language sql immutable as $$
  select case when a.bid_count = 0 then a.start_price else a.current_price + public.auction_increment(a.current_price) end;
$$;

-- Total a bidder must be able to cover for a given max bid.
create or replace function public.auction_hold_amount(p_max bigint, p_delivery_fee bigint)
returns bigint language sql stable as $$
  select p_max + round(p_max * public.setting_int('buyer_fee_bps') / 10000.0)::bigint + p_delivery_fee;
$$;

-- ---------------------------------------------------------------------------
-- Seller decision on assessment -> list fixed or open auction
-- ---------------------------------------------------------------------------
create or replace function public.seller_decide(
  p_submission uuid, p_accept boolean, p_listing_type public.listing_type default 'fixed',
  p_duration_days smallint default null, p_start_price bigint default null, p_reserve_price bigint default null
) returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); s public.item_submissions; p public.products; v_end timestamptz;
begin
  select * into s from public.item_submissions where id = p_submission and seller_id = v_uid for update;
  if s.id is null then raise exception 'submission not found'; end if;
  if s.status <> 'assessment_ready' then raise exception 'assessment is not ready for a decision'; end if;
  select * into p from public.products where submission_id = s.id for update;

  if not p_accept then
    update public.item_submissions set status = 'return_requested', decided_at = now() where id = s.id;
    update public.products set status = 'withdrawn' where id = p.id;
    insert into public.staff_tasks (type, submission_id, product_id, priority, notes)
    values ('packing', s.id, p.id, 3, 'Return item to seller');
    return;
  end if;

  if p_listing_type = 'fixed' then
    update public.products set status = 'listed', listing_type = 'fixed', price = recommended_price, listed_at = now()
     where id = p.id;
    update public.item_submissions set status = 'accepted', decided_at = now(), chosen_listing_type = 'fixed' where id = s.id;
    perform public.log_product_event(p.id, 'listed', jsonb_build_object('price', p.recommended_price, 'type', 'fixed'));
  else
    if p_duration_days not in (7, 14, 21, 28) then raise exception 'auction duration must be 1-4 weeks'; end if;
    p_start_price := coalesce(p_start_price, greatest(round(p.recommended_price * 0.5)::bigint, 10000));
    if p_reserve_price is not null and p_reserve_price < p_start_price then raise exception 'reserve must be >= start price'; end if;
    v_end := now() + make_interval(days => p_duration_days);
    insert into public.auctions (product_id, seller_id, status, start_price, reserve_price, current_price, duration_days,
                                 starts_at, ends_at, original_ends_at)
    values (p.id, v_uid, 'live', p_start_price, p_reserve_price, p_start_price, p_duration_days, now(), v_end, v_end);
    update public.products set status = 'in_auction', listing_type = 'auction', price = p_start_price, listed_at = now()
     where id = p.id;
    update public.item_submissions set status = 'accepted', decided_at = now(), chosen_listing_type = 'auction',
           auction_duration_days = p_duration_days, auction_start_price = p_start_price, auction_reserve_price = p_reserve_price
     where id = s.id;
    perform public.log_product_event(p.id, 'auction_started', jsonb_build_object('start', p_start_price, 'ends_at', v_end));
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- place_bid
-- ---------------------------------------------------------------------------
create or replace function public.place_bid(p_auction uuid, p_max_amount bigint, p_device_id text default null, p_ip inet default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  a public.auctions; lead public.auction_bids; me public.profiles;
  v_addr public.shipping_addresses; v_zone public.delivery_zones;
  v_min bigint; v_visible bigint; v_hold uuid; v_bid uuid; v_recent int;
  v_window bigint := public.setting_int('auction_extension_window_sec');
  v_ext bigint := public.setting_int('auction_extension_sec');
  v_max_ext bigint := public.setting_int('auction_max_extensions');
  v_result text; v_first_bid boolean;
begin
  if v_uid is null then raise exception 'authentication required'; end if;
  select * into me from public.profiles where id = v_uid;
  if me.status <> 'active' then raise exception 'account not active'; end if;

  -- velocity guard: 10 bids / minute / user
  select count(*) into v_recent from public.risk_events where user_id = v_uid and action = 'bid' and created_at > now() - interval '1 minute';
  if v_recent >= 10 then raise exception 'too many bids, slow down' using errcode = 'P0429'; end if;
  insert into public.risk_events (user_id, action, ip, device_id) values (v_uid, 'bid', p_ip, p_device_id);

  select * into a from public.auctions where id = p_auction for update;
  if a.id is null then raise exception 'auction not found'; end if;
  if a.status <> 'live' or now() >= a.ends_at then raise exception 'auction is not accepting bids'; end if;
  if a.seller_id = v_uid then raise exception 'sellers cannot bid on their own auction'; end if;

  select * into v_addr from public.shipping_addresses where user_id = v_uid and is_default;
  if v_addr.id is null then raise exception 'add a default delivery address before bidding'; end if;
  select * into v_zone from public.delivery_zones where id = v_addr.zone_id and is_active;
  if v_zone.id is null then raise exception 'your default address is outside our delivery zones'; end if;

  v_min := public.auction_min_next_bid(a);
  if a.leading_bid_id is not null then
    select * into lead from public.auction_bids where id = a.leading_bid_id for update;
  end if;

  -- Leader raising their own ceiling
  if lead.id is not null and lead.bidder_id = v_uid then
    if p_max_amount <= lead.max_amount then raise exception 'new maximum must exceed your current maximum'; end if;
    perform public.release_hold(lead.hold_id);
    v_hold := public.place_hold(v_uid, public.auction_hold_amount(p_max_amount, v_zone.fee), a.id);
    update public.auction_bids set max_amount = p_max_amount, hold_id = v_hold, zone_id = v_zone.id, delivery_fee = v_zone.fee
     where id = lead.id;
    return jsonb_build_object('result', 'max_raised', 'current_price', a.current_price, 'ends_at', a.ends_at,
                              'min_next', v_min, 'your_max', p_max_amount);
  end if;

  if p_max_amount < v_min then
    raise exception 'bid must be at least % EGP', (v_min / 100.0)::numeric(12,2) using errcode = 'P0003';
  end if;

  v_first_bid := not exists (select 1 from public.auction_bids where auction_id = a.id and bidder_id = v_uid);

  if lead.id is null then
    -- first bid: opens at start price
    v_hold := public.place_hold(v_uid, public.auction_hold_amount(p_max_amount, v_zone.fee), a.id);
    v_visible := a.start_price;
    insert into public.auction_bids (auction_id, bidder_id, amount, max_amount, hold_id, zone_id, delivery_fee, ip, device_id)
    values (a.id, v_uid, v_visible, p_max_amount, v_hold, v_zone.id, v_zone.fee, p_ip, p_device_id) returning id into v_bid;
    update public.auctions set leading_bid_id = v_bid, leading_bidder_id = v_uid where id = a.id;
    v_result := 'leading';
  elsif p_max_amount > lead.max_amount then
    -- challenger takes the lead at one increment over the old ceiling (capped at own max)
    v_hold := public.place_hold(v_uid, public.auction_hold_amount(p_max_amount, v_zone.fee), a.id);
    v_visible := least(p_max_amount, lead.max_amount + public.auction_increment(lead.max_amount));
    insert into public.auction_bids (auction_id, bidder_id, amount, max_amount, hold_id, zone_id, delivery_fee, ip, device_id)
    values (a.id, v_uid, v_visible, p_max_amount, v_hold, v_zone.id, v_zone.fee, p_ip, p_device_id) returning id into v_bid;
    update public.auction_bids set status = 'outbid' where id = lead.id;
    perform public.release_hold(lead.hold_id);
    perform public.notify(lead.bidder_id, 'outbid', 'You have been outbid',
      'Someone placed a higher bid. Your held funds were released.', '/auctions/' || a.id);
    update public.auctions set leading_bid_id = v_bid, leading_bidder_id = v_uid where id = a.id;
    v_result := 'leading';
  else
    -- existing proxy defends: challenger is immediately outbid (no hold kept). Ties go to the earlier bid.
    v_visible := least(lead.max_amount, p_max_amount + public.auction_increment(p_max_amount));
    insert into public.auction_bids (auction_id, bidder_id, amount, max_amount, status, zone_id, delivery_fee, ip, device_id)
    values (a.id, v_uid, p_max_amount, p_max_amount, 'outbid', v_zone.id, v_zone.fee, p_ip, p_device_id);
    insert into public.auction_bids (auction_id, bidder_id, amount, max_amount, is_auto, hold_id, zone_id, delivery_fee)
    values (a.id, lead.bidder_id, v_visible, lead.max_amount, true, lead.hold_id, lead.zone_id, lead.delivery_fee)
    returning id into v_bid;
    update public.auction_bids set status = 'outbid' where id = lead.id;
    update public.auctions set leading_bid_id = v_bid where id = a.id;
    v_result := 'outbid';
  end if;

  update public.auctions
     set current_price = v_visible,
         bid_count = bid_count + 1 + case when v_result = 'outbid' then 1 else 0 end,
         bidder_count = bidder_count + case when v_first_bid then 1 else 0 end,
         ends_at = case when extract(epoch from (ends_at - now())) < v_window and extension_count < v_max_ext
                        then now() + make_interval(secs => v_ext) else ends_at end,
         extension_count = extension_count + case when extract(epoch from (ends_at - now())) < v_window and extension_count < v_max_ext
                        then 1 else 0 end
   where id = a.id returning * into a;
  update public.products set price = v_visible where id = a.product_id;

  -- shill-bidding signal: bidder shares a device or IP with the seller in the last 30 days
  if exists (select 1 from public.risk_events r where r.user_id = a.seller_id and r.created_at > now() - interval '30 days'
               and ((p_device_id is not null and r.device_id = p_device_id) or (p_ip is not null and r.ip = p_ip))) then
    insert into public.fraud_flags (user_id, entity_type, entity_id, rule, severity, score, details)
    values (v_uid, 'bid', a.id, 'shill_bidding_shared_fingerprint', 'high', 80,
            jsonb_build_object('seller', a.seller_id, 'auction', a.id));
  end if;

  return jsonb_build_object('result', v_result, 'current_price', a.current_price, 'ends_at', a.ends_at,
                            'min_next', public.auction_min_next_bid(a), 'extended', a.extension_count > 0);
end $$;

-- ---------------------------------------------------------------------------
-- Settlement
-- ---------------------------------------------------------------------------
create or replace function public.settle_auction(p_auction uuid)
returns text language plpgsql security definer set search_path = public as $$
declare a public.auctions; w public.auction_bids; p public.products; addr public.shipping_addresses;
  v_fee bigint; v_total bigint; v_order uuid; v_commission bigint; h record;
begin
  select * into a from public.auctions where id = p_auction for update;
  if a.status <> 'live' or a.ends_at > now() then return 'skipped'; end if;
  select * into p from public.products where id = a.product_id for update;

  if a.leading_bid_id is not null then
    select * into w from public.auction_bids where id = a.leading_bid_id;
  end if;

  if w.id is null or (a.reserve_price is not null and a.current_price < a.reserve_price) then
    update public.auctions set status = 'unsold', settled_at = now() where id = a.id;
    update public.auction_bids set status = 'lost' where auction_id = a.id and status in ('active', 'outbid');
    for h in select id from public.wallet_holds where reference_id = a.id and status = 'active' loop
      perform public.release_hold(h.id);
    end loop;
    update public.products set status = 'pending_seller_approval', listing_type = 'fixed', price = null where id = p.id;
    update public.item_submissions set status = 'assessment_ready' where id = p.submission_id;
    perform public.notify(a.seller_id, 'auction_unsold',
      case when w.id is null then 'Auction ended with no bids' else 'Reserve price not met' end,
      'You can relist ' || p.title || ' at a fixed price or start a new auction.', '/seller/submissions/' || p.submission_id);
    if w.id is not null then
      perform public.notify(w.bidder_id, 'auction_lost', 'Reserve not met', 'The auction ended below the reserve. Your funds were released.', '/auctions/' || a.id);
    end if;
    return 'unsold';
  end if;

  v_fee := round(a.current_price * public.setting_int('buyer_fee_bps') / 10000.0);
  v_total := a.current_price + v_fee + w.delivery_fee;
  v_commission := round(a.current_price * public.setting_int('seller_commission_bps') / 10000.0);
  select * into addr from public.shipping_addresses where user_id = w.bidder_id and is_default;

  insert into public.orders (buyer_id, source, auction_id, subtotal, platform_fee, delivery_fee, total, prepaid_amount,
                             shipping_address_id, shipping_snapshot, zone_id)
  values (w.bidder_id, 'auction', a.id, a.current_price, v_fee, w.delivery_fee, v_total, v_total,
          addr.id, to_jsonb(addr) || jsonb_build_object('zone', (select name from public.delivery_zones where id = w.zone_id)), w.zone_id)
  returning id into v_order;
  insert into public.order_items (order_id, product_id, seller_id, price, seller_commission, seller_net)
  values (v_order, p.id, a.seller_id, a.current_price, v_commission, a.current_price - v_commission);

  -- winner is charged: capture hold (remainder of the proxy ceiling is released), then book fees
  perform public.capture_hold(w.hold_id, v_total);
  perform public.post_transaction('fee', w.bidder_id, v_fee + w.delivery_fee, 'order', v_order, 'auction-fees:' || v_order,
    'Auction buyer fee & delivery', jsonb_build_array(
      jsonb_build_object('account', 'platform:escrow', 'amount', -(v_fee + w.delivery_fee)),
      jsonb_build_object('account', 'platform:revenue_buyer_fee', 'amount', v_fee),
      jsonb_build_object('account', 'platform:revenue_delivery', 'amount', w.delivery_fee)));
  insert into public.payments (user_id, purpose, order_id, amount, method, provider, status, idempotency_key, captured_at)
  values (w.bidder_id, 'order', v_order, v_total, 'wallet', 'wallet', 'captured', 'auction-capture:' || a.id, now());

  -- everybody else is refunded (defensive: only the leader should still hold funds)
  for h in select id from public.wallet_holds where reference_id = a.id and status = 'active' loop
    perform public.release_hold(h.id);
  end loop;
  update public.auction_bids set status = 'won' where id = w.id;
  update public.auction_bids set status = 'lost' where auction_id = a.id and id <> w.id and status in ('active', 'outbid');

  update public.auctions set status = 'settled', winner_id = w.bidder_id, winning_amount = a.current_price,
         order_id = v_order, settled_at = now() where id = a.id;
  update public.products set status = 'reserved', price = a.current_price where id = p.id;
  perform public.finalize_paid_order(v_order);

  perform public.notify(w.bidder_id, 'auction_won', 'You won the auction!',
    'You won ' || p.title || ' for ' || (a.current_price / 100.0)::numeric(12,2) || ' EGP. Your order is confirmed.', '/account/orders/' || v_order);
  perform public.notify(b.bidder_id, 'auction_lost', 'Auction ended', 'You did not win ' || p.title || '. Any held funds are back in your wallet.', '/auctions/' || a.id)
    from (select distinct bidder_id from public.auction_bids where auction_id = a.id and bidder_id <> w.bidder_id) b;
  return 'settled';
end $$;

-- Cron entry point (every minute): start scheduled and settle ended auctions.
create or replace function public.run_auction_jobs()
returns jsonb language plpgsql security definer set search_path = public as $$
declare r record; v_started int; v_settled int := 0;
begin
  update public.auctions set status = 'live' where status = 'scheduled' and starts_at <= now();
  get diagnostics v_started = row_count;
  for r in select id from public.auctions where status = 'live' and ends_at <= now() order by ends_at limit 200 loop
    if public.settle_auction(r.id) <> 'skipped' then v_settled := v_settled + 1; end if;
  end loop;
  return jsonb_build_object('started', v_started, 'settled', v_settled);
end $$;

create or replace function public.cancel_auction(p_auction uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare a public.auctions; h record;
begin
  perform public.require_role('{admin}');
  select * into a from public.auctions where id = p_auction for update;
  if a.status not in ('scheduled', 'live') then raise exception 'auction cannot be cancelled'; end if;
  for h in select id from public.wallet_holds where reference_id = a.id and status = 'active' loop
    perform public.release_hold(h.id);
  end loop;
  update public.auction_bids set status = 'cancelled' where auction_id = a.id and status in ('active', 'outbid');
  update public.auctions set status = 'cancelled', cancelled_reason = p_reason, settled_at = now() where id = a.id;
  update public.products set status = 'pending_seller_approval', listing_type = 'fixed', price = null where id = a.product_id;
  perform public.notify(a.seller_id, 'auction_cancelled', 'Auction cancelled', p_reason, '/seller/auctions');
end $$;

-- Master cron job (pg_cron in Supabase, or Vercel Cron -> /api/cron): see docs/08-payments.md
create or replace function public.run_scheduled_jobs()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  v := public.run_auction_jobs();
  v := v || jsonb_build_object('expired_orders', public.expire_unpaid_orders(),
                               'completed_orders', public.complete_due_orders());
  update public.seller_subscriptions set status = 'expired'
   where status in ('active', 'past_due') and current_period_end < now() - interval '3 days';
  update public.seller_subscriptions set status = 'past_due'
   where status = 'active' and current_period_end < now();
  return v;
end $$;
