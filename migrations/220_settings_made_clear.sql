-- ============================================================================
-- 220 · Settings made clear, and Ananya refreshed every morning (24 Dec). Safe to re-run.
--   * site_questions(): for each website she reads, the questions written from it, by exam, and whether they were
--     kept (in use), are waiting to be checked, or were dropped — so "Websites she reads" can say what each gave.
--   * balance_log: every Sarvam balance a parent enters is kept. A figure above what was left is a recharge.
--     balance_history(): the balance day by day (a waveform: down with use, up at a recharge), each recharge, and
--     each month's use and recharges — for the AI balance card.
--   * attention(): the child is told when the AI credit has run out (to ask a parent to top it up) — never an amount.
--   * the coach's morning brief is rebuilt at 4:00 am Melbourne from his live progress (the same reads his Progress
--     page and the parent's Today use), and coach_brief_status() says when it last ran.
-- ============================================================================

-- --------------------------------------------------------------- websites ---
create or replace function public.site_questions() returns json
language sql stable security definer set search_path = public as $$
  with q as (
    select lower(regexp_replace(regexp_replace(coalesce(p.source_url, ''), '^https?://(www\.)?', ''), '/.*$', '')) as host,
           coalesce(e.key, '') as exam, p.status
      from problems p
      left join strands s on s.n = p.chapter
      left join exams e on e.id = s.exam_id
     where p.paper_id is null and coalesce(p.source_url, '') ~ '^https?://'
  )
  select coalesce(json_agg(json_build_object('host', host, 'exams', exams, 'in_use', in_use, 'waiting', waiting,
                                             'dropped', dropped) order by host), '[]'::json)
    from (select host, array_remove(array_agg(distinct nullif(exam, '')), null) as exams,
                 count(*) filter (where status in ('cleared', 'provisional'))::int as in_use,
                 count(*) filter (where status in ('failed', 'retired'))::int as dropped,
                 count(*) filter (where status not in ('cleared', 'provisional', 'failed', 'retired'))::int as waiting
            from q where host <> '' group by host) t;
$$;
grant execute on function public.site_questions() to authenticated;

-- ---------------------------------------------------------------- balance ---
create table if not exists public.balance_log (
  id        bigserial primary key,
  at        timestamptz not null default now(),
  inr       numeric not null,          -- what she typed: the balance Sarvam showed her
  left_before numeric,                 -- what the app estimated was left just before (null for the first entry)
  base_today  numeric not null default 0   -- spent earlier that Melbourne day, before she saved (left out of "since")
);
alter table public.balance_log enable row level security;

-- the balance she has already entered becomes the first entry (a starting balance, not a recharge)
insert into balance_log (at, inr, left_before, base_today)
select coalesce((select value::timestamptz from app_config where key = 'balance_set_at'), now()),
       (select value::numeric from app_config where key = 'balance_inr'),
       null,
       coalesce((select value::numeric from app_config where key = 'balance_base_inr'), 0)
 where not exists (select 1 from balance_log)
   and coalesce((select value::numeric from app_config where key = 'balance_inr'), 0) > 0;

create or replace function public.set_model_balance(p_inr numeric) returns void
language plpgsql security definer set search_path = public as $$
declare v_today numeric; v_left numeric;
begin
  if not is_parent() then raise exception 'only a parent can set the balance'; end if;
  if p_inr is null or p_inr < 0 then raise exception 'enter the balance in rupees' using errcode = '22023'; end if;
  v_left := case when exists (select 1 from balance_log) then (model_balance()->>'estimated_left_inr')::numeric end;
  v_today := coalesce((spend_between((now() at time zone 'Australia/Melbourne')::date,
                                     (now() at time zone 'Australia/Melbourne')::date)->>'inr')::numeric, 0) * 1.18;
  insert into app_config (key, value) values ('balance_inr', p_inr::text)
  on conflict (key) do update set value = excluded.value;
  insert into app_config (key, value) values ('balance_set_at', now()::text)
  on conflict (key) do update set value = excluded.value;
  insert into app_config (key, value) values ('balance_base_inr', round(v_today, 4)::text)
  on conflict (key) do update set value = excluded.value;
  delete from app_config where key in ('credits_empty_at', 'ai_stop_reason');
  insert into balance_log (inr, left_before, base_today) values (p_inr, round(v_left, 2), round(v_today, 4));
