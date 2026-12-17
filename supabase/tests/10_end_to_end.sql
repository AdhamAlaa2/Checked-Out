-- =============================================================================
-- End-to-end workflow test. Runs against a freshly migrated database:
--   npm run db:verify     (vanilla Postgres + supabase/tests/00_supabase_stubs.sql)
-- Every step runs as the acting user (role authenticated + JWT sub) so RLS
-- and function grants are exercised exactly as in production.
-- =============================================================================
\set ON_ERROR_STOP 1
\set QUIET 1

-- Actors ----------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@test.eg',  '{"full_name":"Admin"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'seller@test.eg', '{"full_name":"Sara Seller"}'),
  ('00000000-0000-0000-0000-0000000000b1', 'buyer1@test.eg', '{"full_name":"Omar Buyer"}'),
  ('00000000-0000-0000-0000-0000000000b2', 'buyer2@test.eg', '{"full_name":"Nour Buyer"}'),
  ('00000000-0000-0000-0000-0000000000c1', 'staff@test.eg',  '{"full_name":"Staff Member"}');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-0000-0000-00000000000a', 'admin'),
  ('00000000-0000-0000-0000-0000000000c1', 'warehouse'),
  ('00000000-0000-0000-0000-0000000000c1', 'authenticator'),
  ('00000000-0000-0000-0000-0000000000c1', 'quality_inspector'),
  ('00000000-0000-0000-0000-0000000000c1', 'photographer'),
  ('00000000-0000-0000-0000-0000000000c1', 'delivery'),
  ('00000000-0000-0000-0000-0000000000c1', 'finance');
update public.profiles set kyc_status = 'verified' where id = '00000000-0000-0000-0000-0000000000a1';

-- Buyers: address + wallet top-up via "gateway" (service role path)
insert into public.shipping_addresses (user_id, recipient_name, phone, zone_id, district, street, is_default)
select u, 'Buyer', '+201000000000', (select id from public.delivery_zones where code = 'sheikh_zayed'), 'District 5', 'Street 1', true
from unnest(array['00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b2']::uuid[]) u;

insert into public.payments (id, user_id, purpose, amount, provider, idempotency_key) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b1', 'wallet_topup', 1000000, 'mock', 'k1'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000b2', 'wallet_topup', 1000000, 'mock', 'k2');
select public.credit_wallet_topup('10000000-0000-0000-0000-000000000001');
select public.credit_wallet_topup('10000000-0000-0000-0000-000000000001');  -- idempotent replay
select public.credit_wallet_topup('10000000-0000-0000-0000-000000000002');

-- 1) Seller subscription ($5 -> 250 EGP) -------------------------------------
insert into public.seller_subscriptions (id, user_id, plan_id)
select '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', id from public.subscription_plans where code = 'seller_monthly';
insert into public.payments (id, user_id, purpose, subscription_id, amount, provider, idempotency_key)
values ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000a1', 'subscription',
        '20000000-0000-0000-0000-000000000001', 25000, 'mock', 'k3');
select public.activate_subscription('10000000-0000-0000-0000-000000000003');

-- helper to act as a user
create or replace function pg_temp.act(p uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p::text, false);
end $$;

-- 2) Seller submits two items (RLS insert policy requires active subscription)
select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
set role authenticated;
insert into public.item_submissions (id, seller_id, category_id, brand_id, title, size_label)
select '30000000-0000-0000-0000-000000000001', auth.uid(), c.id, b.id, 'Nike Oversized Tee', 'L'
from public.categories c, public.brands b where c.slug = 'men-t-shirts' and b.slug = 'nike';
insert into public.item_submissions (id, seller_id, category_id, brand_id, title, size_label)
select '30000000-0000-0000-0000-000000000002', auth.uid(), c.id, b.id, 'Air Jordan 1 High', '43'
from public.categories c, public.brands b where c.slug = 'sneakers' and b.slug = 'jordan';
reset role;

-- A buyer without subscription must be rejected by RLS
select pg_temp.act('00000000-0000-0000-0000-0000000000b1');
set role authenticated;
do $$ begin
  insert into public.item_submissions (seller_id, title) values (auth.uid(), 'Should fail');
  raise exception 'RLS allowed a non-subscriber to submit';
exception when insufficient_privilege then null; end $$;
-- ...and must not be able to call internal money functions
do $$ begin
  perform public.credit_wallet_topup('10000000-0000-0000-0000-000000000001');
  raise exception 'buyer could call an internal function';
exception when insufficient_privilege then null; end $$;
reset role;

