-- 153: AI spending has hard limits that every call obeys.
--  * a monthly cap (₹1,000, Pooja's choice) on top of a daily cap, so one runaway day cannot eat the month
--  * the balance she enters is remembered with its date, so the app can estimate what is left
--    (Sarvam publishes no balance endpoint; the estimate is her figure minus the spend counted since,
--     with 18% GST, at the published glm5.3-flash prices used by spend_between)

insert into app_config (key, value) values
  ('monthly_spend_cap_inr', '1000'),
  ('daily_spend_cap_inr',   '150'),
  ('daily_call_cap',        '400')
on conflict (key) do update set value = excluded.value;

insert into app_config (key, value)
select 'balance_set_at', now()::text
where not exists (select 1 from app_config where key = 'balance_set_at');

create or replace function public.usage_limits() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'daily_call_cap', coalesce((select value::int from app_config where key='daily_call_cap'), 400),
    'daily_spend_cap_inr', coalesce((select value::numeric from app_config where key='daily_spend_cap_inr'), 150),
    'monthly_spend_cap_inr', coalesce((select value::numeric from app_config where key='monthly_spend_cap_inr'), 1000),
    'alert_at_percent', coalesce((select value::int from app_config where key='alert_at_percent'), 80),
    'alert_below_inr', coalesce((select value::numeric from app_config where key='alert_below_inr'), 10),
    'calls_today', (select coalesce(sum(calls),0) from llm_usage
                     where day = (now() at time zone 'Australia/Melbourne')::date),
    'spend_today', spend_between((now() at time zone 'Australia/Melbourne')::date,
                                 (now() at time zone 'Australia/Melbourne')::date),
    'spend_month', spend_between(date_trunc('month', now() at time zone 'Australia/Melbourne')::date,
                                 (now() at time zone 'Australia/Melbourne')::date));
$$;

create or replace function public.may_call_model() returns json
language sql stable security definer set search_path = public as $$
  with l as (select usage_limits() as u), d as (
    select (u->>'daily_call_cap')::int as cap_calls,
           (u->>'daily_spend_cap_inr')::numeric as cap_inr,
           (u->>'monthly_spend_cap_inr')::numeric as cap_month,
           (u->>'calls_today')::int as calls,
           ((u->'spend_today')->>'inr')::numeric as spend,
           ((u->'spend_month')->>'inr')::numeric as spend_month
    from l),
  s as (select (select value::timestamptz from app_config where key = 'credits_empty_at') as stopped_at)
  select json_build_object(
    'allowed', calls < cap_calls and spend < cap_inr and spend_month < cap_month
               and (stopped_at is null or stopped_at < now() - interval '1 hour'),
    'reason', case when stopped_at is not null and stopped_at >= now() - interval '1 hour'
                     then coalesce((select value from app_config where key = 'ai_stop_reason'), 'the AI credit is used up for now')
                   when spend_month >= cap_month then 'this month''s AI budget is used up'
                   when calls >= cap_calls then 'today''s AI call limit is reached'
                   when spend >= cap_inr then 'today''s AI spend limit is reached'
                   else '' end,
    'calls', calls, 'cap_calls', cap_calls, 'spend', spend, 'cap_inr', cap_inr,
    'spend_month', spend_month, 'cap_month', cap_month)
  from d, s;
$$;

create or replace function public.set_model_balance(p_inr numeric) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_parent() then raise exception 'only a parent can set the balance'; end if;
  insert into app_config (key, value) values ('balance_inr', p_inr::text)
  on conflict (key) do update set value = excluded.value;
  insert into app_config (key, value) values ('balance_set_at', now()::text)
  on conflict (key) do update set value = excluded.value;
  delete from app_config where key in ('credits_empty_at', 'ai_stop_reason');
end $$;

create or replace function public.model_balance() returns json
language plpgsql stable security definer set search_path = public as $$
declare
  v_bal numeric; v_alert numeric; v_set timestamptz; v_since numeric; v_left numeric;
  v_today json; v_week json; v_month json; v_per json; v_lim json;
begin
  select coalesce(value,'0')::numeric into v_bal from app_config where key = 'balance_inr';
  select coalesce(value,'10')::numeric into v_alert from app_config where key = 'alert_below_inr';
  select value::timestamptz into v_set from app_config where key = 'balance_set_at';
  v_since := coalesce((spend_between(coalesce((v_set at time zone 'Australia/Melbourne')::date, current_date),
                                     (now() at time zone 'Australia/Melbourne')::date)->>'inr')::numeric, 0) * 1.18;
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
revoke execute on function public.may_call_model() from anon, authenticated;
