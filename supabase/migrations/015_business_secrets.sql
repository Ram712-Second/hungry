-- 015_business_secrets — write a secret into Vault (for save-razorpay-keys)
-- Source: backend spec §15.3 (save-razorpay-keys), §22 (Razorpay secrets in Vault)
--
-- The vault schema is not reachable from the Data API, so the Edge Function
-- writes through this security-definer helper. It creates the secret the first
-- time and updates it afterwards, returning the Vault id to store on
-- business_secrets. Only the service role may call it.

create or replace function set_business_secret(p_id uuid, p_value text, p_name text)
returns uuid
language plpgsql security definer set search_path = public, vault as $$
declare
  v_id uuid;
begin
  if p_id is null then
    v_id := vault.create_secret(p_value, p_name);
  else
    perform vault.update_secret(p_id, p_value, p_name);
    v_id := p_id;
  end if;
  return v_id;
end $$;

revoke all on function set_business_secret(uuid, text, text) from public;
grant execute on function set_business_secret(uuid, text, text) to service_role;
