-- New trust model: we grade condition and check proof of purchase instead of
-- promising expert brand authentication. Adds proof labels, original price and
-- gift options.

-- What the seller says they can show, and the extra papers they upload.
alter table public.item_submissions
  add column proof_kind        text not null default 'none'
    check (proof_kind in ('receipt_tags', 'bought_abroad', 'tags_box', 'none')),
  add column travel_proof_path text,
  add column original_price    bigint check (original_price is null or original_price > 0),
  add column purchase_country  text check (char_length(purchase_country) <= 60);

-- What our team confirmed after looking at the papers. Buyers see this label.
alter table public.products
  add column proof_level      text not null default 'none'
    check (proof_level in ('receipt_tags', 'bought_abroad', 'tags_box', 'none')),
  add column original_price   bigint check (original_price is null or original_price > 0),
  add column purchase_country text check (char_length(purchase_country) <= 60);

-- Gift-ready = new or like new, with tags or a receipt.
create or replace function public.is_gift_ready(p public.products)
returns boolean language sql immutable as $$
  select p.condition_grade in ('new_with_tags', 'like_new') and p.proof_level <> 'none';
$$;

-- Staff record the proof they saw. Only while the item is still being inspected.
create or replace function public.set_product_proof(
  p_product uuid, p_level text, p_original_price bigint default null, p_country text default null
) returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.require_role('{authenticator}');
begin
  update public.products
     set proof_level = p_level,
         original_price = p_original_price,
         purchase_country = nullif(trim(p_country), '')
   where id = p_product and status = 'draft';
  if not found then raise exception 'product is not in inspection'; end if;
end $$;

-- Gift options on an order, set by its buyer right after checkout.
alter table public.orders
  add column gift_wrap    boolean not null default false,
  add column gift_receipt boolean not null default false,
  add column gift_note    text check (char_length(gift_note) <= 300);

create or replace function public.set_order_gift(
  p_order uuid, p_wrap boolean, p_receipt boolean, p_note text default null
) returns void language plpgsql security definer set search_path = public as $$
begin
  update public.orders
     set gift_wrap = coalesce(p_wrap, false),
         gift_receipt = coalesce(p_receipt, false),
         gift_note = nullif(trim(p_note), '')
   where id = p_order and buyer_id = auth.uid();
  if not found then raise exception 'order not found'; end if;
end $$;

revoke all on function public.set_product_proof(uuid, text, bigint, text) from public, anon;
revoke all on function public.set_order_gift(uuid, boolean, boolean, text) from public, anon;
grant execute on function public.set_product_proof(uuid, text, bigint, text) to authenticated;
grant execute on function public.set_order_gift(uuid, boolean, boolean, text) to authenticated;

-- One call for the whole proof check: the proof label and the verdict are saved
-- together or not at all (a refused verdict must not leave a half-saved label).
create or replace function public.record_proof_check(
  p_product uuid, p_level text, p_original_price bigint, p_country text,
  p_result public.authenticity_result, p_brand_verified boolean, p_confidence smallint,
  p_methods text[], p_serial text default null, p_notes text default null, p_brand uuid default null
) returns uuid language plpgsql security definer set search_path = public as $$
begin
  perform public.set_product_proof(p_product, p_level, p_original_price, p_country);
  return public.record_authentication(p_product, p_result, p_brand_verified, p_confidence,
    p_methods, p_serial, p_notes, p_brand);
end $$;
revoke all on function public.record_proof_check(uuid, text, bigint, text, public.authenticity_result, boolean, smallint, text[], text, text, uuid) from public, anon;
grant execute on function public.record_proof_check(uuid, text, bigint, text, public.authenticity_result, boolean, smallint, text[], text, text, uuid) to authenticated;
