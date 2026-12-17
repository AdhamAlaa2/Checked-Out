-- =============================================================================
-- 0009: Row Level Security, column privileges, function execution grants
-- Principle: clients READ through RLS; every WRITE that changes money or a
-- workflow state goes through a SECURITY DEFINER function that checks roles.
-- =============================================================================

-- Enable RLS on every table in public.
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Reference data (public read, admin write)
-- ---------------------------------------------------------------------------
create policy roles_read on public.roles for select using (true);
create policy brands_read on public.brands for select using (is_active or public.is_staff());
create policy brands_admin on public.brands for all using (public.is_admin()) with check (public.is_admin());
create policy categories_read on public.categories for select using (is_active or public.is_staff());
create policy categories_admin on public.categories for all using (public.is_admin()) with check (public.is_admin());
create policy zones_read on public.delivery_zones for select using (is_active or public.is_staff());
create policy zones_admin on public.delivery_zones for all using (public.is_admin()) with check (public.is_admin());
create policy plans_read on public.subscription_plans for select using (is_active or public.is_admin());
create policy plans_admin on public.subscription_plans for all using (public.is_admin()) with check (public.is_admin());
create policy settings_read on public.platform_settings for select using (true);
create policy settings_admin on public.platform_settings for update using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Identity
-- ---------------------------------------------------------------------------
create policy profiles_self_read on public.profiles for select using (id = auth.uid() or public.is_staff());
create policy profiles_self_update on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_admin_update on public.profiles for update using (public.is_admin()) with check (public.is_admin());

-- Users may only edit presentation fields on their own profile.
revoke update on public.profiles from authenticated, anon;
grant update (full_name, display_name, avatar_url, bio, city, preferred_locale, onboarded_at, last_seen_at)
  on public.profiles to authenticated;

create policy user_roles_read on public.user_roles for select using (user_id = auth.uid() or public.is_staff());
create policy user_roles_admin on public.user_roles for all using (public.is_admin()) with check (public.is_admin());

create policy kyc_own_read on public.identity_verifications for select
  using (user_id = auth.uid() or public.has_any_role('{admin,support}'));
create policy kyc_own_insert on public.identity_verifications for insert
  with check (user_id = auth.uid() and status = 'pending');
create policy kyc_admin_update on public.identity_verifications for update using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Catalog
-- ---------------------------------------------------------------------------
create policy submissions_read on public.item_submissions for select using (seller_id = auth.uid() or public.is_staff());
create policy submissions_insert on public.item_submissions for insert
  with check (seller_id = auth.uid() and status = 'submitted' and public.has_active_subscription(auth.uid()));
create policy submissions_seller_edit on public.item_submissions for update
  using (seller_id = auth.uid() and status = 'submitted') with check (seller_id = auth.uid() and status = 'submitted');
revoke update on public.item_submissions from authenticated, anon;
grant update (title, seller_description, size_label, expected_price, claimed_brand, brand_id, category_id,
              handover_method, pickup_address_id, pickup_scheduled_for, purchase_proof_path, seller_photo_paths)
  on public.item_submissions to authenticated;

create policy products_read on public.products for select using (
  status in ('listed', 'in_auction', 'reserved', 'sold', 'delivered') or seller_id = auth.uid() or public.is_staff()
);
create policy products_admin on public.products for update using (public.is_admin()) with check (public.is_admin());

create policy measurements_read on public.product_measurements for select
  using (exists (select 1 from public.products p where p.id = product_id));
create policy defects_read on public.product_defects for select
  using (exists (select 1 from public.products p where p.id = product_id));
create policy auth_reports_read on public.authentication_reports for select
  using (is_current and exists (select 1 from public.products p where p.id = product_id) or public.is_staff());
create policy quality_reports_read on public.quality_reports for select
  using (is_current and exists (select 1 from public.products p where p.id = product_id) or public.is_staff());
create policy events_read on public.product_events for select
  using ((is_public and exists (select 1 from public.products p where p.id = product_id)) or public.is_staff());

create policy images_read on public.product_images for select using (
  (is_public and exists (select 1 from public.products p where p.id = product_id)) or public.is_staff()
);
create policy images_staff_write on public.product_images for insert
  with check (public.has_any_role('{photographer,quality_inspector,authenticator,admin}'));
create policy images_staff_update on public.product_images for update
  using (public.has_any_role('{photographer,admin}')) with check (public.has_any_role('{photographer,admin}'));
