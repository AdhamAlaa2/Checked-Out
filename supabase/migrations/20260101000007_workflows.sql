-- =============================================================================
-- 0007: workflows — intake, inspection pipeline, checkout, fulfilment, refunds
-- All state transitions go through these SECURITY DEFINER functions, which
-- check the caller's role themselves. Clients never UPDATE status columns.
-- =============================================================================

create or replace function public.require_role(p_roles public.app_role[])
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'authentication required' using errcode = '28000'; end if;
  if not public.has_any_role(p_roles || '{admin}'::public.app_role[], v_uid) then
    raise exception 'forbidden: requires one of %', p_roles using errcode = '42501';
  end if;
  return v_uid;
end $$;

create or replace function public.log_product_event(p_product uuid, p_type text, p_data jsonb default '{}', p_public boolean default true)
returns void language sql security definer set search_path = public as $$
  insert into public.product_events (product_id, event_type, actor_id, data, is_public)
  values (p_product, p_type, auth.uid(), coalesce(p_data, '{}'), p_public);
$$;

create or replace function public.enqueue_task(p_type public.staff_task_type, p_submission uuid, p_product uuid,
                                               p_order uuid default null, p_priority smallint default 3)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  insert into public.staff_tasks (type, submission_id, product_id, order_id, priority, due_at)
  values (p_type, p_submission, p_product, p_order, p_priority, now() + interval '48 hours')
  on conflict do nothing
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.complete_open_tasks(p_product uuid, p_type public.staff_task_type)
returns void language sql security definer set search_path = public as $$
  update public.staff_tasks set status = 'done', completed_at = now(),
         assigned_to = coalesce(assigned_to, auth.uid())
   where product_id = p_product and type = p_type and status in ('queued', 'in_progress');
$$;

-- Staff pulls the next task of a type (FIFO by priority) without collisions.
create or replace function public.claim_next_task(p_type public.staff_task_type)
returns public.staff_tasks language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.require_role(case p_type
    when 'authentication' then '{authenticator}'::public.app_role[]
    when 'quality'        then '{quality_inspector}'::public.app_role[]
    when 'photography'    then '{photographer}'::public.app_role[]
    when 'delivery'       then '{delivery}'::public.app_role[]
    when 'support'        then '{support}'::public.app_role[]
    else '{warehouse}'::public.app_role[] end);
  t public.staff_tasks;
begin
  select * into t from public.staff_tasks
   where type = p_type and status = 'queued' and (assigned_to is null or assigned_to = v_uid)
   order by priority, created_at
   for update skip locked limit 1;
  if t.id is null then return null; end if;
  update public.staff_tasks set status = 'in_progress', assigned_to = v_uid, started_at = now()
   where id = t.id returning * into t;
  return t;
end $$;

-- ---------------------------------------------------------------------------
-- Seller submission -> intake task
-- ---------------------------------------------------------------------------
create or replace function public.on_submission_created()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.staff_tasks (type, submission_id, priority, due_at)
  values ('intake', new.id, 3, now() + interval '72 hours');
  return new;
end $$;
create trigger trg_submission_created after insert on public.item_submissions
  for each row execute function public.on_submission_created();

