-- 191 · the balance a parent enters is the balance from that moment
-- Spending is recorded per day, so "used since you entered it" counted the WHOLE day she entered it — everything spent
-- earlier that day (a quality run, testing) was taken off the new balance. Now what was spent that day before she saved
-- is remembered (balance_base_inr) and left out, so "estimated left" starts at exactly what she typed.
-- Safe to re-run.

create or replace function public.set_model_balance(p_inr numeric) returns void
language plpgsql security definer set search_path = public as $$
declare v_today numeric;
begin
  if not is_parent() then raise exception 'only a parent can set the balance'; end if;
  v_today := coalesce((spend_between((now() at time zone 'Australia/Melbourne')::date,
                                     (now() at time zone 'Australia/Melbourne')::date)->>'inr')::numeric, 0) * 1.18;
  insert into app_config (key, value) values ('balance_inr', p_inr::text)
  on conflict (key) do update set value = excluded.value;
  insert into app_config (key, value) values ('balance_set_at', now()::text)
  on conflict (key) do update set value = excluded.value;
  insert into app_config (key, value) values ('balance_base_inr', round(v_today, 4)::text)
  on conflict (key) do update set value = excluded.value;
  delete from app_config where key in ('credits_empty_at', 'ai_stop_reason');
end $$;

create or replace function public.model_balance() returns json
language plpgsql stable security definer set search_path = public as $$
declare
  v_bal numeric; v_alert numeric; v_set timestamptz; v_since numeric; v_left numeric; v_base numeric;
  v_today json; v_week json; v_month json; v_per json; v_lim json;
begin
  select coalesce(value,'0')::numeric into v_bal from app_config where key = 'balance_inr';
  select coalesce(value,'10')::numeric into v_alert from app_config where key = 'alert_below_inr';
  select value::timestamptz into v_set from app_config where key = 'balance_set_at';
  select coalesce(value,'0')::numeric into v_base from app_config where key = 'balance_base_inr';
  -- spent from the day she entered it, less what that day had already spent before she pressed Save
  v_since := greatest(0, coalesce((spend_between(coalesce((v_set at time zone 'Australia/Melbourne')::date, current_date),
                                     (now() at time zone 'Australia/Melbourne')::date)->>'inr')::numeric, 0) * 1.18
                         - coalesce(v_base, 0));
  v_left := round(coalesce(v_bal, 0) - v_since, 2);
  v_lim := usage_limits();
  v_today := v_lim->'spend_today';
  v_month := v_lim->'spend_month';
  v_week  := spend_between((now() at time zone 'Australia/Melbourne')::date - 6,
                           (now() at time zone 'Australia/Melbourne')::date);
  select coalesce(json_object_agg(fn, calls), '{}'::json) into v_per
  from llm_usage where day = (now() at time zone 'Australia/Melbourne')::date;
  return json_build_object(
    'balance_inr', v_bal, 'balance_set_at', v_set, 'spent_since_inr', round(v_since, 2),
    'estimated_left_inr', v_left, 'alert_below_inr', v_alert, 'low', v_left < v_alert,
    'out_of_credit', exists (select 1 from app_config where key = 'credits_empty_at'
                               and value::timestamptz > now() - interval '1 hour'),
    'month_cap_inr', (v_lim->>'monthly_spend_cap_inr')::numeric,
    'today', v_today, 'week', v_week, 'month', v_month, 'calls_by_function', v_per,
    'model', 'Sarvam glm5.3-flash');
end $$;

grant execute on function public.model_balance() to authenticated;
grant execute on function public.set_model_balance(numeric) to authenticated;
