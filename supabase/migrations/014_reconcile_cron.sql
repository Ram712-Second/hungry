-- 014_reconcile_cron — schedule reconcile-payments every 5 minutes (spec §16)
--
-- pg_cron cannot call an Edge Function on its own, so it uses pg_net to POST to
-- the function. That needs the project URL and a key, which we read from Vault
-- so no secret is written into this file.
--
-- Before this job does anything, add two Vault secrets (Dashboard -> Vault, or
-- `select vault.create_secret('<value>', '<name>')`):
--   supabase_url      -> https://<project-ref>.supabase.co
--   service_role_key  -> your project's service_role key
-- Until they exist the job runs but does nothing.

create extension if not exists pg_cron;
create extension if not exists pg_net;

create or replace function trigger_reconcile_payments() returns void
language plpgsql security definer set search_path = public, vault, net as $$
declare
  v_url text;
  v_key text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'supabase_url';
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'service_role_key';
  if v_url is null or v_key is null then
    raise notice 'reconcile-payments skipped: add Vault secrets named supabase_url and service_role_key';
    return;
  end if;

  perform net.http_post(
    url := v_url || '/functions/v1/reconcile-payments',
    headers := jsonb_build_object(
      'content-type', 'application/json',
      'authorization', 'Bearer ' || v_key
    ),
    body := '{}'::jsonb
  );
end $$;

select cron.schedule('reconcile-payments', '*/5 * * * *', 'select trigger_reconcile_payments()');