-- Warehouse receives the physical item: product is created in draft.
create or replace function public.receive_submission(p_submission uuid, p_location_code text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.require_role('{warehouse}');
  s public.item_submissions; v_product uuid; v_loc uuid;
begin
  select * into s from public.item_submissions where id = p_submission for update;
  if s.id is null then raise exception 'submission not found'; end if;
  if s.status not in ('submitted', 'awaiting_dropoff') then raise exception 'submission already received (%).', s.status; end if;

  if p_location_code is not null then
    insert into public.inventory_locations (code) values (p_location_code)
    on conflict (code) do update set code = excluded.code returning id into v_loc;
  end if;

  insert into public.products (submission_id, seller_id, brand_id, category_id, title, slug, size_label, status, location_id)
  values (s.id, s.seller_id, s.brand_id, s.category_id, s.title,
          regexp_replace(lower(s.title), '[^a-z0-9]+', '-', 'g') || '-' || lower(substr(s.code, 5)),
          s.size_label, 'draft', v_loc)
  returning id into v_product;

  update public.item_submissions
     set status = 'in_authentication', received_at = now(), received_by = v_uid, storage_location = p_location_code
   where id = s.id;

  insert into public.inventory_movements (product_id, to_location, movement, actor_id) values (v_product, v_loc, 'intake', v_uid);
  update public.staff_tasks set status = 'done', completed_at = now(), assigned_to = coalesce(assigned_to, v_uid)
   where submission_id = s.id and type = 'intake' and status in ('queued', 'in_progress');
  perform public.enqueue_task('authentication', s.id, v_product, null,
    case when exists (select 1 from public.brands b where b.id = s.brand_id and b.requires_expert_auth) then 2::smallint else 3::smallint end);
  perform public.log_product_event(v_product, 'received', jsonb_build_object('submission', s.code));
  perform public.notify(s.seller_id, 'item_received', 'We received your item',
    s.title || ' arrived at our studio and is queued for authentication.', '/seller/submissions/' || s.id);
  return v_product;
end $$;

-- ---------------------------------------------------------------------------
-- Authentication
-- ---------------------------------------------------------------------------
create or replace function public.record_authentication(
  p_product uuid, p_result public.authenticity_result, p_brand_verified boolean, p_confidence smallint,
  p_methods text[], p_serial text default null, p_notes text default null, p_brand uuid default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.require_role('{authenticator}');
  p public.products; v_report uuid; v_prior_fakes int;
begin
  select * into p from public.products where id = p_product for update;
  if p.id is null then raise exception 'product not found'; end if;
  if p.status <> 'draft' then raise exception 'product is not in inspection'; end if;
  if p_result = 'authentic' and (p_confidence < 80 or not p_brand_verified) then
    raise exception 'authentic verdict requires brand verification and confidence >= 80';
  end if;

  update public.authentication_reports set is_current = false where product_id = p.id and is_current;
  insert into public.authentication_reports (product_id, authenticator_id, result, brand_verified, confidence, methods, serial_number, notes)
  values (p.id, v_uid, p_result, p_brand_verified, p_confidence, coalesce(p_methods, '{}'), p_serial, p_notes)
  returning id into v_report;

  update public.products set authenticity = p_result, brand_id = coalesce(p_brand, brand_id) where id = p.id;
  perform public.complete_open_tasks(p.id, 'authentication');

  if p_result = 'authentic' then
    update public.item_submissions set status = 'in_quality' where id = p.submission_id;
    perform public.enqueue_task('quality', p.submission_id, p.id);
    perform public.log_product_event(p.id, 'authenticated', jsonb_build_object('confidence', p_confidence, 'methods', p_methods));
  elsif p_result = 'counterfeit' then
    update public.item_submissions set status = 'rejected_counterfeit', rejection_reason = 'Failed authentication'
     where id = p.submission_id;
    update public.products set status = 'withdrawn' where id = p.id;
    perform public.log_product_event(p.id, 'authentication_failed', '{}', false);
    perform public.notify(p.seller_id, 'authentication_failed', 'Item failed authentication',
      'Our specialists could not verify this item. It will be returned to you.', '/seller/submissions/' || p.submission_id);
    select count(*) into v_prior_fakes from public.authentication_reports ar join public.products pr on pr.id = ar.product_id
     where pr.seller_id = p.seller_id and ar.result = 'counterfeit';
    insert into public.fraud_flags (user_id, entity_type, entity_id, rule, severity, score, details)
    values (p.seller_id, 'submission', p.submission_id, 'counterfeit_submission',
            case when v_prior_fakes >= 2 then 'critical'::public.fraud_severity else 'medium'::public.fraud_severity end,
            least(100, 30 * v_prior_fakes), jsonb_build_object('product', p.id, 'count', v_prior_fakes));
  else -- inconclusive: escalate to a second authenticator
    perform public.enqueue_task('authentication', p.submission_id, p.id, null, 1::smallint);
  end if;
  return v_report;
end $$;

-- ---------------------------------------------------------------------------
-- Quality inspection (grading, measurements, defects, pricing)
-- p_measurements: {"chest": 570, "length": 740}
-- p_defects: [{"location":"hem","description":"small pull","severity":"minor"}]
-- ---------------------------------------------------------------------------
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
    update public.item_submissions set status = 'in_photography' where id = p.submission_id;
    perform public.enqueue_task('photography', p.submission_id, p.id);
    perform public.log_product_event(p.id, 'graded', jsonb_build_object('score', p_score, 'grade', p_grade));
  end if;
  return v_report;
end $$;

-- Photographer finishes: product goes to the seller for approval.
create or replace function public.complete_photography(p_product uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.require_role('{photographer}');
  p public.products; v_primary text; v_count int;
begin
  select * into p from public.products where id = p_product for update;
  if p.id is null or p.status <> 'draft' then raise exception 'product not in inspection'; end if;
  select count(*) into v_count from public.product_images where product_id = p.id and is_public;
  if v_count < 3 then raise exception 'at least 3 public photos are required (have %)', v_count; end if;
  select url into v_primary from public.product_images where product_id = p.id and is_public and kind = 'gallery'
   order by sort_order, created_at limit 1;

  update public.products set status = 'pending_seller_approval', primary_image_url = v_primary where id = p.id;
  update public.item_submissions set status = 'assessment_ready' where id = p.submission_id;
  perform public.complete_open_tasks(p.id, 'photography');
  perform public.log_product_event(p.id, 'photographed', jsonb_build_object('photos', v_count));
  perform public.notify(p.seller_id, 'assessment_ready', 'Your assessment is ready',
    'Review the authentication, grading and recommended price for ' || p.title || '.', '/seller/submissions/' || p.submission_id);
end $$;

-- ---------------------------------------------------------------------------
-- Checkout (fixed-price)
-- ---------------------------------------------------------------------------
create or replace function public.create_checkout_order(p_product_ids uuid[], p_address uuid, p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
  a public.shipping_addresses; z public.delivery_zones; pr record;
  v_order uuid; v_subtotal bigint := 0; v_fee bigint; v_count int := 0;
  v_bps bigint := public.setting_int('buyer_fee_bps');
  v_commission_bps bigint := public.setting_int('seller_commission_bps');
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

  -- lock in id order to avoid deadlocks between concurrent checkouts
  for pr in select * from public.products where id = any (p_product_ids) order by id for update loop
    if pr.status <> 'listed' or pr.listing_type <> 'fixed' then
      raise exception 'item % is no longer available', pr.sku using errcode = 'P0002';
    end if;
    if pr.seller_id = v_uid then raise exception 'you cannot buy your own item'; end if;
    v_subtotal := v_subtotal + pr.price;
    v_count := v_count + 1;
  end loop;
  if v_count <> array_length(p_product_ids, 1) then raise exception 'some items were not found' using errcode = 'P0002'; end if;

  v_fee := round(v_subtotal * v_bps / 10000.0);
  insert into public.orders (buyer_id, subtotal, platform_fee, delivery_fee, total, shipping_address_id, shipping_snapshot,
                             zone_id, payment_due_at, buyer_note)
  values (v_uid, v_subtotal, v_fee, z.fee, v_subtotal + v_fee + z.fee, a.id, to_jsonb(a) || jsonb_build_object('zone', z.name),
          z.id, now() + make_interval(mins => v_minutes::int), p_note)
  returning id into v_order;

  insert into public.order_items (order_id, product_id, seller_id, price, seller_commission, seller_net)
  select v_order, p.id, p.seller_id, p.price, round(p.price * v_commission_bps / 10000.0),
         p.price - round(p.price * v_commission_bps / 10000.0)
    from public.products p where p.id = any (p_product_ids);

  update public.products set status = 'reserved', reserved_by = v_uid,
         reserved_until = now() + make_interval(mins => v_minutes::int)
   where id = any (p_product_ids);
  insert into public.risk_events (user_id, action) values (v_uid, 'checkout');
  return v_order;
end $$;

-- Internal: book the ledger for the amount due on an order and fulfil it.
create or replace function public.book_order_payment(p_order uuid, p_source jsonb, p_key text)
returns void language plpgsql security definer set search_path = public as $$
declare o public.orders; v_due bigint; v_item_part bigint;
begin
  select * into o from public.orders where id = p_order for update;
  if o.status <> 'pending_payment' then return; end if;
  v_due := o.total - o.prepaid_amount;
  v_item_part := greatest(o.subtotal - o.prepaid_amount, 0);

  perform public.post_transaction('order_payment', o.buyer_id, v_due, 'order', o.id, p_key, 'Order ' || o.code,
    jsonb_build_array(
      p_source || jsonb_build_object('amount', -v_due),
      jsonb_build_object('account', 'platform:escrow', 'amount', v_item_part),
      jsonb_build_object('account', 'platform:revenue_buyer_fee', 'amount', o.platform_fee),
      jsonb_build_object('account', 'platform:revenue_delivery', 'amount', o.delivery_fee),
      jsonb_build_object('account', 'platform:promotions', 'amount', -o.discount)));

  perform public.finalize_paid_order(o.id);
end $$;

create or replace function public.finalize_paid_order(p_order uuid)
returns void language plpgsql security definer set search_path = public as $$
declare o public.orders; it record;
begin
  update public.orders set status = 'paid', paid_at = now() where id = p_order returning * into o;
  update public.products p set status = 'sold', sold_at = now(), reserved_until = null
    from public.order_items oi where oi.order_id = o.id and oi.product_id = p.id and not oi.is_cancelled;
  insert into public.shipments (order_id, zone_id) values (o.id, o.zone_id) on conflict (order_id) do nothing;
  perform public.enqueue_task('packing', null, null, o.id, 2::smallint);
  delete from public.cart_items c using public.order_items oi where oi.order_id = o.id and c.product_id = oi.product_id;

  for it in select oi.*, p.title from public.order_items oi join public.products p on p.id = oi.product_id where oi.order_id = o.id loop
    perform public.log_product_event(it.product_id, 'sold', '{}');
    perform public.notify(it.seller_id, 'item_sold', 'Your item sold!', it.title || ' has been sold.', '/seller/sales');
  end loop;
  perform public.notify(o.buyer_id, 'order_paid', 'Order confirmed', 'Order ' || o.code || ' is being prepared.', '/account/orders/' || o.id);
end $$;

create or replace function public.pay_order_with_wallet(p_order uuid)
returns void language plpgsql security definer set search_path = public as $$
declare o public.orders; v_wallet uuid;
begin
  select * into o from public.orders where id = p_order and buyer_id = auth.uid() for update;
  if o.id is null then raise exception 'order not found'; end if;
  if o.status <> 'pending_payment' then raise exception 'order is not awaiting payment'; end if;
  if o.payment_due_at < now() then raise exception 'reservation expired'; end if;
  v_wallet := public.ensure_wallet(o.buyer_id);
  insert into public.payments (user_id, purpose, order_id, amount, method, provider, status, idempotency_key, captured_at)
  values (o.buyer_id, 'order', o.id, o.total - o.prepaid_amount, 'wallet', 'wallet', 'captured', 'wallet-order:' || o.id, now());
  perform public.book_order_payment(o.id, jsonb_build_object('account', 'wallet_available', 'wallet_id', v_wallet), 'order-pay:' || o.id);
end $$;

-- Gateway webhook confirmed an order payment (service role).
create or replace function public.confirm_order_payment(p_payment uuid)
returns void language plpgsql security definer set search_path = public as $$
declare pay public.payments; o public.orders;
begin
  select * into pay from public.payments where id = p_payment for update;
  if pay.purpose not in ('order', 'auction_delivery') then raise exception 'not an order payment'; end if;
  if pay.status = 'captured' then return; end if;
  update public.payments set status = 'captured', captured_at = now() where id = pay.id;
  select * into o from public.orders where id = pay.order_id;
  if o.status = 'pending_payment' then
    perform public.book_order_payment(o.id, jsonb_build_object('account', 'platform:gateway_clearing'), 'order-pay:' || o.id);
  else
    -- paid after the order expired/cancelled: money is in, refund it to the wallet automatically
    perform public.post_transaction('refund', pay.user_id, pay.amount, 'payment', pay.id, 'late-pay-refund:' || pay.id,
      'Late payment returned to wallet', jsonb_build_array(
        jsonb_build_object('account', 'platform:gateway_clearing', 'amount', -pay.amount),
        jsonb_build_object('account', 'wallet_available', 'wallet_id', public.ensure_wallet(pay.user_id), 'amount', pay.amount)));
    perform public.notify(pay.user_id, 'refund', 'Payment returned to wallet',
      'Your reservation had expired, so we credited your wallet.', '/account/wallet');
  end if;
end $$;

-- Cron: release reservations of unpaid orders.
create or replace function public.expire_unpaid_orders()
returns integer language plpgsql security definer set search_path = public as $$
declare o record; n int := 0;
begin
  for o in select id from public.orders where status = 'pending_payment' and source = 'checkout' and payment_due_at < now()
           for update skip locked loop
    update public.orders set status = 'cancelled', cancelled_at = now(), cancel_reason = 'payment_timeout' where id = o.id;
    update public.order_items set is_cancelled = true where order_id = o.id;
    update public.products p set status = 'listed', reserved_by = null, reserved_until = null
      from public.order_items oi where oi.order_id = o.id and oi.product_id = p.id and p.status = 'reserved';
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------------------
-- Fulfilment
-- ---------------------------------------------------------------------------
create or replace function public.mark_packed(p_order uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.require_role('{warehouse}');
begin
  update public.orders set status = 'preparing' where id = p_order and status = 'paid';
  if not found then raise exception 'order not in paid state'; end if;
  update public.shipments set packed_by = v_uid, packed_at = now(), status = 'pending' where order_id = p_order;
  insert into public.inventory_movements (product_id, movement, actor_id)
    select product_id, 'packed', v_uid from public.order_items where order_id = p_order and not is_cancelled;
  update public.staff_tasks set status = 'done', completed_at = now() where order_id = p_order and type = 'packing' and status <> 'done';
  insert into public.staff_tasks (type, order_id, priority) values ('delivery', p_order, 2);
end $$;

-- Courier picks up; returns the plaintext OTP ONCE so it can be sent to the buyer by SMS.
create or replace function public.dispatch_shipment(p_order uuid, p_courier uuid default null)
returns text language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.require_role('{delivery,warehouse}'); v_otp text; o public.orders;
begin
  v_otp := lpad((floor(random() * 10000))::int::text, 4, '0');
  update public.shipments set courier_id = coalesce(p_courier, v_uid), status = 'out_for_delivery', picked_up_at = now(),
         delivery_otp_hash = extensions.crypt(v_otp, extensions.gen_salt('bf')), attempts = attempts + 1
   where order_id = p_order and status in ('pending', 'assigned', 'failed');
  if not found then raise exception 'shipment not ready'; end if;
  update public.orders set status = 'out_for_delivery' where id = p_order returning * into o;
  insert into public.inventory_movements (product_id, movement, actor_id)
    select product_id, 'dispatched', v_uid from public.order_items where order_id = p_order and not is_cancelled;
  perform public.notify(o.buyer_id, 'out_for_delivery', 'Your order is on its way',
    'Share code ' || v_otp || ' with the courier on delivery.', '/account/orders/' || o.id);
  return v_otp;
end $$;

create or replace function public.confirm_delivery(p_order uuid, p_otp text, p_proof_path text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.require_role('{delivery}'); s public.shipments; o public.orders;
begin
  select * into s from public.shipments where order_id = p_order for update;
  if s.status <> 'out_for_delivery' then raise exception 'shipment not out for delivery'; end if;
  if s.delivery_otp_hash is null or extensions.crypt(p_otp, s.delivery_otp_hash) <> s.delivery_otp_hash then
    raise exception 'invalid delivery code';
  end if;
  update public.shipments set status = 'delivered', delivered_at = now(), proof_photo_path = p_proof_path where id = s.id;
  update public.orders set status = 'delivered', delivered_at = now(),
         return_window_ends_at = now() + make_interval(hours => public.setting_int('return_window_hours')::int)
   where id = p_order returning * into o;
  update public.products p set status = 'delivered' from public.order_items oi
   where oi.order_id = p_order and oi.product_id = p.id and not oi.is_cancelled;
  update public.staff_tasks set status = 'done', completed_at = now() where order_id = p_order and type = 'delivery' and status <> 'done';
  perform public.notify(o.buyer_id, 'delivered', 'Delivered', 'Enjoy your purchase! You have 72 hours to report an issue.', '/account/orders/' || o.id);
end $$;

create or replace function public.report_delivery_failure(p_order uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.require_role('{delivery}');
begin
  update public.shipments set status = 'failed', failure_reason = p_reason, delivery_otp_hash = null where order_id = p_order;
  update public.orders set status = 'preparing' where id = p_order;
  insert into public.staff_tasks (type, order_id, priority, notes) values ('delivery', p_order, 1, 'Re-attempt: ' || p_reason);
end $$;

-- Cron: after the return window, release escrow to sellers (minus commission).
create or replace function public.complete_due_orders()
returns integer language plpgsql security definer set search_path = public as $$
declare o record; it record; n int := 0;
begin
  for o in select * from public.orders where status = 'delivered' and return_window_ends_at < now()
             and not exists (select 1 from public.support_tickets t where t.order_id = orders.id and t.status not in ('resolved', 'closed'))
           for update skip locked loop
    for it in select * from public.order_items where order_id = o.id and not is_cancelled and escrow_released_at is null loop
      perform public.post_transaction('escrow_release', it.seller_id, it.seller_net, 'order', o.id, 'escrow:' || it.id,
        'Sale proceeds', jsonb_build_array(
          jsonb_build_object('account', 'platform:escrow', 'amount', -it.price),
          jsonb_build_object('account', 'wallet_available', 'wallet_id', public.ensure_wallet(it.seller_id), 'amount', it.seller_net),
          jsonb_build_object('account', 'platform:revenue_commission', 'amount', it.seller_commission)));
      update public.order_items set escrow_released_at = now() where id = it.id;
      update public.profiles set seller_sales_count = seller_sales_count + 1 where id = it.seller_id;
      perform public.notify(it.seller_id, 'funds_available', 'Funds available',
        'Proceeds from order ' || o.code || ' are now in your wallet.', '/seller/payouts');
    end loop;
    update public.orders set status = 'completed', completed_at = now() where id = o.id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------------------
-- Refunds (finance/admin/support). Wallet refunds complete instantly;
-- original-method refunds go to 'processing' until the provider confirms.
-- ---------------------------------------------------------------------------
create or replace function public.issue_refund(p_order uuid, p_amount bigint, p_destination public.refund_destination, p_reason text,
                                               p_full boolean default false)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.require_role('{finance,support}');
  o public.orders; pay public.payments; v_id uuid; v_txn uuid; v_amount bigint; v_entries jsonb; v_dest jsonb;
  v_already bigint;
begin
  select * into o from public.orders where id = p_order for update;
  if o.id is null then raise exception 'order not found'; end if;
  if o.status in ('pending_payment', 'cancelled', 'refunded', 'completed') then
    raise exception 'order in state % cannot be refunded here', o.status;
  end if;
  select coalesce(sum(amount), 0) into v_already from public.refunds where order_id = o.id and status not in ('rejected', 'failed');
  v_amount := case when p_full then o.total - v_already else p_amount end;
  if v_amount <= 0 or v_already + v_amount > o.total then raise exception 'refund exceeds order total'; end if;
  if not p_full and v_amount > o.subtotal then raise exception 'partial refunds are limited to the item subtotal'; end if;

  select * into pay from public.payments where order_id = o.id and status in ('captured', 'partially_refunded')
   order by created_at desc limit 1;
  if p_destination = 'original_method' and (pay.id is null or pay.method = 'wallet') then
    p_destination := 'wallet';
  end if;

  insert into public.refunds (order_id, payment_id, user_id, amount, destination, reason, status, requested_by, approved_by)
  values (o.id, pay.id, o.buyer_id, v_amount, p_destination, p_reason,
          case when p_destination = 'wallet' then 'completed' else 'processing' end::public.refund_status, v_uid, v_uid)
  returning id into v_id;

  v_dest := case when p_destination = 'wallet'
    then jsonb_build_object('account', 'wallet_available', 'wallet_id', public.ensure_wallet(o.buyer_id), 'amount', v_amount)
    else jsonb_build_object('account', 'platform:gateway_clearing', 'amount', v_amount) end;

  if p_full then
    -- earlier partial refunds already came out of escrow, so only the remainder is reversed
    v_entries := jsonb_build_array(
      jsonb_build_object('account', 'platform:escrow', 'amount', -(o.subtotal - v_already)),
      jsonb_build_object('account', 'platform:revenue_buyer_fee', 'amount', -o.platform_fee),
      jsonb_build_object('account', 'platform:revenue_delivery', 'amount', -o.delivery_fee),
      jsonb_build_object('account', 'platform:promotions', 'amount', o.discount),
      v_dest);
  else
    v_entries := jsonb_build_array(jsonb_build_object('account', 'platform:escrow', 'amount', -v_amount), v_dest);
  end if;

  v_txn := public.post_transaction('refund', o.buyer_id, v_amount, 'refund', v_id, 'refund:' || v_id, p_reason, v_entries);
  update public.refunds set transaction_id = v_txn, processed_at = case when p_destination = 'wallet' then now() end where id = v_id;

  if pay.id is not null and p_destination = 'original_method' then
    update public.payments set refunded_amount = refunded_amount + v_amount,
           status = case when refunded_amount + v_amount >= amount then 'refunded' else 'partially_refunded' end::public.payment_status
     where id = pay.id;
  end if;

  if p_full then
    update public.orders set status = 'refunded' where id = o.id;
    update public.order_items set is_cancelled = true where order_id = o.id;
    update public.products p set status = 'returned' from public.order_items oi where oi.order_id = o.id and oi.product_id = p.id;
  end if;
  perform public.notify(o.buyer_id, 'refund', 'Refund issued',
    'We refunded ' || (v_amount / 100.0)::numeric(12,2) || ' EGP for order ' || o.code || '.', '/account/orders/' || o.id);
  return v_id;
end $$;

-- Payment provider confirmed an original-method refund.
create or replace function public.complete_provider_refund(p_refund uuid, p_provider_refund_id text, p_success boolean)
returns void language plpgsql security definer set search_path = public as $$
declare r public.refunds;
begin
  select * into r from public.refunds where id = p_refund for update;
  if r.status <> 'processing' then return; end if;
  if p_success then
    update public.refunds set status = 'completed', provider_refund_id = p_provider_refund_id, processed_at = now() where id = r.id;
  else
    -- provider refused: fall back to wallet so the customer is never left out of pocket
    perform public.post_transaction('refund', r.user_id, r.amount, 'refund', r.id, 'refund-fallback:' || r.id,
      'Refund fallback to wallet', jsonb_build_array(
        jsonb_build_object('account', 'platform:gateway_clearing', 'amount', -r.amount),
        jsonb_build_object('account', 'wallet_available', 'wallet_id', public.ensure_wallet(r.user_id), 'amount', r.amount)));
    update public.refunds set status = 'completed', destination = 'wallet', failure_reason = 'provider refund failed; credited wallet',
           processed_at = now() where id = r.id;
  end if;
end $$;