create policy images_staff_delete on public.product_images for delete using (public.has_any_role('{photographer,admin}'));

create policy wishlist_own on public.wishlists for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy cart_own on public.cart_items for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Commerce
-- ---------------------------------------------------------------------------
create policy addresses_own on public.shipping_addresses for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy addresses_staff on public.shipping_addresses for select using (public.has_any_role('{admin,support,delivery,warehouse}'));

create policy orders_read on public.orders for select
  using (buyer_id = auth.uid() or public.has_any_role('{admin,support,finance,warehouse,delivery}'));
create policy order_items_read on public.order_items for select using (
  seller_id = auth.uid()
  or exists (select 1 from public.orders o where o.id = order_id and o.buyer_id = auth.uid())
  or public.has_any_role('{admin,support,finance,warehouse,delivery}')
);
create policy shipments_read on public.shipments for select using (
  exists (select 1 from public.orders o where o.id = order_id and o.buyer_id = auth.uid())
  or public.has_any_role('{admin,support,warehouse,delivery}')
);

-- Seller-facing sales view: no buyer PII.
create view public.seller_sales as
  select oi.id, oi.order_id, o.code as order_code, oi.product_id, p.title, p.sku, p.primary_image_url,
         oi.price, oi.seller_commission, oi.seller_net, oi.escrow_released_at, o.status as order_status,
         o.source, o.paid_at, o.delivered_at, o.completed_at, oi.created_at
  from public.order_items oi
  join public.orders o on o.id = oi.order_id
  join public.products p on p.id = oi.product_id
  where oi.seller_id = auth.uid() and not oi.is_cancelled;

-- ---------------------------------------------------------------------------
-- Money
-- ---------------------------------------------------------------------------
create policy subs_own on public.seller_subscriptions for select using (user_id = auth.uid() or public.has_any_role('{admin,finance}'));
create policy payments_own on public.payments for select using (user_id = auth.uid() or public.has_any_role('{admin,finance}'));
create policy webhooks_finance on public.payment_webhook_events for select using (public.has_any_role('{admin,finance}'));
create policy wallets_own on public.wallets for select using (user_id = auth.uid() or public.has_any_role('{admin,finance,support}'));
create policy txn_own on public.transactions for select using (user_id = auth.uid() or public.has_any_role('{admin,finance}'));
create policy ledger_finance on public.ledger_entries for select using (
  public.has_any_role('{admin,finance}')
  or exists (select 1 from public.wallets w where w.id = wallet_id and w.user_id = auth.uid())
);
create policy holds_own on public.wallet_holds for select using (user_id = auth.uid() or public.has_any_role('{admin,finance}'));
create policy refunds_own on public.refunds for select using (user_id = auth.uid() or public.has_any_role('{admin,finance,support}'));
create policy payouts_own on public.payout_requests for select using (seller_id = auth.uid() or public.has_any_role('{admin,finance}'));

-- ---------------------------------------------------------------------------
-- Auctions
-- ---------------------------------------------------------------------------
create policy auctions_read on public.auctions for select using (status <> 'cancelled' or seller_id = auth.uid() or public.is_staff());
create policy bids_own on public.auction_bids for select using (bidder_id = auth.uid() or public.has_any_role('{admin,support}'));

-- ---------------------------------------------------------------------------
-- Ops
-- ---------------------------------------------------------------------------
create policy notifications_own on public.notifications for select using (user_id = auth.uid());
create policy notifications_mark_read on public.notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke update on public.notifications from authenticated, anon;
grant update (read_at) on public.notifications to authenticated;

create policy tickets_own on public.support_tickets for select using (user_id = auth.uid() or public.has_any_role('{admin,support}'));
create policy tickets_create on public.support_tickets for insert with check (user_id = auth.uid() and status = 'open' and assigned_to is null);
create policy tickets_support on public.support_tickets for update
  using (public.has_any_role('{admin,support}')) with check (public.has_any_role('{admin,support}'));

create policy ticket_msgs_read on public.ticket_messages for select using (
  public.has_any_role('{admin,support}')
  or (not is_internal and exists (select 1 from public.support_tickets t where t.id = ticket_id and t.user_id = auth.uid()))
);
create policy ticket_msgs_write on public.ticket_messages for insert with check (
  author_id = auth.uid() and (
    public.has_any_role('{admin,support}')
    or (not is_internal and exists (select 1 from public.support_tickets t where t.id = ticket_id and t.user_id = auth.uid()))
  )
);