-- 3) Staff pipeline ----------------------------------------------------------
select pg_temp.act('00000000-0000-0000-0000-0000000000c1');
set role authenticated;
select public.receive_submission('30000000-0000-0000-0000-000000000001', 'WH1-A-01') as p1 \gset
select public.receive_submission('30000000-0000-0000-0000-000000000002', 'WH1-LUX-01') as p2 \gset

select public.record_authentication(:'p1', 'authentic', true, 95::smallint, '{tags,stitching}');
select public.record_authentication(:'p2', 'authentic', true, 90::smallint, '{tags,stitching,uv}');

select public.record_quality(:'p1', 4.5, 'excellent', 'Barely worn', '100% Cotton', 'oversized', 'Black', 'L', 80000,
  'Comparable sales', '{"chest":570,"length":740,"shoulder":560,"sleeve":230}',
  '[{"location":"hem","description":"tiny pull","severity":"minor"}]');
select public.record_quality(:'p2', 4.0, 'very_good', 'Light creasing', 'Leather', 'not_applicable', 'Red', '43', 900000,
  'Market', '{"insole_length":280,"width":105}');

reset role;

-- quality done -> the seller decides BEFORE photography
do $$ begin
  assert (select count(*) from public.item_submissions where status = 'assessment_ready') = 2, 'assessment after quality';
  assert (select count(*) from public.staff_tasks where type = 'photography') = 0, 'no photography before the decision';
end $$;

-- 4) Seller decisions: item 1 fixed price, item 2 two-week auction -----------
select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
set role authenticated;
do $$ begin
  perform public.seller_decide('30000000-0000-0000-0000-000000000001', true, 'fixed', p_price => 100);
  raise exception 'price below minimum accepted';
exception when raise_exception then
  if sqlerrm = 'price below minimum accepted' then raise; end if;
end $$;
select public.seller_decide('30000000-0000-0000-0000-000000000001', true, 'fixed');
select public.seller_decide('30000000-0000-0000-0000-000000000002', true, 'auction', 14::smallint, 500000, 600000);
reset role;

do $$ begin
  assert (select status from public.item_submissions where id = '30000000-0000-0000-0000-000000000001') = 'in_photography';
  assert (select count(*) from public.auctions) = 0, 'auction opens only after photography';
end $$;

-- photography publishes with the seller's choice
select pg_temp.act('00000000-0000-0000-0000-0000000000c1');
set role authenticated;
insert into public.product_images (product_id, storage_path, url, sort_order)
select p, 'x/' || p || '/' || g, 'https://cdn.test/' || p || '/' || g || '.jpg', g
from unnest(array[:'p1', :'p2']::uuid[]) p, generate_series(1, 4) g;
select public.complete_photography(:'p1');
select public.complete_photography(:'p2');
reset role;

do $$ begin
  assert (select status from public.products where submission_id = '30000000-0000-0000-0000-000000000001') = 'listed';
  assert (select price from public.products where submission_id = '30000000-0000-0000-0000-000000000001') = 80000;
  assert (select status from public.item_submissions where id = '30000000-0000-0000-0000-000000000001') = 'accepted';
  assert (select count(*) from public.auctions where status = 'live') = 1;
end $$;

-- 5) Fixed-price checkout paid from wallet ------------------------------------
select pg_temp.act('00000000-0000-0000-0000-0000000000b1');
set role authenticated;
select public.create_checkout_order(array[:'p1']::uuid[],
  (select id from public.shipping_addresses where user_id = auth.uid())) as o1 \gset
select public.pay_order_with_wallet(:'o1');
-- buyer2 cannot buy the same (now sold) item
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000b2');
set role authenticated;
do $$ begin
  perform public.create_checkout_order(array[(select id from public.products where submission_id = '30000000-0000-0000-0000-000000000001')],
    (select id from public.shipping_addresses where user_id = auth.uid()));
  raise exception 'double sell allowed';
exception when sqlstate 'P0002' then null; end $$;
reset role;

do $$ declare o public.orders; begin
  select * into o from public.orders where source = 'checkout';
  assert o.status = 'paid', 'order should be paid';
  assert o.subtotal = 80000 and o.platform_fee = 4000 and o.delivery_fee = 6000 and o.total = 90000, 'fee math';
  assert (select available_balance from public.wallets where user_id = '00000000-0000-0000-0000-0000000000b1') = 910000;
end $$;

-- 6) Fulfilment --------------------------------------------------------------
select pg_temp.act('00000000-0000-0000-0000-0000000000c1');
set role authenticated;
select public.mark_packed(:'o1');
select public.dispatch_shipment(:'o1') as otp \gset
do $$ begin
  perform public.confirm_delivery((select id from public.orders where source = 'checkout'), 'xxxx');
  raise exception 'wrong OTP accepted';
