-- =============================================================================
-- 0015: cash on delivery, refused deliveries, seller-set prices,
--       photography after the seller's decision, Standard / Premium plans.
-- =============================================================================

insert into public.platform_settings (key, value) values
  ('cod_max_total',               '150000'),  -- cash on delivery only for orders under 1,500 EGP
  ('cod_max_refusals',            '2'),       -- refused deliveries before COD is switched off for a buyer
  ('premium_delivery_discount_bps','5000'),   -- buyers of Premium sellers' items pay 50% delivery
  ('min_listing_price',           '5000')     -- 50 EGP
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Plans: Standard ($5, 30 items / month) and Premium ($15)
-- ---------------------------------------------------------------------------
alter table public.subscription_plans
  add column if not exists tier text not null default 'standard' check (tier in ('standard', 'premium')),
  add column if not exists monthly_submission_limit integer,
  add column if not exists commission_bps integer check (commission_bps between 0 and 5000),
  add column if not exists min_photos smallint not null default 3,
  add column if not exists sort_order smallint not null default 0;

update public.subscription_plans
   set name = 'Standard', tier = 'standard', monthly_submission_limit = 30, max_active_submissions = 30, sort_order = 1,
       perks = '["Submit up to 30 items a month", "Authentication, grading & studio photography", "Fixed-price and auction listings", "Seller dashboard & payouts"]'
 where code = 'seller_monthly';

insert into public.subscription_plans (code, name, price_usd_cents, price, interval_months, max_active_submissions,
                                       tier, monthly_submission_limit, commission_bps, min_photos, sort_order, perks)
