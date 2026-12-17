-- =============================================================================
-- 0012: finance reporting views (security_invoker => ledger RLS applies,
-- so only admin/finance see data).
-- =============================================================================

create view public.finance_account_balances with (security_invoker = true) as
  select account, sum(amount)::bigint as balance, count(*) as entries, max(created_at) as last_movement
  from public.ledger_entries
  where account like 'platform:%'
  group by account;

-- Daily gateway reconciliation: what the gateway says we captured vs what the
-- ledger booked into platform:gateway_clearing. `difference` must be 0; the
-- PSP settlement file is then matched against `ledger_in - ledger_out`.
create view public.finance_daily_reconciliation with (security_invoker = true) as
  with pay as (
    select date_trunc('day', captured_at)::date as day, provider, count(*) as captured_count, sum(amount)::bigint as captured_amount
    from public.payments
    where status in ('captured', 'refunded', 'partially_refunded') and provider not in ('wallet')
    group by 1, 2
  ), led as (
    select date_trunc('day', created_at)::date as day,
           sum(case when amount < 0 then -amount else 0 end)::bigint as ledger_in,
           sum(case when amount > 0 then amount else 0 end)::bigint as ledger_out
    from public.ledger_entries where account = 'platform:gateway_clearing'
    group by 1
  )
  select coalesce(pay.day, led.day) as day,
         pay.provider,
         coalesce(pay.captured_count, 0) as captured_count,
         coalesce(pay.captured_amount, 0) as captured_amount,
         coalesce(led.ledger_in, 0) as ledger_in,
         coalesce(led.ledger_out, 0) as ledger_out,
         coalesce(pay.captured_amount, 0) - coalesce(led.ledger_in, 0) as difference
  from pay full join led on led.day = pay.day
  order by 1 desc;

-- Wallet cache integrity: rows here indicate drift between wallets and ledger.
create view public.finance_wallet_drift with (security_invoker = true) as
  select w.id as wallet_id, w.user_id, w.available_balance, w.held_balance,
         coalesce(sum(e.amount) filter (where e.account = 'wallet_available'), 0)::bigint as ledger_available,
         coalesce(sum(e.amount) filter (where e.account = 'wallet_held'), 0)::bigint as ledger_held
  from public.wallets w
  left join public.ledger_entries e on e.wallet_id = w.id
  group by w.id
  having w.available_balance <> coalesce(sum(e.amount) filter (where e.account = 'wallet_available'), 0)
      or w.held_balance <> coalesce(sum(e.amount) filter (where e.account = 'wallet_held'), 0);