exception when raise_exception then
  if sqlerrm = 'wrong OTP accepted' then raise; end if;
end $$;
select public.confirm_delivery(:'o1', :'otp');
reset role;

update public.orders set return_window_ends_at = now() - interval '1 minute' where id = :'o1';
select public.complete_due_orders();
do $$ begin
  assert (select status from public.orders where source = 'checkout') = 'completed';
  -- seller gets 800 - 10% commission = 720 EGP
  assert (select available_balance from public.wallets where user_id = '00000000-0000-0000-0000-0000000000a1') = 72000;
end $$;

-- 7) Auction: proxy bidding, holds, anti-sniping, settlement ------------------
select id as a1 from public.auctions where status = 'live' \gset

select pg_temp.act('00000000-0000-0000-0000-0000000000b1');
set role authenticated;
select public.place_bid(:'a1', 550000);                -- opens at start 5,000; max 5,500
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000b2');
set role authenticated;
select public.place_bid(:'a1', 540000);                -- loses to buyer1's proxy
reset role;

do $$ declare a public.auctions; begin
  select * into a from public.auctions where status = 'live';
  assert a.leading_bidder_id = '00000000-0000-0000-0000-0000000000b1', 'proxy should defend';
  assert a.current_price = 550000, 'price = min(leader max, challenger max + increment) (' || a.current_price || ')';
  -- buyer2 is outbid so has no hold
  assert (select held_balance from public.wallets where user_id = '00000000-0000-0000-0000-0000000000b2') = 0;
end $$;

-- late bid (inside the 5-minute window) extends the auction
update public.auctions set ends_at = now() + interval '1 minute' where id = :'a1';
select pg_temp.act('00000000-0000-0000-0000-0000000000b2');
set role authenticated;
select public.place_bid(:'a1', 620000);                -- takes the lead at 5,500 + 250 = 5,750
reset role;

do $$ declare a public.auctions; begin
  select * into a from public.auctions where status = 'live';
  assert a.leading_bidder_id = '00000000-0000-0000-0000-0000000000b2';
  assert a.current_price = 575000, 'new price ' || a.current_price;
  assert a.extension_count = 1 and a.ends_at > now() + interval '4 minutes', 'anti-sniping extension';
  -- old leader released
  assert (select held_balance from public.wallets where user_id = '00000000-0000-0000-0000-0000000000b1') = 0;
end $$;

-- insufficient funds for a large max bid
select pg_temp.act('00000000-0000-0000-0000-0000000000b1');
set role authenticated;
do $$ begin
  perform public.place_bid((select id from public.auctions where status = 'live'), 5000000);
  raise exception 'bid above wallet balance accepted';
exception when sqlstate 'P0001' then
  if sqlerrm <> 'insufficient wallet balance' then raise; end if;
end $$;
-- buyer1 comes back above the 6,000 EGP reserve: 6,200 + 250 = 6,450
select public.place_bid((select id from public.auctions where status = 'live'), 700000);
-- seller cannot bid on own auction
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
set role authenticated;
do $$ begin
  perform public.place_bid((select id from public.auctions where status = 'live'), 700000);
  raise exception 'seller bid accepted';
exception when raise_exception then
  if sqlerrm = 'seller bid accepted' then raise; end if;
end $$;
reset role;

update public.auctions set starts_at = now() - interval '14 days', ends_at = now() - interval '1 second' where id = :'a1';
select public.run_scheduled_jobs();

do $$ declare a public.auctions; o public.orders; begin
  select * into a from public.auctions where id is not null;
  assert a.status = 'settled' and a.winner_id = '00000000-0000-0000-0000-0000000000b1', 'settled to buyer1: ' || a.status;
  select * into o from public.orders where source = 'auction';
  assert o.status = 'paid' and o.subtotal = 645000 and o.platform_fee = 32250 and o.delivery_fee = 6000, 'auction order math';
  -- winner charged exactly the total; loser fully refunded
  assert (select available_balance from public.wallets where user_id = '00000000-0000-0000-0000-0000000000b1') = 910000 - o.total;
  assert (select available_balance from public.wallets where user_id = '00000000-0000-0000-0000-0000000000b2') = 1000000;
  assert (select sum(held_balance) from public.wallets) = 0, 'no held funds remain';
  assert (select count(*) from public.wallet_holds where status = 'active') = 0;
end $$;