select 'seller_premium', 'Premium', 1500, round(15 * coalesce((select (value #>> '{}')::numeric from public.platform_settings where key = 'usd_egp_rate'), 50) * 100)::bigint,
       1, 100, 'premium', 100, 800, 6, 2,
       '["Submit up to 100 items a month", "Priority inspection: your items go to the front of every queue", "Premium photography: at least 6 photos with detail close-ups", "50% off delivery for your buyers", "Lower commission: 8% instead of 10%", "Premium seller badge on your listings"]'
where not exists (select 1 from public.subscription_plans where code = 'seller_premium');

-- The plan of a seller's current subscription (null when none is active).
create or replace function public.active_plan(p_user uuid)
returns public.subscription_plans language sql stable security definer set search_path = public as $$
  select pl.* from public.seller_subscriptions s join public.subscription_plans pl on pl.id = s.plan_id
   where s.user_id = p_user and s.status in ('active', 'past_due') and s.current_period_end > now() - interval '3 days'
   order by s.current_period_end desc limit 1;
$$;

create or replace function public.is_premium_seller(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((public.active_plan(p_user)).tier = 'premium', false);
$$;

create or replace function public.commission_bps_for(p_seller uuid)
returns bigint language sql stable security definer set search_path = public as $$
  select coalesce((public.active_plan(p_seller)).commission_bps::bigint, public.setting_int('seller_commission_bps'));
$$;

-- Delivery fee for an order: half price when every item comes from a Premium seller.
create or replace function public.delivery_fee_for(p_zone_fee bigint, p_sellers uuid[])
returns bigint language sql stable security definer set search_path = public as $$
  select case
    when coalesce(array_length(p_sellers, 1), 0) > 0
     and not exists (select 1 from unnest(p_sellers) s where not public.is_premium_seller(s))
    then round(p_zone_fee * (10000 - public.setting_int('premium_delivery_discount_bps')) / 10000.0)::bigint
    else p_zone_fee end;
$$;

-- Read helper for the checkout page: does the Premium delivery discount apply to these items?
create or replace function public.premium_delivery_applies(p_product_ids uuid[])
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(array_length(p_product_ids, 1), 0) > 0 and not exists (
    select 1 from public.products p where p.id = any (p_product_ids) and not public.is_premium_seller(p.seller_id));
$$;

-- Public "Premium seller" flag for listing pages (no subscription details exposed).
create or replace function public.premium_seller_ids(p_sellers uuid[])
returns setof uuid language sql stable security definer set search_path = public as $$
  select s from unnest(p_sellers) s where public.is_premium_seller(s);
$$;

-- Monthly submission limit per plan.
create or replace function public.enforce_submission_limit()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_plan public.subscription_plans; v_used int;
begin
  v_plan := public.active_plan(new.seller_id);
  if v_plan.id is null or v_plan.monthly_submission_limit is null then return new; end if;
  select count(*) into v_used from public.item_submissions
   where seller_id = new.seller_id and status <> 'cancelled'
     and created_at >= date_trunc('month', now() at time zone 'Africa/Cairo') at time zone 'Africa/Cairo';
  if v_used >= v_plan.monthly_submission_limit then
    raise exception 'monthly limit of % items reached', v_plan.monthly_submission_limit using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists trg_submission_limit on public.item_submissions;
create trigger trg_submission_limit before insert on public.item_submissions
  for each row execute function public.enforce_submission_limit();

-- Premium sellers jump the inspection queues and get a 24h target.
create or replace function public.premium_task_priority()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_seller uuid;
begin
  if new.submission_id is null or new.type not in ('intake', 'authentication', 'quality', 'photography') then return new; end if;
  select seller_id into v_seller from public.item_submissions where id = new.submission_id;
  if public.is_premium_seller(v_seller) then
    new.priority := 1;
    new.due_at := least(coalesce(new.due_at, now() + interval '24 hours'), now() + interval '24 hours');
    if new.type = 'photography' then
      new.notes := concat_ws(' · ', new.notes, 'Premium seller: at least 6 photos incl. detail close-ups');
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_task_premium on public.staff_tasks;
create trigger trg_task_premium before insert on public.staff_tasks
  for each row execute function public.premium_task_priority();

-- Subscription payment: the plan travels in payments.metadata.plan_id. Changing plan
-- (e.g. Standard -> Premium) starts a fresh period now; renewing the same plan extends it.
create or replace function public.activate_subscription(p_payment uuid)
returns void language plpgsql security definer set search_path = public as $$
declare pay public.payments; sub public.seller_subscriptions; plan public.subscription_plans; v_start timestamptz;
  v_plan_id uuid; v_change boolean;
begin
  select * into pay from public.payments where id = p_payment for update;
  if pay.purpose <> 'subscription' then raise exception 'not a subscription payment'; end if;
  if pay.status = 'captured' then return; end if;
  select * into sub from public.seller_subscriptions where id = pay.subscription_id for update;
  v_plan_id := coalesce(nullif(pay.metadata ->> 'plan_id', '')::uuid, sub.plan_id);
  select * into plan from public.subscription_plans where id = v_plan_id;
  v_change := v_plan_id <> sub.plan_id and sub.status = 'active' and sub.current_period_end > now();

  v_start := case when v_change then now() else greatest(now(), coalesce(sub.current_period_end, now())) end;
  update public.seller_subscriptions
     set status = 'active', plan_id = v_plan_id,
         current_period_start = case when v_change or current_period_start is null then now() else current_period_start end,
         current_period_end = v_start + make_interval(months => plan.interval_months)
   where id = sub.id;

  perform public.post_transaction('subscription_payment', pay.user_id, pay.amount, 'subscription', sub.id, 'sub:' || pay.id,
    'Seller membership (' || plan.name || ')', jsonb_build_array(
      case when pay.method = 'wallet'
        then jsonb_build_object('account', 'wallet_available', 'wallet_id', public.ensure_wallet(pay.user_id), 'amount', -pay.amount)
        else jsonb_build_object('account', 'platform:gateway_clearing', 'amount', -pay.amount) end,
      jsonb_build_object('account', 'platform:revenue_subscription', 'amount', pay.amount)));

  update public.payments set status = 'captured', captured_at = now() where id = pay.id;
  insert into public.user_roles (user_id, role) values (pay.user_id, 'seller') on conflict do nothing;
  perform public.notify(pay.user_id, 'subscription_active',
    case when plan.tier = 'premium' then 'Premium membership active' else 'You are now a seller' end,
    'Your ' || plan.name || ' membership is active. Submit your next item!', '/seller/submit');
end $$;

-- ---------------------------------------------------------------------------
-- Pipeline: authentication -> quality & price -> SELLER DECIDES -> photography -> live
-- ---------------------------------------------------------------------------
alter table public.item_submissions
  add column if not exists listing_price bigint check (listing_price is null or listing_price > 0);

create or replace function public.record_quality(
  p_product uuid, p_score numeric, p_grade text, p_summary text, p_material text, p_fit public.fit_type,
  p_color text, p_size_label text, p_recommended_price bigint, p_rationale text,
  p_measurements jsonb, p_defects jsonb default '[]', p_description text default null, p_gender public.gender_target default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.require_role('{quality_inspector}');
  p public.products; v_report uuid; v_key text; v_val text; v_required text[]; d jsonb;
begin
  select * into p from public.products where id = p_product for update;
  if p.id is null or p.status <> 'draft' then raise exception 'product not in inspection'; end if;
  if p.authenticity is distinct from 'authentic' then raise exception 'product must be authenticated first'; end if;

  select measurement_template into v_required from public.categories where id = p.category_id;
  if v_required is not null then
    foreach v_key in array v_required loop
      if not (p_measurements ? v_key) then raise exception 'missing measurement: %', v_key; end if;
    end loop;
  end if;

  update public.quality_reports set is_current = false where product_id = p.id and is_current;
  insert into public.quality_reports (product_id, inspector_id, quality_score, condition_grade, condition_summary,
    material, fit, color, size_label, recommended_price, price_rationale)
  values (p.id, v_uid, p_score, p_grade, p_summary, p_material, p_fit, p_color, p_size_label, p_recommended_price, p_rationale)
  returning id into v_report;

  for v_key, v_val in select * from jsonb_each_text(coalesce(p_measurements, '{}')) loop
    insert into public.product_measurements (product_id, name, value_mm, measured_by)
    values (p.id, v_key, v_val::integer, v_uid)
    on conflict (product_id, name) do update set value_mm = excluded.value_mm, measured_by = excluded.measured_by;
  end loop;

  delete from public.product_defects where product_id = p.id;
  for d in select * from jsonb_array_elements(coalesce(p_defects, '[]')) loop
    insert into public.product_defects (product_id, quality_report_id, location, description, severity)
    values (p.id, v_report, d ->> 'location', d ->> 'description', (d ->> 'severity')::public.defect_severity);
  end loop;

  update public.products
     set quality_score = p_score, condition_grade = p_grade, material = p_material, fit = p_fit, color = p_color,
         size_label = coalesce(p_size_label, size_label), recommended_price = p_recommended_price,
         description = coalesce(p_description, description), gender = coalesce(p_gender, gender)
   where id = p.id;

  perform public.complete_open_tasks(p.id, 'quality');
  if p_score < 2 then
    update public.item_submissions set status = 'rejected_quality', rejection_reason = 'Below minimum quality standard (2.0)'
     where id = p.submission_id;
    update public.products set status = 'withdrawn' where id = p.id;
    perform public.notify(p.seller_id, 'quality_rejected', 'Item below quality standard', p_summary, '/seller/submissions/' || p.submission_id);
  else
    -- the seller now reviews our report and price; photography happens after they accept
    update public.products set status = 'pending_seller_approval' where id = p.id;
    update public.item_submissions set status = 'assessment_ready' where id = p.submission_id;
    perform public.log_product_event(p.id, 'graded', jsonb_build_object('score', p_score, 'grade', p_grade));
    perform public.notify(p.seller_id, 'assessment_ready', 'Your assessment is ready',
      'Review the authentication, grading and recommended price for ' || p.title || '.', '/seller/submissions/' || p.submission_id);
  end if;
  return v_report;
end $$;

-- Internal: put a photographed product on sale using the seller's stored choice.
create or replace function public.publish_product(p_product uuid)
returns void language plpgsql security definer set search_path = public as $$
declare p public.products; s public.item_submissions; v_end timestamptz; v_price bigint;
begin
  select * into p from public.products where id = p_product for update;
  select * into s from public.item_submissions where id = p.submission_id for update;
  if s.chosen_listing_type = 'auction' then
    v_end := now() + make_interval(days => s.auction_duration_days);
    insert into public.auctions (product_id, seller_id, status, start_price, reserve_price, current_price, duration_days,
                                 starts_at, ends_at, original_ends_at)
    values (p.id, p.seller_id, 'live', s.auction_start_price, s.auction_reserve_price, s.auction_start_price,
            s.auction_duration_days, now(), v_end, v_end);
    update public.products set status = 'in_auction', listing_type = 'auction', price = s.auction_start_price, listed_at = now()
     where id = p.id;
    perform public.log_product_event(p.id, 'auction_started', jsonb_build_object('start', s.auction_start_price, 'ends_at', v_end));
  else
    v_price := coalesce(s.listing_price, p.recommended_price);
    update public.products set status = 'listed', listing_type = 'fixed', price = v_price, listed_at = now() where id = p.id;
    perform public.log_product_event(p.id, 'listed', jsonb_build_object('price', v_price, 'type', 'fixed'));
  end if;
  update public.item_submissions set status = 'accepted' where id = s.id;
  perform public.notify(p.seller_id, 'item_live', 'Your item is live',
    p.title || case when s.chosen_listing_type = 'auction' then ' is now in auction.' else ' is now on sale.' end,
    '/seller/submissions/' || s.id);
end $$;

drop function if exists public.seller_decide(uuid, boolean, public.listing_type, smallint, bigint, bigint);
create or replace function public.seller_decide(
  p_submission uuid, p_accept boolean, p_listing_type public.listing_type default 'fixed',
  p_duration_days smallint default null, p_start_price bigint default null, p_reserve_price bigint default null,
  p_price bigint default null
) returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); s public.item_submissions; p public.products; v_photos int;
  v_min bigint := coalesce(public.setting_int('min_listing_price'), 5000);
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
    p_price := coalesce(p_price, p.recommended_price);
    if p_price is null or p_price < v_min then raise exception 'price must be at least % EGP', v_min / 100; end if;
    update public.item_submissions set decided_at = now(), chosen_listing_type = 'fixed', listing_price = p_price,
           auction_duration_days = null, auction_start_price = null, auction_reserve_price = null
     where id = s.id;
  else
    if p_duration_days not in (7, 14, 21, 28) then raise exception 'auction duration must be 1-4 weeks'; end if;
    p_start_price := coalesce(p_start_price, greatest(round(p.recommended_price * 0.5)::bigint, 10000));
    if p_start_price < v_min then raise exception 'price must be at least % EGP', v_min / 100; end if;
    if p_reserve_price is not null and p_reserve_price < p_start_price then raise exception 'reserve must be >= start price'; end if;
    update public.item_submissions set decided_at = now(), chosen_listing_type = 'auction', listing_price = null,
           auction_duration_days = p_duration_days, auction_start_price = p_start_price, auction_reserve_price = p_reserve_price
     where id = s.id;
  end if;
  perform public.log_product_event(p.id, 'seller_accepted', jsonb_build_object('type', p_listing_type));

  -- Already photographed (e.g. relisting after an unsold auction): go live straight away.
  select count(*) into v_photos from public.product_images where product_id = p.id and is_public;
  if p.primary_image_url is not null and v_photos >= 3 then
    perform public.publish_product(p.id);
  else
    update public.products set status = 'draft' where id = p.id;
    update public.item_submissions set status = 'in_photography' where id = s.id;
    perform public.enqueue_task('photography', s.id, p.id);
    perform public.notify(v_uid, 'photography_scheduled', 'Off to the photo studio',
      p.title || ' is being photographed and will go live as soon as the photos are done.', '/seller/submissions/' || s.id);
  end if;
end $$;

create or replace function public.complete_photography(p_product uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.require_role('{photographer}');
  p public.products; s public.item_submissions; v_primary text; v_count int; v_min int;
begin
  select * into p from public.products where id = p_product for update;
  if p.id is null or p.status <> 'draft' then raise exception 'product not in inspection'; end if;
  select * into s from public.item_submissions where id = p.submission_id;
  v_min := greatest(3, coalesce((public.active_plan(p.seller_id)).min_photos, 3));
  select count(*) into v_count from public.product_images where product_id = p.id and is_public;
  if v_count < v_min then raise exception 'at least % public photos are required (have %)', v_min, v_count; end if;
  select url into v_primary from public.product_images where product_id = p.id and is_public and kind = 'gallery'
   order by sort_order, created_at limit 1;

  update public.products set primary_image_url = v_primary where id = p.id;
  perform public.complete_open_tasks(p.id, 'photography');
  perform public.log_product_event(p.id, 'photographed', jsonb_build_object('photos', v_count));

  if s.chosen_listing_type is null then
    -- item that entered photography before the seller decided (pre-0015 pipeline)
    update public.products set status = 'pending_seller_approval' where id = p.id;
    update public.item_submissions set status = 'assessment_ready' where id = s.id;
    perform public.notify(p.seller_id, 'assessment_ready', 'Your assessment is ready',
      'Review the authentication, grading and recommended price for ' || p.title || '.', '/seller/submissions/' || s.id);
  else
    perform public.publish_product(p.id);
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Checkout: per-plan commission and Premium delivery discount
-- ---------------------------------------------------------------------------
create or replace function public.create_checkout_order(p_product_ids uuid[], p_address uuid, p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
  a public.shipping_addresses; z public.delivery_zones; pr record;
  v_order uuid; v_subtotal bigint := 0; v_fee bigint; v_count int := 0; v_delivery bigint; v_sellers uuid[] := '{}';
  v_bps bigint := public.setting_int('buyer_fee_bps');
  v_minutes bigint := public.setting_int('checkout_reservation_minutes');
begin
  if v_uid is null then raise exception 'authentication required'; end if;
  if coalesce(array_length(p_product_ids, 1), 0) = 0 then raise exception 'cart is empty'; end if;
  if coalesce(array_length(p_product_ids, 1), 0) > 10 then raise exception 'max 10 items per order'; end if;
  if exists (select 1 from public.profiles where id = v_uid and status <> 'active') then raise exception 'account not active'; end if;

  select * into a from public.shipping_addresses where id = p_address and user_id = v_uid;
  if a.id is null then raise exception 'address not found'; end if;
  select * into z from public.delivery_zones where id = a.zone_id and is_active;
  if z.id is null then raise exception 'we do not deliver to this area yet'; end if;

  for pr in select * from public.products where id = any (p_product_ids) order by id for update loop
    if pr.status <> 'listed' or pr.listing_type <> 'fixed' then
      raise exception 'item % is no longer available', pr.sku using errcode = 'P0002';
    end if;
    if pr.seller_id = v_uid then raise exception 'you cannot buy your own item'; end if;
    v_subtotal := v_subtotal + pr.price;
    v_count := v_count + 1;
    v_sellers := v_sellers || pr.seller_id;
  end loop;
  if v_count <> array_length(p_product_ids, 1) then raise exception 'some items were not found' using errcode = 'P0002'; end if;

  v_fee := round(v_subtotal * v_bps / 10000.0);
  v_delivery := public.delivery_fee_for(z.fee, v_sellers);
  insert into public.orders (buyer_id, subtotal, platform_fee, delivery_fee, total, shipping_address_id, shipping_snapshot,
                             zone_id, payment_due_at, buyer_note)
  values (v_uid, v_subtotal, v_fee, v_delivery, v_subtotal + v_fee + v_delivery, a.id, to_jsonb(a) || jsonb_build_object('zone', z.name),
          z.id, now() + make_interval(mins => v_minutes::int), p_note)
  returning id into v_order;

  insert into public.order_items (order_id, product_id, seller_id, price, seller_commission, seller_net)
  select v_order, p.id, p.seller_id, p.price, c.amount, p.price - c.amount
    from public.products p
    cross join lateral (select round(p.price * public.commission_bps_for(p.seller_id) / 10000.0)::bigint as amount) c
   where p.id = any (p_product_ids);

  update public.products set status = 'reserved', reserved_by = v_uid,
         reserved_until = now() + make_interval(mins => v_minutes::int)
   where id = any (p_product_ids);
  insert into public.risk_events (user_id, action) values (v_uid, 'checkout');
  return v_order;
end $$;

-- Auction settlement: same as 0008, with per-plan commission and Premium delivery discount
-- (the hold covered the full delivery fee; the unused part is released by capture_hold).
create or replace function public.settle_auction(p_auction uuid)
returns text language plpgsql security definer set search_path = public as $$
declare a public.auctions; w public.auction_bids; p public.products; addr public.shipping_addresses;
  v_fee bigint; v_total bigint; v_order uuid; v_commission bigint; v_delivery bigint; h record;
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
  v_delivery := public.delivery_fee_for(w.delivery_fee, array[a.seller_id]);
  v_total := a.current_price + v_fee + v_delivery;
  v_commission := round(a.current_price * public.commission_bps_for(a.seller_id) / 10000.0);
  select * into addr from public.shipping_addresses where user_id = w.bidder_id and is_default;

  insert into public.orders (buyer_id, source, auction_id, subtotal, platform_fee, delivery_fee, total, prepaid_amount,
                             shipping_address_id, shipping_snapshot, zone_id)
  values (w.bidder_id, 'auction', a.id, a.current_price, v_fee, v_delivery, v_total, v_total,
          addr.id, to_jsonb(addr) || jsonb_build_object('zone', (select name from public.delivery_zones where id = w.zone_id)), w.zone_id)
  returning id into v_order;
  insert into public.order_items (order_id, product_id, seller_id, price, seller_commission, seller_net)
  values (v_order, p.id, a.seller_id, a.current_price, v_commission, a.current_price - v_commission);

  perform public.capture_hold(w.hold_id, v_total);
  perform public.post_transaction('fee', w.bidder_id, v_fee + v_delivery, 'order', v_order, 'auction-fees:' || v_order,
    'Auction buyer fee & delivery', jsonb_build_array(
      jsonb_build_object('account', 'platform:escrow', 'amount', -(v_fee + v_delivery)),
      jsonb_build_object('account', 'platform:revenue_buyer_fee', 'amount', v_fee),
      jsonb_build_object('account', 'platform:revenue_delivery', 'amount', v_delivery)));
  insert into public.payments (user_id, purpose, order_id, amount, method, provider, status, idempotency_key, captured_at)
  values (w.bidder_id, 'order', v_order, v_total, 'wallet', 'wallet', 'captured', 'auction-capture:' || a.id, now());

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

-- ---------------------------------------------------------------------------
-- Cash on delivery
-- ---------------------------------------------------------------------------
alter table public.orders
  add column if not exists payment_method text not null default 'prepaid' check (payment_method in ('prepaid', 'cod')),
  add column if not exists cod_collected_at timestamptz;
alter table public.profiles
  add column if not exists cod_refusals smallint not null default 0;

-- Buyer chooses cash on delivery for a freshly created checkout order.
create or replace function public.place_cod_order(p_order uuid)
returns void language plpgsql security definer set search_path = public as $$
declare o public.orders; me public.profiles;
begin
  select * into o from public.orders where id = p_order and buyer_id = auth.uid() for update;
  if o.id is null then raise exception 'order not found'; end if;
  if o.status <> 'pending_payment' or o.source <> 'checkout' then raise exception 'order is not awaiting payment'; end if;
  if o.payment_due_at < now() then raise exception 'reservation expired'; end if;
  if o.total >= public.setting_int('cod_max_total') then
    raise exception 'cash on delivery is only available for orders under % EGP', public.setting_int('cod_max_total') / 100;
  end if;
  select * into me from public.profiles where id = o.buyer_id;
  if me.cod_refusals >= public.setting_int('cod_max_refusals') then
    raise exception 'cash on delivery is not available for your account';
  end if;

  update public.orders set payment_method = 'cod' where id = o.id;
  insert into public.payments (user_id, purpose, order_id, amount, method, provider, status, idempotency_key)
  values (o.buyer_id, 'order', o.id, o.total, 'cod', 'cod', 'pending', 'cod:' || o.id);
  -- confirmed and reserved for the buyer; money is booked when the courier collects it
  perform public.finalize_paid_order(o.id);
end $$;

-- Courier hands over the parcel. COD orders require the courier to confirm the cash.
drop function if exists public.confirm_delivery(uuid, text, text);
create or replace function public.confirm_delivery(p_order uuid, p_otp text, p_proof_path text default null,
                                                   p_cash_collected boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.require_role('{delivery}'); s public.shipments; o public.orders;
begin
  select * into s from public.shipments where order_id = p_order for update;
  if s.status <> 'out_for_delivery' then raise exception 'shipment not out for delivery'; end if;
  if s.delivery_otp_hash is null or extensions.crypt(p_otp, s.delivery_otp_hash) <> s.delivery_otp_hash then
    raise exception 'invalid delivery code';
  end if;
  select * into o from public.orders where id = p_order for update;
  if o.payment_method = 'cod' then
    if not p_cash_collected then raise exception 'confirm that you collected the cash'; end if;
    perform public.post_transaction('order_payment', o.buyer_id, o.total, 'order', o.id, 'cod:' || o.id, 'Cash on delivery ' || o.code,
      jsonb_build_array(
        jsonb_build_object('account', 'platform:cash_clearing', 'amount', -o.total),
        jsonb_build_object('account', 'platform:escrow', 'amount', o.subtotal),
        jsonb_build_object('account', 'platform:revenue_buyer_fee', 'amount', o.platform_fee),
        jsonb_build_object('account', 'platform:revenue_delivery', 'amount', o.delivery_fee),
        jsonb_build_object('account', 'platform:promotions', 'amount', -o.discount)));
    update public.payments set status = 'captured', captured_at = now(), metadata = metadata || jsonb_build_object('collected_by', v_uid)
     where order_id = o.id and method = 'cod' and status = 'pending';
  end if;

  update public.shipments set status = 'delivered', delivered_at = now(), proof_photo_path = p_proof_path where id = s.id;
  update public.orders set status = 'delivered', delivered_at = now(),
         cod_collected_at = case when payment_method = 'cod' then now() end,
         return_window_ends_at = now() + make_interval(hours => public.setting_int('return_window_hours')::int)
   where id = p_order returning * into o;
  update public.products p set status = 'delivered' from public.order_items oi
   where oi.order_id = p_order and oi.product_id = p.id and not oi.is_cancelled;
  update public.staff_tasks set status = 'done', completed_at = now() where order_id = p_order and type = 'delivery' and status <> 'done';
  perform public.notify(o.buyer_id, 'delivered', 'Delivered', 'Enjoy your purchase! You have 72 hours to report an issue.', '/account/orders/' || o.id);
end $$;

-- Internal: cancel an unpaid COD order and put its items back on sale.
create or replace function public.cancel_cod_order_internal(p_order uuid, p_reason text, p_refused boolean)
returns void language plpgsql security definer set search_path = public as $$
declare o public.orders; it record; v_refusals int;
begin
  select * into o from public.orders where id = p_order for update;
  update public.orders set status = 'cancelled', cancelled_at = now(), cancel_reason = p_reason where id = o.id;
  update public.order_items set is_cancelled = true where order_id = o.id;
  update public.payments set status = 'cancelled', failure_reason = p_reason where order_id = o.id and method = 'cod' and status = 'pending';
  update public.shipments set status = case when status = 'out_for_delivery' then 'returned' else 'failed' end::public.shipment_status,
         delivery_otp_hash = null, failure_reason = p_reason where order_id = o.id;
  update public.staff_tasks set status = 'cancelled', completed_at = now()
   where order_id = o.id and type in ('packing', 'delivery') and status in ('queued', 'in_progress');

  for it in select oi.product_id, oi.seller_id, p.title from public.order_items oi join public.products p on p.id = oi.product_id
             where oi.order_id = o.id loop
    update public.products set status = 'listed', sold_at = null, reserved_by = null, reserved_until = null where id = it.product_id;
    insert into public.inventory_movements (product_id, movement, actor_id) values (it.product_id, 'returned', auth.uid());
    perform public.log_product_event(it.product_id, 'relisted', jsonb_build_object('reason', p_reason), false);
    perform public.notify(it.seller_id, 'sale_cancelled', 'Sale cancelled',
      'The buyer did not pay for ' || it.title || '. It is back on sale.', '/seller/listings');
  end loop;

  if p_refused then
    update public.profiles set cod_refusals = cod_refusals + 1 where id = o.buyer_id returning cod_refusals into v_refusals;
    insert into public.risk_events (user_id, action) values (o.buyer_id, 'cod_refused');
    if v_refusals >= public.setting_int('cod_max_refusals') then
      insert into public.fraud_flags (user_id, entity_type, entity_id, rule, severity, score, details)
      values (o.buyer_id, 'order', o.id, 'cod_refusals', 'medium', 40, jsonb_build_object('refusals', v_refusals));
    end if;
    perform public.notify(o.buyer_id, 'order_refused', 'Order cancelled',
      'Order ' || o.code || ' was cancelled because payment was refused on delivery.'
      || case when v_refusals >= public.setting_int('cod_max_refusals')
              then ' Cash on delivery is no longer available on your account; you can still pay by card or wallet.' else '' end,
      '/account/orders/' || o.id);
  else
    perform public.notify(o.buyer_id, 'order_cancelled', 'Order cancelled', 'Order ' || o.code || ' was cancelled.', '/account/orders/' || o.id);
  end if;
end $$;

-- Courier: the buyer refused to pay / take the parcel at the door.
create or replace function public.report_cod_refused(p_order uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.require_role('{delivery}'); o public.orders;
begin
  select * into o from public.orders where id = p_order for update;
  if o.id is null then raise exception 'order not found'; end if;
  if o.payment_method <> 'cod' or o.status <> 'out_for_delivery' then raise exception 'only cash orders out for delivery can be refused'; end if;
  perform public.cancel_cod_order_internal(o.id, 'refused_on_delivery' || coalesce(': ' || nullif(trim(p_reason), ''), ''), true);
end $$;

-- Buyer cancels their own cash order before it leaves the studio.
create or replace function public.cancel_my_cod_order(p_order uuid)
returns void language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_order and buyer_id = auth.uid() for update;
  if o.id is null then raise exception 'order not found'; end if;
  if o.payment_method <> 'cod' or o.status not in ('paid', 'preparing') then
    raise exception 'this order can no longer be cancelled';
  end if;
  perform public.cancel_cod_order_internal(o.id, 'cancelled_by_buyer', false);
end $$;

-- No refunds of cash that was never collected.
create or replace function public.guard_cod_refund()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.orders where id = new.order_id and payment_method = 'cod' and cod_collected_at is null) then
    raise exception 'cash has not been collected for this order';
  end if;
  return new;
end $$;
drop trigger if exists trg_refund_cod_guard on public.refunds;
create trigger trg_refund_cod_guard before insert on public.refunds
  for each row execute function public.guard_cod_refund();

-- Buyer starts checkout again: release their own unpaid checkout orders first so the
-- items they reserved can be ordered again (a late card payment is refunded to the wallet).
create or replace function public.release_my_pending_orders()
returns integer language plpgsql security definer set search_path = public as $$
declare o record; n int := 0;
begin
  for o in select id from public.orders where buyer_id = auth.uid() and status = 'pending_payment' and source = 'checkout'
           for update loop
    update public.orders set status = 'cancelled', cancelled_at = now(), cancel_reason = 'replaced_by_new_checkout' where id = o.id;
    update public.order_items set is_cancelled = true where order_id = o.id;
    update public.products p set status = 'listed', reserved_by = null, reserved_until = null
      from public.order_items oi where oi.order_id = o.id and oi.product_id = p.id and p.status = 'reserved';
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------------------
-- Function privileges
-- ---------------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'public.publish_product(uuid)',
    'public.cancel_cod_order_internal(uuid, text, boolean)',
    'public.active_plan(uuid)',
    'public.commission_bps_for(uuid)',
    'public.delivery_fee_for(bigint, uuid[])'
  ] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
  foreach f in array array[
    'public.seller_decide(uuid, boolean, public.listing_type, smallint, bigint, bigint, bigint)',
    'public.confirm_delivery(uuid, text, text, boolean)',
    'public.place_cod_order(uuid)',
    'public.report_cod_refused(uuid, text)',
    'public.cancel_my_cod_order(uuid)',
    'public.release_my_pending_orders()'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
  foreach f in array array[
    'public.premium_delivery_applies(uuid[])',
    'public.premium_seller_ids(uuid[])',
    'public.is_premium_seller(uuid)'
  ] loop
    execute format('grant execute on function %s to anon, authenticated, service_role', f);
  end loop;
end $$;
