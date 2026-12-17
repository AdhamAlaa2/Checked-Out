-- =============================================================================
-- 1. Items stay on sale for 90 days (platform setting listing_days). An item
--    still unsold after that is taken off sale and goes back to the seller.
-- 2. Seller rating, earned from what we see: it goes up with every clean sale
--    and down with every fake or wrongly described item (a "problem").
-- =============================================================================

insert into public.platform_settings (key, value) values ('listing_days', '90')
on conflict (key) do nothing;

-- 1. Sale limit ---------------------------------------------------------------
-- Set once, the first time the item goes on sale. Relisting (for example after
-- an unsold auction) does not restart the clock.
alter table public.products add column sale_ends_at timestamptz;

update public.products
   set sale_ends_at = coalesce(listed_at, now()) + make_interval(days => public.setting_int('listing_days')::int)
 where status in ('listed', 'in_auction', 'reserved') and sale_ends_at is null;

create or replace function public.set_sale_end()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.status in ('listed', 'in_auction') and new.sale_ends_at is null then
    new.sale_ends_at := now() + make_interval(days => public.setting_int('listing_days')::int);
  end if;
  return new;
end $$;

create trigger products_set_sale_end before insert or update of status on public.products
  for each row execute function public.set_sale_end();

-- Fixed-price items only: an item in a running auction or in someone's checkout
-- is left alone; if it comes back to 'listed' after its time is up, the next
-- run takes it off sale.
create or replace function public.expire_old_listings()
returns integer language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select * from public.products
            where status = 'listed' and sale_ends_at < now()
            for update skip locked loop
    update public.products set status = 'withdrawn' where id = r.id;
    if r.submission_id is not null then
      update public.item_submissions
         set status = 'return_requested',
             rejection_reason = 'Not sold within ' || public.setting_int('listing_days') || ' days'
       where id = r.submission_id;
    end if;
    perform public.log_product_event(r.id, 'listing_expired', '{}', false);
    perform public.notify(r.seller_id, 'listing_expired', 'Your item is coming back',
      r.title || ' did not sell within ' || public.setting_int('listing_days') || ' days. We will contact you to arrange its return.',
      coalesce('/seller/submissions/' || r.submission_id, '/seller'));
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.run_scheduled_jobs()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  v := public.run_auction_jobs();
  v := v || jsonb_build_object('expired_orders', public.expire_unpaid_orders(),
                               'completed_orders', public.complete_due_orders(),
                               'expired_listings', public.expire_old_listings());
  update public.seller_subscriptions set status = 'expired'
   where status in ('active', 'past_due') and current_period_end < now() - interval '3 days';
  update public.seller_subscriptions set status = 'past_due'
   where status = 'active' and current_period_end < now();
  return v;
end $$;

-- 2. Seller rating ------------------------------------------------------------
create table public.seller_problems (
  id         uuid primary key default gen_random_uuid(),
  seller_id  uuid not null references public.profiles (id) on delete cascade,
  kind       text not null check (kind in ('fake', 'not_as_described')),
  product_id uuid references public.products (id) on delete set null,
  order_id   uuid references public.orders (id) on delete set null,
  note       text check (char_length(note) <= 500),
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  unique (product_id, kind)  -- one item counts once, however many checks it fails
);
create index idx_seller_problems_seller on public.seller_problems (seller_id);
alter table public.seller_problems enable row level security;
create policy seller_problems_read on public.seller_problems for select
  using (seller_id = auth.uid() or public.is_staff());

alter table public.profiles add column seller_problem_count integer not null default 0;

-- Score out of 5 = 5 × clean sales ÷ (clean sales + 3 × problems): one problem
-- weighs as much as three clean sales. A seller with fewer than 3 results and
-- no problems shows as "New seller" (null) instead of a score.
create or replace function public.refresh_seller_rating(p_seller uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_good int; v_bad int;
begin
  select count(*) into v_good from public.order_items
   where seller_id = p_seller and escrow_released_at is not null and not is_cancelled;
  select count(*) into v_bad from public.seller_problems where seller_id = p_seller;
  update public.profiles
     set seller_problem_count = v_bad,
         seller_rating = case when v_bad = 0 and v_good < 3 then null
                              else round(5.0 * v_good / (v_good + 3 * v_bad), 2) end
   where id = p_seller;
end $$;

create or replace function public.on_seller_problem()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.refresh_seller_rating(coalesce(new.seller_id, old.seller_id));
  return null;
end $$;
create trigger seller_problems_rating after insert or delete on public.seller_problems
  for each row execute function public.on_seller_problem();

create or replace function public.on_sale_completed()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.escrow_released_at is null and new.escrow_released_at is not null then
    perform public.refresh_seller_rating(new.seller_id);
  end if;
  return null;
end $$;
create trigger order_items_rating after update of escrow_released_at on public.order_items
  for each row execute function public.on_sale_completed();

-- A "Looks fake" verdict at the proof check counts against the seller by itself.
create or replace function public.on_fake_verdict()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.result = 'counterfeit' then
    insert into public.seller_problems (seller_id, kind, product_id, created_by, note)
    select p.seller_id, 'fake', p.id, new.authenticator_id, 'Failed the proof check'
      from public.products p where p.id = new.product_id
    on conflict (product_id, kind) do nothing;
  end if;
  return null;
end $$;
create trigger authentication_reports_fake after insert on public.authentication_reports
  for each row execute function public.on_fake_verdict();

-- Support marks a refunded order as "not as described": counts against each of its sellers.
create or replace function public.record_not_as_described(p_order uuid, p_note text default null)
returns integer language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.require_role('{finance,support}'); n int;
begin
  insert into public.seller_problems (seller_id, kind, product_id, order_id, created_by, note)
  select oi.seller_id, 'not_as_described', oi.product_id, p_order, v_uid, left(p_note, 500)
    from public.order_items oi where oi.order_id = p_order
  on conflict (product_id, kind) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.record_not_as_described(uuid, text) from public, anon;
grant execute on function public.record_not_as_described(uuid, text) to authenticated;
revoke all on function public.refresh_seller_rating(uuid) from public, anon, authenticated;
revoke all on function public.expire_old_listings() from public, anon, authenticated;

-- Public seller card: add the problem count (columns appended, nothing private).
create or replace view public.public_seller_profiles
with (security_invoker = false) as
  select p.id, p.display_name, coalesce(p.display_name, split_part(p.full_name, ' ', 1)) as name,
         p.avatar_url, p.city, p.seller_rating, p.seller_sales_count,
         (p.kyc_status = 'verified') as is_verified, p.created_at as member_since,
         p.seller_problem_count
  from public.profiles p
  where p.status = 'active' and exists (select 1 from public.user_roles r where r.user_id = p.id and r.role = 'seller');