-- 8) Refund (partial, to wallet) and payout -----------------------------------
select pg_temp.act('00000000-0000-0000-0000-0000000000c1');
set role authenticated;
select public.issue_refund((select id from public.orders where source = 'auction'), 20000, 'wallet', 'Undisclosed scuff');
reset role;

select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
set role authenticated;
select public.request_payout(50000, 'instapay', 'seller@instapay') as po \gset
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000c1');
set role authenticated;
select public.settle_payout(:'po', true, 'IPN-123');
reset role;

-- 9) Global ledger invariants -------------------------------------------------
do $$ declare v bigint; begin
  select coalesce(sum(amount), 0) into v from public.ledger_entries;
  assert v = 0, 'ledger does not balance: ' || v;
  -- cached wallet balances equal ledger sums
  assert not exists (
    select 1 from public.wallets w
    where w.available_balance <> coalesce((select sum(amount) from public.ledger_entries e where e.wallet_id = w.id and e.account = 'wallet_available'), 0)
       or w.held_balance <> coalesce((select sum(amount) from public.ledger_entries e where e.wallet_id = w.id and e.account = 'wallet_held'), 0)
  ), 'wallet cache drift';
  assert (select available_balance from public.wallets where user_id = '00000000-0000-0000-0000-0000000000a1') = 22000;
end $$;

-- 10) Phone verification: only a number confirmed in auth.users reaches the profile
update auth.users set phone = '201099999999', phone_confirmed_at = now() where id = '00000000-0000-0000-0000-0000000000b2';
select pg_temp.act('00000000-0000-0000-0000-0000000000b2');
set role authenticated;
select public.sync_verified_phone();
reset role;
do $$ begin
  assert (select phone from public.profiles where id = '00000000-0000-0000-0000-0000000000b2') = '+201099999999';
  assert (select phone_verified_at from public.profiles where id = '00000000-0000-0000-0000-0000000000b2') is not null;
end $$;
-- an unverified number is refused
select pg_temp.act('00000000-0000-0000-0000-0000000000b1');
set role authenticated;
do $$ begin
  perform public.sync_verified_phone();
  raise exception 'unverified phone accepted';
exception when raise_exception then
  if sqlerrm = 'unverified phone accepted' then raise; end if;
end $$;
reset role;

-- 11) Seller-set price, cash on delivery, refused delivery, Premium plan ------
select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
set role authenticated;
insert into public.item_submissions (id, seller_id, category_id, brand_id, title, size_label)
select '30000000-0000-0000-0000-000000000003', auth.uid(), c.id, b.id, 'Levis 501', '32'
from public.categories c, public.brands b where c.slug = 'men-jeans' and b.slug = 'levis';
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000c1');
set role authenticated;
select public.receive_submission('30000000-0000-0000-0000-000000000003', 'WH1-A-02') as p3 \gset
select public.record_authentication(:'p3', 'authentic', true, 92::smallint, '{tags,stitching}');
select public.record_quality(:'p3', 4.0, 'very_good', 'Soft wash', 'Denim', 'regular', 'Blue', '32', 100000,
  'Comparable sales', '{"waist":410,"inseam":810,"rise":280,"thigh":300,"leg_opening":200}');
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
set role authenticated;
select public.seller_decide('30000000-0000-0000-0000-000000000003', true, 'fixed', p_price => 120000);
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000c1');
set role authenticated;
insert into public.product_images (product_id, storage_path, url, sort_order)
select :'p3', 'x/' || g, 'https://cdn.test/p3/' || g || '.jpg', g from generate_series(1, 3) g;
select public.complete_photography(:'p3');
reset role;
do $$ begin
  assert (select price from public.products where submission_id = '30000000-0000-0000-0000-000000000003') = 120000, 'seller price used';
  assert (select recommended_price from public.products where submission_id = '30000000-0000-0000-0000-000000000003') = 100000;
end $$;

-- COD over the limit is refused
update public.platform_settings set value = '100000' where key = 'cod_max_total';
select pg_temp.act('00000000-0000-0000-0000-0000000000b2');
set role authenticated;
select public.create_checkout_order(array[:'p3']::uuid[], (select id from public.shipping_addresses where user_id = auth.uid())) as o3 \gset
do $$ begin
  perform public.place_cod_order((select id from public.orders where status = 'pending_payment' and buyer_id = auth.uid()));
  raise exception 'COD above limit accepted';
exception when raise_exception then
  if sqlerrm = 'COD above limit accepted' then raise; end if;
end $$;
reset role;
update public.platform_settings set value = '150000' where key = 'cod_max_total';

