-- =============================================================================
-- 0013: verified mobile numbers
-- The client proves ownership of a number with Supabase Auth's SMS OTP
-- (updateUser({ phone }) + verifyOtp type 'phone_change'). This function then
-- copies the *verified* number from auth.users into the profile. Clients can
-- never write profiles.phone / phone_verified_at directly (column grants).
-- =============================================================================
create or replace function public.sync_verified_phone()
returns text language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_phone text;
  v_confirmed timestamptz;
begin
  if v_uid is null then raise exception 'authentication required' using errcode = '28000'; end if;
  select u.phone, u.phone_confirmed_at into v_phone, v_confirmed from auth.users u where u.id = v_uid;
  if v_phone is null or v_phone = '' or v_confirmed is null then
    raise exception 'This mobile number has not been verified yet';
  end if;
  -- auth.users stores E.164 without the leading '+'
  if left(v_phone, 1) <> '+' then v_phone := '+' || v_phone; end if;
  -- A number proven by SMS beats an unverified claim typed in at sign-up elsewhere.
  if exists (select 1 from public.profiles where phone = v_phone and id <> v_uid and phone_verified_at is not null) then
    raise exception 'This mobile number is already linked to another account';
  end if;
  update public.profiles set phone = null where phone = v_phone and id <> v_uid and phone_verified_at is null;
  update public.profiles set phone = v_phone, phone_verified_at = v_confirmed where id = v_uid;
  return v_phone;
end $$;

revoke execute on function public.sync_verified_phone() from public, anon;
grant execute on function public.sync_verified_phone() to authenticated, service_role;
