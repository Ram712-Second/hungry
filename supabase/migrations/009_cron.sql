-- 009_cron — scheduled cleanup jobs (backend spec §14.5)
--
-- Requires the pg_cron extension: Dashboard -> Database -> Extensions -> enable
-- "pg_cron". pg_cron schedules on UTC, which is fine here because neither job
-- depends on the time of day ("today" is always derived from the Asia/Kolkata
-- order_date, never from now()).
--
-- cron.schedule(name, ...) upserts by job name, so re-running this file is safe.

select cron.schedule('cancel-stale-orders', '* * * * *', 'select cancel_stale_orders()');
select cron.schedule('expire-rewards',      '5 * * * *', 'select expire_rewards()');