-- COD order, then the buyer refuses at the door: item back on sale, strike recorded
select pg_temp.act('00000000-0000-0000-0000-0000000000b2');
set role authenticated;
select public.place_cod_order(:'o3');
reset role;
do $$ begin
  assert (select status from public.orders where payment_method = 'cod') = 'paid';
  assert not exists (select 1 from public.transactions where idempotency_key like 'cod:%'), 'no money booked before cash is collected';
end $$;
select pg_temp.act('00000000-0000-0000-0000-0000000000c1');
set role authenticated;
do $$ begin
  perform public.issue_refund((select id from public.orders where payment_method = 'cod'), 1000, 'wallet', 'test');
  raise exception 'refund of uncollected cash accepted';
exception when raise_exception then
  if sqlerrm = 'refund of uncollected cash accepted' then raise; end if;
end $$;
select public.mark_packed(:'o3');
select public.dispatch_shipment(:'o3') as otp3 \gset
select public.report_cod_refused(:'o3', 'Buyer changed mind');
reset role;
do $$ begin
  assert (select status from public.orders where cancel_reason like 'refused_on_delivery%') = 'cancelled';
  assert (select status from public.products where submission_id = '30000000-0000-0000-0000-000000000003') = 'listed', 'relisted after refusal';
  assert (select cod_refusals from public.profiles where id = '00000000-0000-0000-0000-0000000000b2') = 1;
end $$;

-- Seller upgrades to Premium: new period, 8% commission, half-price delivery
insert into public.payments (id, user_id, purpose, subscription_id, amount, provider, idempotency_key, metadata)
select '10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000a1', 'subscription',
       '20000000-0000-0000-0000-000000000001', price, 'mock', 'k4', jsonb_build_object('plan_id', id)
from public.subscription_plans where code = 'seller_premium';
select public.activate_subscription('10000000-0000-0000-0000-000000000004');
do $$ begin
  assert public.is_premium_seller('00000000-0000-0000-0000-0000000000a1'), 'premium after upgrade';
end $$;

-- second COD attempt: courier must confirm the cash; ledger books it on delivery
select pg_temp.act('00000000-0000-0000-0000-0000000000b2');
set role authenticated;
select public.create_checkout_order(array[:'p3']::uuid[], (select id from public.shipping_addresses where user_id = auth.uid())) as o4 \gset
select public.place_cod_order(:'o4');
reset role;
do $$ declare o public.orders; begin
  select * into o from public.orders where payment_method = 'cod' and status = 'paid';
  assert o.delivery_fee = 3000, 'premium: half delivery (' || o.delivery_fee || ')';
  assert o.total = 120000 + 6000 + 3000, 'cod total';
  assert (select seller_commission from public.order_items where order_id = o.id) = 9600, 'premium commission 8%';
end $$;
select pg_temp.act('00000000-0000-0000-0000-0000000000c1');
set role authenticated;
select public.mark_packed(:'o4');
select public.dispatch_shipment(:'o4') as otp4 \gset
select set_config('my.otp', :'otp4', false);
do $$ begin
  perform public.confirm_delivery((select id from public.orders where payment_method = 'cod' and status = 'out_for_delivery'),
    current_setting('my.otp'), null, false);
  raise exception 'COD delivered without cash';
exception when raise_exception then
  if sqlerrm = 'COD delivered without cash' then raise; end if;
  if sqlerrm <> 'confirm that you collected the cash' then raise; end if;
end $$;
select public.confirm_delivery(:'o4', :'otp4', null, true);
reset role;
do $$ declare v bigint; begin
  assert (select status from public.orders where payment_method = 'cod' and cod_collected_at is not null) = 'delivered';
  assert (select sum(amount) from public.ledger_entries where account = 'platform:cash_clearing') = -129000, 'cash booked';
  select coalesce(sum(amount), 0) into v from public.ledger_entries;
  assert v = 0, 'ledger does not balance after COD: ' || v;
end $$;

-- Monthly submission limit
update public.subscription_plans set monthly_submission_limit = 3 where code = 'seller_premium';
select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
set role authenticated;
do $$ begin
  insert into public.item_submissions (seller_id, title) values (auth.uid(), 'Fourth item');
  raise exception 'monthly limit not enforced';
exception when raise_exception then
  if sqlerrm = 'monthly limit not enforced' then raise; end if;
end $$;
reset role;
update public.subscription_plans set monthly_submission_limit = 100 where code = 'seller_premium';


\echo 'END-TO-END OK'
select account, sum(amount) / 100.0 as egp from public.ledger_entries group by account order by account;