end $$;
grant execute on function public.set_model_balance(numeric) to authenticated;

-- the balance day by day since the first entry (or the last 6 months of use), each recharge, and each month
create or replace function public.balance_history() returns json
language plpgsql stable security definer set search_path = public as $$
declare
  v_today date := (now() at time zone 'Australia/Melbourne')::date;
  v_first_log date := (select min((at at time zone 'Australia/Melbourne')::date) from balance_log);
  v_first_use date := (select min(day) from llm_usage);
  v_from date;
  v_days json; v_recharges json; v_months json;
begin
  if not is_parent() then raise exception 'only a parent can see this' using errcode = '42501'; end if;
  v_from := greatest(coalesce(least(v_first_log, v_first_use), v_today), v_today - 183);
  with d as (
    select g::date as day, coalesce((spend_between(g::date, g::date)->>'inr')::numeric, 0) * 1.18 as used
      from generate_series(v_from, v_today, interval '1 day') g
  ),
  b as (
    select d.day, d.used,
           (select l.inr - greatest(0, (select coalesce(sum(d2.used), 0) from d d2
                                         where d2.day between (l.at at time zone 'Australia/Melbourne')::date and d.day)
                                       - l.base_today)
              from balance_log l where (l.at at time zone 'Australia/Melbourne')::date <= d.day
             order by l.at desc limit 1) as bal
      from d
  )
  select json_agg(json_build_object('day', day, 'used', round(used, 2), 'balance', round(bal, 2)) order by day) into v_days from b;

  select coalesce(json_agg(json_build_object('day', (at at time zone 'Australia/Melbourne')::date, 'entered', inr,
            'left_before', left_before, 'added', case when left_before is not null then round(greatest(0, inr - left_before), 2) end)
            order by at), '[]'::json)
    into v_recharges from balance_log where (at at time zone 'Australia/Melbourne')::date >= v_from;

  with m as (
    select date_trunc('month', g)::date as month,
           sum(coalesce((spend_between(g::date, g::date)->>'inr')::numeric, 0) * 1.18) as used
      from generate_series(v_from, v_today, interval '1 day') g group by 1
  )
  select json_agg(json_build_object('month', to_char(m.month, 'Mon YYYY'), 'used', round(m.used),
           'recharged', (select round(coalesce(sum(greatest(0, inr - left_before)), 0)) from balance_log
                          where left_before is not null and date_trunc('month', at at time zone 'Australia/Melbourne')::date = m.month))
           order by m.month) into v_months from m;

  return json_build_object('days', coalesce(v_days, '[]'::json), 'recharges', v_recharges,
                           'months', coalesce(v_months, '[]'::json));
end $$;
grant execute on function public.balance_history() to authenticated;

-- ------------------------------------------------------------- attention ---
create or replace function public.attention() returns json
language plpgsql stable security definer set search_path = public as $$
declare
  v_parent boolean := is_parent();
  v_waiting int;
  v_bal json; v_may json;
begin
  select count(*) into v_waiting from problems where needs_parent(status, paper_id);
  v_bal := model_balance();
  if not v_parent then
    -- the child never sees money: only that the credit is used up, so he can ask a parent
    return json_build_object('parent', false, 'review_waiting', v_waiting,
      'ai_out', coalesce((v_bal->>'out_of_credit')::boolean, false)
                or (coalesce((v_bal->>'balance_inr')::numeric, 0) > 0 and coalesce((v_bal->>'estimated_left_inr')::numeric, 1) <= 0));
  end if;
  v_may := may_call_model();
  return json_build_object(
    'parent', true,
    'review_waiting', v_waiting,
    'exam_changes', (select coalesce(json_agg(name order by name), '[]'::json) from exam_profiles where pending is not null),
    'month_spent_inr', round(coalesce((v_bal->'month'->>'inr')::numeric, 0) * 1.18),
    'month_cap_inr', (v_bal->>'month_cap_inr')::numeric,
    'estimated_left_inr', (v_bal->>'estimated_left_inr')::numeric,
    'balance_entered', coalesce((v_bal->>'balance_inr')::numeric, 0) > 0,
    'low', (v_bal->>'low')::boolean,
    'paused', not coalesce((v_may->>'allowed')::boolean, true),
    'paused_reason', v_may->>'reason');
