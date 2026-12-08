-- 011_seed_profiles — staff profiles, resolved from the Auth users by email.
--
-- BEFORE running this migration, create these three users in
-- Supabase Dashboard → Authentication → Users (with strong passwords):
--     superadmin@rollandload.test
--     owner@rollandload.test
--     kitchen@rollandload.test
--
-- This insert looks the users up by email and copies their id, so there is no
-- need to paste UUIDs by hand. It is safe to re-run (on conflict do nothing),
-- and inserts nothing if the users do not exist yet.

insert into profiles (id, business_id, role, full_name, email)
select
  u.id,
  case when d.role = 'superadmin' then null
       else '11111111-1111-1111-1111-111111111111'::uuid end,
  d.role::user_role,
  d.full_name,
  d.email
from (values
  ('superadmin@rollandload.test', 'superadmin', 'Super Admin'),
  ('owner@rollandload.test',      'owner',      'Owner'),
  ('kitchen@rollandload.test',    'staff',      'Kitchen')
) as d(email, role, full_name)
join auth.users u on u.email = d.email
on conflict (id) do nothing;
