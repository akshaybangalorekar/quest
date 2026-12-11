-- ============================================================================
-- 147_free_ai_limits.sql
-- Free AI (Groq + Gemini, see supabase/functions/_shared/llm.ts) replaces the
-- paid Sarvam wallet.
--   * the real guard is the number of calls: 1,500 a day, just under the free
--     allowances; no money is spent, so the rupee cap is moved out of the way
--   * when every free provider refuses, llm.ts sets credits_empty_at; for the
--     next hour nothing calls the model (no loops), then it tries again
--   * the screens get the reason, not just "empty"
-- ============================================================================
update app_config set value = '1500' where key = 'daily_call_cap';
update app_config set value = '99999' where key = 'daily_spend_cap_inr';
delete from app_config where key in ('credits_empty_at', 'ai_stop_reason');

create or replace function public.may_call_model()
 returns json language sql security definer set search_path to 'public'
as $function$
  with l as (select usage_limits() as u), d as (
    select (u->>'daily_call_cap')::int as cap_calls,
           (u->>'daily_spend_cap_inr')::numeric as cap_inr,
           (u->>'calls_today')::int as calls,
           ((u->'spend_today')->>'inr')::numeric as spend
    from l),
  s as (select (select value::timestamptz from app_config where key = 'credits_empty_at') as stopped_at)
  select json_build_object(
    'allowed', calls < cap_calls and spend < cap_inr
               and (stopped_at is null or stopped_at < now() - interval '1 hour'),
    'reason', case when stopped_at is not null and stopped_at >= now() - interval '1 hour'
                     then coalesce((select value from app_config where key = 'ai_stop_reason'), 'the free AI limit is used up for now')
                   when calls >= cap_calls then 'daily call cap reached'
                   when spend >= cap_inr then 'daily spend cap reached'
                   else '' end,
    'calls', calls, 'cap_calls', cap_calls, 'spend', spend, 'cap_inr', cap_inr)
  from d, s;
$function$;
revoke execute on function public.may_call_model() from public, anon, authenticated;

create or replace function public.credits_state()
 returns json language sql security definer set search_path to 'public'
as $function$
  select json_build_object(
    'empty_at', (select value from app_config where key = 'credits_empty_at'),
    'empty', exists (select 1 from app_config where key = 'credits_empty_at'
                     and value::timestamptz >= now() - interval '1 hour'),
    'reason', (select value from app_config where key = 'ai_stop_reason'));
$function$;
revoke execute on function public.credits_state() from public, anon;
grant execute on function public.credits_state() to authenticated;
