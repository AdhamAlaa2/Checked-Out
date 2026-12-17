-- =============================================================================
-- Checked Out — 0001: extensions, enums, shared helpers
-- Money is stored as BIGINT minor units (piasters: 1 EGP = 100).
-- Measurements are stored as INTEGER millimetres.
-- =============================================================================

-- Supabase keeps extensions in the `extensions` schema; references below are schema-qualified
-- so they also resolve inside SECURITY DEFINER functions pinned to search_path = public.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_trgm with schema extensions;
create extension if not exists citext with schema extensions;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.app_role as enum (
  'buyer', 'seller',
  'admin', 'authenticator', 'quality_inspector', 'photographer',
  'warehouse', 'delivery', 'support', 'finance'
);

create type public.account_status as enum ('active', 'suspended', 'banned', 'deleted');
create type public.kyc_status as enum ('none', 'pending', 'verified', 'rejected');

create type public.subscription_status as enum ('pending', 'active', 'past_due', 'cancelled', 'expired');

create type public.submission_status as enum (
  'submitted',            -- seller filled the request
  'awaiting_dropoff',     -- pickup/drop-off scheduled
  'received',             -- item physically at warehouse
  'in_authentication',
  'in_quality',
  'in_photography',
  'assessment_ready',     -- waiting on seller decision
  'accepted',             -- seller accepted, product created/listed
  'rejected_by_seller',
  'rejected_counterfeit', -- failed authentication
  'rejected_quality',     -- below minimum quality bar
  'return_requested',
  'returned_to_seller',
  'cancelled'
);

create type public.authenticity_result as enum ('authentic', 'counterfeit', 'inconclusive');
create type public.fit_type as enum ('slim', 'regular', 'relaxed', 'oversized', 'cropped', 'tailored', 'not_applicable');
create type public.gender_target as enum ('men', 'women', 'unisex', 'kids');
create type public.defect_severity as enum ('minor', 'moderate', 'major');

create type public.product_status as enum (
  'draft', 'pending_seller_approval', 'listed', 'reserved', 'in_auction',
  'sold', 'delivered', 'returned', 'withdrawn'
);
create type public.listing_type as enum ('fixed', 'auction');

create type public.auction_status as enum ('scheduled', 'live', 'ended', 'settled', 'unsold', 'cancelled');
create type public.bid_status as enum ('active', 'outbid', 'won', 'lost', 'cancelled');

create type public.order_status as enum (
  'pending_payment', 'paid', 'preparing', 'out_for_delivery', 'delivered',
  'completed', 'cancelled', 'refunded', 'disputed'
);
create type public.shipment_status as enum (
  'pending', 'assigned', 'picked_up', 'out_for_delivery', 'delivered', 'failed', 'returned'
);

create type public.payment_purpose as enum ('subscription', 'order', 'wallet_topup', 'auction_delivery');
create type public.payment_method as enum ('card', 'wallet', 'mobile_wallet', 'fawry', 'instapay', 'cod');
create type public.payment_status as enum (
  'pending', 'requires_action', 'authorized', 'captured', 'failed', 'cancelled',
  'refunded', 'partially_refunded'
);
create type public.refund_status as enum ('requested', 'approved', 'processing', 'completed', 'rejected', 'failed');
create type public.refund_destination as enum ('wallet', 'original_method');
create type public.payout_status as enum ('requested', 'approved', 'processing', 'paid', 'rejected', 'failed');
create type public.payout_method as enum ('bank_transfer', 'instapay', 'mobile_wallet');

create type public.txn_type as enum (
  'wallet_topup', 'order_payment', 'subscription_payment', 'auction_hold', 'auction_release',
  'auction_capture', 'escrow_release', 'refund', 'payout', 'adjustment', 'fee'
);
create type public.txn_status as enum ('pending', 'posted', 'reversed');

create type public.ticket_status as enum ('open', 'pending_customer', 'pending_internal', 'resolved', 'closed');
create type public.ticket_priority as enum ('low', 'normal', 'high', 'urgent');
create type public.ticket_category as enum (
  'order', 'delivery', 'payment', 'refund', 'authentication', 'auction', 'account', 'seller', 'other'
);

create type public.staff_task_type as enum (
  'intake', 'authentication', 'quality', 'photography', 'listing_review', 'packing', 'delivery', 'support'
);
create type public.staff_task_status as enum ('queued', 'in_progress', 'done', 'blocked', 'cancelled');

create type public.fraud_severity as enum ('low', 'medium', 'high', 'critical');
create type public.fraud_status as enum ('open', 'reviewing', 'confirmed', 'dismissed');

create type public.notification_channel as enum ('in_app', 'email', 'sms', 'push', 'whatsapp');

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Human-friendly, sortable reference codes, e.g. ORD-7Q2K9X
create or replace function public.short_code(prefix text)
returns text language sql volatile as $$
  select prefix || '-' || upper(substr(translate(encode(extensions.gen_random_bytes(8), 'base64'), '+/=0O1Il', ''), 1, 8));
$$;
