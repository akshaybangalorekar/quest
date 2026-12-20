-- 195 · the end of a sitting: what he did, how many right, and his PACE against each question's aim
--   session_summary(p_since)  his answers since the sitting began: right, time, how many within the aim, over it,
--                             over twice the aim, too quick to have read it (under 20 s and wrong), per topic,
--                             and the slowest three. The aim is question_budget() — the same as his question's time bar.
-- Read by the app at "5 minutes left", at time up and at Pause; Ananya says it in a line. Safe to re-run.

create or replace function public.session_summary(p_since timestamptz) returns json
language plpgsql stable security definer set search_path = public as $$
declare v uuid := coalesce(viewing_student(), auth.uid()); v_out json;
begin
  if v is null then return null; end if;
  with a as (
    select t.chapter, t.idx, t.ok, t.seconds, t.created_at,
           coalesce((select title from chapters where n = t.chapter), 'Practice') as title,
           greatest(30, coalesce(question_budget(t.chapter, t.idx), 150)) as aim
      from attempts t
     where t.student_id = v and t.created_at >= p_since
  ), timed as (select * from a where seconds is not null and seconds between 1 and 3600)
  select json_build_object(
    'answered', (select count(*) from a),
    'right', (select count(*) from a where ok),
    'minutes', round(coalesce((select sum(seconds) from timed), 0) / 60.0),
    'avg_secs', (select round(avg(seconds)) from timed),
    'avg_aim', (select round(avg(aim)) from timed),
    'within_aim', (select count(*) from timed where seconds <= aim),
    'over_aim', (select count(*) from timed where seconds > aim and seconds <= 2 * aim),
    'way_over', (select count(*) from timed where seconds > 2 * aim),
    'rushed', (select count(*) from timed where seconds < 20 and not ok),
    'pace', (select case when count(*) < 3 then 'too few to tell'
                         when avg(seconds::numeric / aim) <= 0.8 then 'quicker than the aim'
                         when avg(seconds::numeric / aim) <= 1.15 then 'about on the aim'
                         when avg(seconds::numeric / aim) <= 1.6 then 'a bit slower than the aim'
                         else 'much slower than the aim' end from timed),
    'topics', (select coalesce(json_agg(json_build_object('title', title, 'answered', n, 'right', r) order by n desc), '[]'::json)
                 from (select title, count(*) n, count(*) filter (where ok) r from a group by title) x),
    'slowest', (select coalesce(json_agg(json_build_object('title', title, 'secs', seconds, 'aim', aim) order by ratio desc), '[]'::json)
                  from (select title, seconds, aim, seconds::numeric / aim as ratio from timed where seconds > aim
                         order by seconds::numeric / aim desc limit 3) y)
  ) into v_out;
  return v_out;
end $$;
grant execute on function public.session_summary(timestamptz) to authenticated;
