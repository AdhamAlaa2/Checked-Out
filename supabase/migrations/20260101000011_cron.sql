-- =============================================================================
-- 0011: schedule background jobs with pg_cron when it is available
-- (Supabase: Database -> Extensions -> pg_cron). Every minute:
--   run_scheduled_jobs() = start/settle auctions, expire unpaid orders,
--   release escrow after return window, expire subscriptions.
-- Fallback: GET /api/cron with `Authorization: Bearer $CRON_SECRET`.
-- =============================================================================
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('checked-out-jobs', '* * * * *', 'select public.run_scheduled_jobs()');
  else
    raise notice 'pg_cron not available; use /api/cron instead';
  end if;
end $$;
