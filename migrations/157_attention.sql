-- 157: no emails (Pooja decided against an email service). Instead the app itself tells people what needs attention:
--   parent: questions waiting for review, this month's AI spend against the cap, a pause if there is one
--   child:  only the review reminder ("ask Mum or Dad to check"), never money
-- Also removes the email jobs if an earlier draft (156) was ever applied.

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname in ('quest-weekly-review', 'quest-budget-watch');
  end if;
end $$;

create or replace function public.attention() returns json
language plpgsql stable security definer set search_path = public as $$
declare
  v_parent boolean := is_parent();
  v_waiting int;
  v_bal json; v_may json;
begin
  select count(*) into v_waiting from problems where status not in ('cleared', 'provisional');
  if not v_parent then
    return json_build_object('parent', false, 'review_waiting', v_waiting);
  end if;
  v_bal := model_balance();
  v_may := may_call_model();
  return json_build_object(
    'parent', true,
    'review_waiting', v_waiting,
    'month_spent_inr', round(coalesce((v_bal->'month'->>'inr')::numeric, 0) * 1.18),
    'month_cap_inr', (v_bal->>'month_cap_inr')::numeric,
    'estimated_left_inr', (v_bal->>'estimated_left_inr')::numeric,
    'balance_entered', coalesce((v_bal->>'balance_inr')::numeric, 0) > 0,
    'low', (v_bal->>'low')::boolean,
    'paused', not coalesce((v_may->>'allowed')::boolean, true),
    'paused_reason', v_may->>'reason');
end $$;
grant execute on function public.attention() to authenticated;
