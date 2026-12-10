-- 027_storage_owner_select — allow owners to read their own assets
-- Source: backend spec §17 (public-read bucket, owner-only writes)
--
-- The upload in src/services/storageService.ts uses upsert so a replaced logo or
-- item photo keeps the same path. Postgres evaluates INSERT ... ON CONFLICT as
-- an upsert and requires SELECT permission on storage.objects for the conflict
-- check. Without a SELECT policy the upload failed with:
--   new row violates row-level security policy
-- This policy lets an owner see/write only their own business folder; the bucket
-- is public for serving files, so customers still read images by public URL.

drop policy if exists assets_owner_select on storage.objects;

create policy assets_owner_select on storage.objects for select to authenticated
  using (
    bucket_id = 'assets'
    and (
      (storage.foldername(name))[1] = (public.current_business_id())::text
      or public.is_superadmin()
    )
  );

notify pgrst, 'reload schema';
