-- RLS isolation test — backend spec §23 Step 2
--
-- Run the whole file in Supabase Dashboard -> SQL Editor, then read the last
-- SELECT (all rows should show pass = true).
--
-- The SQL Editor runs each statement in its own transaction, so this cannot
-- rely on begin/rollback or temp tables. Instead it builds two throwaway
-- tenants, impersonates each owner inside one DO block using the same
-- request.jwt.claims trick PostgREST uses, records the counts, then removes the
-- throwaway rows so nothing is left behind. Safe to re-run.

create table if not exists public.rls_test_results (
  seq int, check_name text, got text, expected text, ran_at timestamptz default now()
);
alter table public.rls_test_results enable row level security;
revoke all on public.rls_test_results from anon, authenticated;
delete from public.rls_test_results;

-- Part 1: RLS is on for every table, and which tables carry policies
select tablename, rowsecurity as rls_on
from pg_tables
where schemaname = 'public'
order by rowsecurity, tablename;

select tablename, count(*) as policies
from pg_policies
where schemaname = 'public'
group by tablename
order by tablename;

-- Part 2: two tenants cannot see or change each other's data
do $$
declare
  biz_a uuid := 'aaaaaaaa-1111-1111-1111-111111111111';
  biz_b uuid := 'bbbbbbbb-2222-2222-2222-222222222222';
  usr_a uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  usr_b uuid := 'bbbbbbbb-0000-0000-0000-000000000002';
  n_biz_a int; n_items_a int; n_b_items int; n_upd int; n_items_b int; n_a_items int;
begin
  -- remove leftovers from a previous run (RLS is off here: we run as postgres)
  delete from menu_items where business_id in (biz_a, biz_b);
  delete from profiles   where id in (usr_a, usr_b);
  delete from businesses where id in (biz_a, biz_b);
  begin
    delete from auth.users where id in (usr_a, usr_b);
  exception when others then null;
  end;

  -- throwaway auth users (only so profiles can satisfy their FK)
  insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at)
  values
    (usr_a,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','rls-a@test.local', now(), now()),
    (usr_b,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','rls-b@test.local', now(), now())
  on conflict (id) do nothing;

  insert into businesses (id, name, slug, status, plan_id)
  values
    (biz_a,'RLS Biz A','rls-biz-a','active',(select id from plans limit 1)),
    (biz_b,'RLS Biz B','rls-biz-b','active',(select id from plans limit 1))
  on conflict (id) do nothing;

  insert into profiles (id, business_id, role, full_name, email)
  values
    (usr_a, biz_a, 'owner','Owner A','rls-a@test.local'),
    (usr_b, biz_b, 'owner','Owner B','rls-b@test.local')
  on conflict (id) do nothing;

  insert into menu_items (business_id, name, price_paise)
  values (biz_a,'Item A',1000),(biz_b,'Item B',1000);

  -- ---- act as Owner A ----
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', usr_a)::text, true);

  select count(*) into n_biz_a   from businesses;
  select count(*) into n_items_a from menu_items;
  select count(*) into n_b_items from menu_items where business_id = biz_b;

  update menu_items set name = 'hacked' where business_id = biz_b;   -- must affect 0 rows
  get diagnostics n_upd = row_count;

  -- ---- act as Owner B ----
  perform set_config('request.jwt.claims', json_build_object('sub', usr_b)::text, true);

  select count(*) into n_items_b from menu_items;
  select count(*) into n_a_items from menu_items where business_id = biz_a;

  execute 'reset role';

  insert into public.rls_test_results values
    (1, 'A: businesses visible (expect 1)',  n_biz_a::text,   '1'),
    (2, 'A: menu items visible (expect 1)',  n_items_a::text, '1'),
    (3, 'A: sees Biz B items (expect 0)',    n_b_items::text, '0'),
    (4, 'A: update Biz B affects 0 rows',    n_upd::text,     '0'),
    (5, 'B: menu items visible (expect 1)',  n_items_b::text, '1'),
    (6, 'B: sees Biz A items (expect 0)',    n_a_items::text, '0');

  -- cleanup
  delete from menu_items where business_id in (biz_a, biz_b);
  delete from profiles   where id in (usr_a, usr_b);
  delete from businesses where id in (biz_a, biz_b);
  begin
    delete from auth.users where id in (usr_a, usr_b);
  exception when others then null;
  end;
end $$;

select seq, check_name, got, expected, (got = expected) as pass
from public.rls_test_results
order by seq;