end $$;
grant execute on function public.attention() to authenticated;

-- ------------------------------------------------------- morning brief ------
-- the brief is built AS him (his id in the request), so it uses exactly the reads his Progress page, today's plan and
-- the parent's Today use — never a second copy of the arithmetic. Each part is caught on its own: one failing read
-- leaves a note, not an empty brief.
create or replace function public.build_coach_brief(p_student uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v uuid := coalesce(p_student, auth.uid());
  v_was text := current_setting('request.jwt.claim.sub', true);
  out jsonb := '{}'::jsonb;
  part jsonb;
begin
  if v is null then raise exception 'not signed in' using errcode = '28000'; end if;
  perform set_config('request.jwt.claim.sub', v::text, true);
  out := jsonb_build_object('built_for', (now() at time zone 'Australia/Melbourne')::date, 'built_at', now(),
                            'name', (select name from profiles where student_id = v));
  begin part := exam_board()::jsonb;   exception when others then part := jsonb_build_object('error', sqlerrm); end;
  out := out || jsonb_build_object('exams', part);
  begin part := today_plan()::jsonb;   exception when others then part := jsonb_build_object('error', sqlerrm); end;
  out := out || jsonb_build_object('plan', jsonb_build_object('headline', part->'headline', 'items', part->'items', 'days_left', part->'days_left', 'error', part->'error'));
  begin part := weekly_review()::jsonb; exception when others then part := jsonb_build_object('error', sqlerrm); end;
  out := out || jsonb_build_object('week', part);
  begin part := practice_status()::jsonb; exception when others then part := jsonb_build_object('error', sqlerrm); end;
  out := out || jsonb_build_object('warmup', jsonb_build_object('today', part->'today', 'habits', part->'habits',
             'formulas_not_strong', (select jsonb_agg(f->>'name') from jsonb_array_elements(coalesce(part->'formulas', '[]'::jsonb)) f where f->>'label' <> 'strong'),
             'error', part->'error'));
  begin part := my_board()::jsonb;     exception when others then part := jsonb_build_object('error', sqlerrm); end;
  out := out || jsonb_build_object('board', jsonb_build_object('tricks', (select jsonb_agg(t->>'title') from jsonb_array_elements(coalesce(part->'tricks', '[]'::jsonb)) t)));
  perform set_config('request.jwt.claim.sub', coalesce(v_was, ''), true);
  return out;
end $$;
revoke execute on function public.build_coach_brief(uuid) from public, anon, authenticated;

create or replace function public.refresh_coach_briefs() returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0; r record;
begin
  for r in select student_id from profiles loop
    insert into coach_brief (student_id, day, brief)
    values (r.student_id, (now() at time zone 'Australia/Melbourne')::date, build_coach_brief(r.student_id))
    on conflict (student_id, day) do update set brief = excluded.brief, built_at = now();
    n := n + 1;
  end loop;
  insert into app_config (key, value) values ('coach_brief_at', now()::text)
  on conflict (key) do update set value = excluded.value;
  return n;
end $$;
revoke execute on function public.refresh_coach_briefs() from public, anon, authenticated;

-- cron runs in UTC; 4:00 am in Melbourne is 17:00 UTC in daylight saving and 18:00 UTC outside it. Both are scheduled
-- and the job runs only when it is the 4 o'clock hour in Melbourne.
create or replace function public.morning_refresh() returns int
language plpgsql security definer set search_path = public as $$
begin
  if extract(hour from now() at time zone 'Australia/Melbourne') <> 4 then return 0; end if;
  return refresh_coach_briefs();
end $$;
revoke execute on function public.morning_refresh() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname in ('coach-brief-nightly', 'coach-brief-4am');
    perform cron.schedule('coach-brief-4am', '0 17,18 * * *', $job$ select public.morning_refresh(); $job$);
  end if;
end $$;

-- when the morning brief last ran, for the card that shows what Ananya is told
create or replace function public.coach_brief_status() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('at', (select value::timestamptz from app_config where key = 'coach_brief_at'),
                           'day', (select max(day) from coach_brief where student_id = coalesce(viewing_student(), auth.uid())));
$$;
grant execute on function public.coach_brief_status() to authenticated;

-- build today's brief now, so it is current from the moment this change goes in
select public.refresh_coach_briefs();