create policy tasks_staff_read on public.staff_tasks for select using (public.is_staff());
create policy tasks_staff_update on public.staff_tasks for update
  using (public.is_admin() or assigned_to = auth.uid()) with check (public.is_staff());
create policy tasks_admin_insert on public.staff_tasks for insert with check (public.is_admin());

create policy inventory_loc_staff on public.inventory_locations for select using (public.is_staff());
create policy inventory_loc_admin on public.inventory_locations for all
  using (public.has_any_role('{admin,warehouse}')) with check (public.has_any_role('{admin,warehouse}'));
create policy inventory_mv_staff on public.inventory_movements for select using (public.is_staff());
create policy inventory_mv_insert on public.inventory_movements for insert
  with check (public.has_any_role('{admin,warehouse,photographer}') and actor_id = auth.uid());

create policy fraud_admin on public.fraud_flags for select using (public.is_admin());
create policy fraud_admin_update on public.fraud_flags for update using (public.is_admin()) with check (public.is_admin());
create policy risk_admin on public.risk_events for select using (public.is_admin());
create policy audit_admin on public.audit_logs for select using (public.is_admin());

create policy reviews_read on public.seller_reviews for select using (true);
create policy reviews_insert on public.seller_reviews for insert with check (
  buyer_id = auth.uid() and exists (
    select 1 from public.orders o join public.order_items oi on oi.order_id = o.id
    where o.id = order_id and o.buyer_id = auth.uid() and o.status = 'completed' and oi.seller_id = seller_reviews.seller_id)
);

-- ---------------------------------------------------------------------------
-- Function execution: internal money/workflow primitives are NOT callable by
-- clients. Only the service role (webhooks, cron) may invoke them.
-- ---------------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'public.post_transaction(public.txn_type, uuid, bigint, text, uuid, text, text, jsonb)',
    'public.place_hold(uuid, bigint, uuid, text)',
    'public.release_hold(uuid)',
    'public.capture_hold(uuid, bigint)',
    'public.credit_wallet_topup(uuid)',
    'public.activate_subscription(uuid)',
    'public.confirm_order_payment(uuid)',
    'public.book_order_payment(uuid, jsonb, text)',
    'public.finalize_paid_order(uuid)',
    'public.expire_unpaid_orders()',
    'public.complete_due_orders()',
    'public.complete_provider_refund(uuid, text, boolean)',
    'public.settle_auction(uuid)',
    'public.run_auction_jobs()',
    'public.run_scheduled_jobs()',
    'public.notify(uuid, text, text, text, text, jsonb)',
    'public.ensure_wallet(uuid)',
    'public.log_product_event(uuid, text, jsonb, boolean)',
    'public.enqueue_task(public.staff_task_type, uuid, uuid, uuid, smallint)',
    'public.complete_open_tasks(uuid, public.staff_task_type)'
  ] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- Anonymous visitors can only call read helpers; everything else requires login.
do $$
declare f text;
begin
  foreach f in array array[
    'public.receive_submission(uuid, text)',
    'public.record_authentication(uuid, public.authenticity_result, boolean, smallint, text[], text, text, uuid)',
    'public.record_quality(uuid, numeric, text, text, text, public.fit_type, text, text, bigint, text, jsonb, jsonb, text, public.gender_target)',
    'public.complete_photography(uuid)',
    'public.seller_decide(uuid, boolean, public.listing_type, smallint, bigint, bigint)',
    'public.create_checkout_order(uuid[], uuid, text)',
    'public.pay_order_with_wallet(uuid)',
    'public.mark_packed(uuid)',
    'public.dispatch_shipment(uuid, uuid)',
    'public.confirm_delivery(uuid, text, text)',
    'public.report_delivery_failure(uuid, text)',
    'public.issue_refund(uuid, bigint, public.refund_destination, text, boolean)',
    'public.place_bid(uuid, bigint, text, inet)',
    'public.cancel_auction(uuid, text)',
    'public.request_payout(bigint, public.payout_method, text, text)',
    'public.settle_payout(uuid, boolean, text, text)',
    'public.claim_next_task(public.staff_task_type)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;

-- Realtime: stream auction price changes and notifications to clients.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.auctions, public.notifications;
  end if;
end $$;
