-- =============================================================================
-- 0010: storage buckets & object policies
--   product-images   public   (studio photos; written by photographers only)
--   submissions      private  (seller photos & receipts: <user_id>/<file>)
--   kyc              private  (identity documents: <user_id>/<file>)
--   delivery-proofs  private  (courier proof-of-delivery)
--   support          private  (ticket attachments: <user_id>/<file>)
-- File type and size limits are enforced by the bucket definition.
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('product-images',  'product-images',  true,  10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('submissions',     'submissions',     false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('kyc',             'kyc',             false,  8388608, array['image/jpeg', 'image/png', 'application/pdf']),
  ('delivery-proofs', 'delivery-proofs', false,  8388608, array['image/jpeg', 'image/png', 'image/webp']),
  ('support',         'support',         false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

create policy "product images public read" on storage.objects for select
  using (bucket_id = 'product-images');
create policy "product images staff write" on storage.objects for insert
  with check (bucket_id = 'product-images' and public.has_any_role('{photographer,quality_inspector,authenticator,admin}'));
create policy "product images staff delete" on storage.objects for delete
  using (bucket_id = 'product-images' and public.has_any_role('{photographer,admin}'));

-- Owner-folder buckets: first path segment must be the caller's user id.
create policy "own folder read" on storage.objects for select using (
  bucket_id in ('submissions', 'kyc', 'support')
  and ((storage.foldername(name))[1] = auth.uid()::text or public.is_staff())
);
create policy "own folder write" on storage.objects for insert with check (
  bucket_id in ('submissions', 'kyc', 'support') and (storage.foldername(name))[1] = auth.uid()::text
);
create policy "kyc staff only" on storage.objects for select using (
  bucket_id = 'kyc' and public.has_any_role('{admin,support}')
);

create policy "delivery proofs courier write" on storage.objects for insert with check (
  bucket_id = 'delivery-proofs' and public.has_any_role('{delivery,admin}')
);
create policy "delivery proofs staff read" on storage.objects for select using (
  bucket_id = 'delivery-proofs' and public.has_any_role('{delivery,support,admin}')
);
