-- 023_assets_bucket — create the public-read assets bucket
-- Source: backend spec §11.2 step 6 and §17 (Storage)
--
-- Owners can write only under their own business folder (policy in 007). The
-- bucket is public-read so menu images and logos can be served without a
-- signed URL.

insert into storage.buckets (id, name, public)
values ('assets', 'assets', true)
on conflict (id) do nothing;

notify pgrst, 'reload schema';
