-- 026_business_settings_history — log owner-editable branding changes
-- Source: design §9 ("Every change is logged in settings_history with who,
--         when, old value and new value, and the owner can view this history").
--
-- 007 logs changes to business_settings. Branding columns (name, logo, brand
-- colour) live on `businesses`, so they were not recorded. This trigger closes
-- that gap for the columns an owner can edit. Superadmin-only columns (status,
-- plan, feature flags, slug) are deliberately left to audit_logs.

create or replace function log_business_branding_changes() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  o jsonb := to_jsonb(old);
  n jsonb := to_jsonb(new);
  k text;
begin
  for k in select jsonb_object_keys(n) loop
    continue when k not in ('name', 'logo_url', 'brand_color');
    if (o -> k) is distinct from (n -> k) then
      insert into settings_history (business_id, changed_by, setting_key, old_value, new_value)
      values (new.id, auth.uid(), k, o ->> k, n ->> k);
    end if;
  end loop;
  return new;
end $$;

drop trigger if exists trg_businesses_history on businesses;
create trigger trg_businesses_history after update on businesses
  for each row execute function log_business_branding_changes();

revoke all on function log_business_branding_changes() from public;
revoke all on function log_business_branding_changes() from anon, authenticated;

notify pgrst, 'reload schema';
