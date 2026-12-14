-- ============================================================================
-- 176_bank_left.sql
-- How many questions are left for him, from one function, shown to him and to a parent:
--   bank_left(v)    per exam and part: ready questions (checked, answer stored) and how many he has never tried;
--                   for writing, the prompts he has not written to yet
--   bank_parts(v)   the same per part of each paper, in the paper's order (for the cards and for the top-up)
--   exam_board()    gains ready, left and parts[] per exam (same read for Home, the exam page and the parent)
--   exam_parts()    gains left per part
--   run_topup()     every hour: when a part has fewer than 15 new questions left (3 prompts for writing), Ananya writes more for it —
--                   nearest exam first, at most two parts an hour, never the same part twice in three hours,
--                   and only when the AI limits allow it. Nobody has to press anything.
-- Run once. Safe to re-run.
-- ============================================================================

create or replace function public.bank_left(v uuid)
returns table (family text, section text, subject text, ready int, left_ int)
language sql stable security definer set search_path = public as $$
  select x.key,
         coalesce(s.section, case when s.source = 'book' then 'Mathematics' else 'Your papers' end),
         coalesce(s.subject, 'maths'),
         count(*)::int,
         (count(*) filter (where case when coalesce(s.subject, 'maths') = 'writing'
                 then not exists (select 1 from writing_pieces w where w.student_id = v and w.prompt = p.prompt)
                 else not exists (select 1 from attempts a where a.student_id = v and a.chapter = p.chapter and a.idx = p.idx) end))::int
    from problems p
    join strands s on s.n = p.chapter
    join exams x on x.id = s.exam_id
    left join problem_answers pa on pa.chapter = p.chapter and pa.idx = p.idx
   where p.status in ('cleared', 'provisional')
     and (coalesce(s.subject, 'maths') = 'writing' or coalesce(btrim(pa.answer), '') <> '')
   group by 1, 2, 3;
$$;

create or replace function public.bank_parts(v uuid)
returns table (family text, part text, ord bigint, subject text, left_ int, has_topics boolean, days_left int)
language sql stable security definer set search_path = public as $$
  select p.family, e->>'part', o,
         coalesce((select mode() within group (order by s.subject) from strands s join exams x on x.id = s.exam_id
                    where x.key = p.family and s.source = 'book' and coalesce(s.section, 'Mathematics') = e->>'part'), 'maths'),
         coalesce((select sum(l.left_) from bank_left(v) l where l.family = p.family and l.section = e->>'part'), 0)::int,
         exists (select 1 from strands s join exams x on x.id = s.exam_id
                  where x.key = p.family and s.source = 'book' and coalesce(s.section, 'Mathematics') = e->>'part'),
         (select min(c.sits_on) - (now() at time zone 'Australia/Melbourne')::date from exam_calendar c
           where c.student_id = v and p.cal_match is not null and c.exam ~* p.cal_match
             and c.sits_on >= (now() at time zone 'Australia/Melbourne')::date)
    from exam_profiles p, jsonb_array_elements(p.sections) with ordinality as x(e, o)
   where coalesce((e->>'practised')::boolean, true);
$$;

create or replace function public.exam_board() returns json
language plpgsql stable security definer set search_path = public as $$
declare
  v uuid := coalesce(viewing_student(), auth.uid());
  d date := (now() at time zone 'Australia/Melbourne')::date;
  out json;
begin
  if v is null then return json_build_object('exams', '[]'::json); end if;
  with ex as (
    select p.family, coalesce(p.card_name, p.name) as name, coalesce(p.badge, upper(left(p.family, 3))) as badge,
           coalesce(p.colour, '#6B6A63') as colour, coalesce(p.ord, 99) as ord, x.id as exam_id,
           cal.exam as calendar_exam, cal.sits_on as exam_on, cal.date_status,
           round_start(v, p.family) as rs
      from exam_profiles p
      left join exams x on x.key = p.family
      left join lateral (
        select c.exam, c.sits_on, c.date_status from exam_calendar c
         where c.student_id = v and p.cal_match is not null and c.exam ~* p.cal_match
         order by (c.sits_on >= d) desc nulls last, c.sits_on limit 1) cal on true
  ),
  tp as (
    select e.family, s.n, regexp_replace(s.title, '^.*·\s*', '') as title, coalesce(s.subject, 'maths') as subject,
           s.section, lt.tried, lt.rgt, topic_label(lt.rgt, lt.tried) as label
      from ex e
      join strands s on s.exam_id = e.exam_id and s.source = 'book' and s.title !~* 'to be sorted'
                    and coalesce(s.subject, 'maths') <> 'writing'   -- writing has no right or wrong: it is shown as pieces
      cross join lateral last_ten(v, s.n, e.rs) lt
  ),
  cards as (
    select e.*,
           case when e.exam_on is null then null else e.exam_on - d end as days_left,
           (select d - max((a.created_at at time zone 'Australia/Melbourne')::date)
              from attempts a join strands s on s.n = a.chapter
             where a.student_id = v and s.exam_id = e.exam_id) as days_since,
           (select coalesce(json_agg(json_build_object('n', t.n, 'title', t.title, 'subject', t.subject, 'section', t.section,
                     'tried', t.tried, 'right', t.rgt, 'label', t.label) order by t.subject <> 'maths', t.n), '[]'::json)
              from tp t where t.family = e.family) as topics,
           (select count(*) from tp t where t.family = e.family and t.label = 'strong') as strong,
           (select count(*) from tp t where t.family = e.family) as total
      from ex e
  )
  select json_build_object(
    'today', (select json_build_object('answered', count(*), 'right', count(*) filter (where ok))
                from attempts where student_id = v and ok is not null
                 and (created_at at time zone 'Australia/Melbourne')::date = d),
    'week', (select json_build_object('answered', count(*),
                     'right_pct', case when count(*) = 0 then null else round(100.0 * count(*) filter (where ok) / count(*)) end)
               from attempts where student_id = v and ok is not null and created_at > now() - interval '7 days'),
    'streak', coalesce((select streak_days from profiles where student_id = v), 0),
    'exams', (select coalesce(json_agg(json_build_object(
                'family', c.family, 'name', c.name, 'badge', c.badge, 'colour', c.colour,
                'calendar_exam', coalesce(c.calendar_exam, c.name), 'exam_on', c.exam_on, 'date_status', c.date_status,
                'days_left', c.days_left, 'days_since', c.days_since,
                'round_from', case when c.rs = '-infinity'::timestamptz then null else c.rs end,
                'topics', c.topics, 'strong', c.strong, 'total', c.total,
                'ready', coalesce((select sum(l.ready) from bank_left(v) l where l.family = c.family), 0),
                'left', coalesce((select sum(l.left_) from bank_left(v) l where l.family = c.family and l.subject <> 'writing'), 0),
                'parts', (select coalesce(json_agg(json_build_object('part', p.part, 'left', p.left_, 'low', p.left_ < case when p.subject = 'writing' then 3 else 15 end) order by p.ord), '[]'::json)
                            from bank_parts(v) p where p.family = c.family))
              order by (c.days_left is null or c.days_left < 0), c.days_left, c.ord), '[]'::json) from cards c),
    'work_on', (select coalesce(json_agg(json_build_object('n', w.n, 'title', w.title, 'family', w.family,
                    'tried', w.tried, 'right', w.rgt) order by w.ratio, w.tried desc), '[]'::json)
                  from (select * from (
                          select distinct on (tp.n) tp.n, tp.title, tp.family, tp.tried, tp.rgt,
                                 tp.rgt::numeric / greatest(tp.tried, 1) as ratio
                            from tp where tp.tried >= 3 and tp.label <> 'strong' order by tp.n) w1
                        order by w1.ratio, w1.tried desc limit 3) w)
  ) into out;
  return out;
end $$;
grant execute on function public.exam_board() to authenticated;

-- the parts of a paper, now with how many new questions each has left for him
create or replace function public.exam_parts(p_family text) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object(
           'part', e->>'part', 'minutes', (e->>'minutes')::int, 'questions', (e->>'questions')::int,
           'answers', e->>'answers',
           'estimate', coalesce(e->>'from', 'official') <> 'official' or e->>'count_from' is not null,
           'writing', e->>'part' = 'Written expression',
           'left', coalesce((select bp.left_ from bank_parts(coalesce(viewing_student(), auth.uid())) bp
                              where bp.family = p.family and bp.part = e->>'part'), 0),
           'chapters', coalesce((select json_agg(s.n order by s.n) from strands s join exams x on x.id = s.exam_id
                                   where x.key = p.family and s.source = 'book'
                                     and coalesce(s.section, 'Mathematics') = e->>'part'), '[]'::json))
         order by o), '[]'::json)
  from exam_profiles p, jsonb_array_elements(p.sections) with ordinality as x(e, o)
  where p.family = p_family and coalesce((e->>'practised')::boolean, true);
$$;
grant execute on function public.exam_parts(text) to authenticated;

-- the hourly top-up: parts running low get new questions, nearest exam first
create or replace function public.run_topup(p_max int default 2) returns int
language plpgsql security definer set search_path = public as $$
declare
  v uuid := (select student_id from guardians g join profiles pr using (student_id)
              where pr.name not like 'QA%' order by g.created_at limit 1);
  tok text := (select value from app_config where key = 'drain_token');
  r record; n int := 0; ask int;
begin
  if v is null or tok is null then return 0; end if;
  if not coalesce((may_call_model()->>'allowed')::boolean, false) then return 0; end if;
  for r in
    select * from bank_parts(v) b
     where b.has_topics and b.left_ < case when b.subject = 'writing' then 3 else 15 end
       and not exists (select 1 from question_topups q where q.student_id = v and q.exam = b.family || ' · ' || b.part
                         and q.at > now() - interval '3 hours')
     order by b.days_left nulls last, b.ord
     limit greatest(1, p_max)
  loop
    ask := case r.subject when 'reading' then 5 when 'writing' then 2 else 10 end;
    insert into question_topups (student_id, exam, asked_for, made, reason)
    values (v, r.family || ' · ' || r.part, ask, 0, 'asked automatically: ' || r.left_ || ' new left');
    perform net.http_post(
      url := 'https://xvfiakmsspnkxhsvctbm.supabase.co/functions/v1/make-questions',
      headers := jsonb_build_object('Content-Type', 'application/json'),
      body := jsonb_build_object('token', tok, 'student', v, 'exam', r.family, 'subject', r.subject,
                                 'section', r.part, 'count', ask, 'auto', true),
      timeout_milliseconds := 150000);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.run_topup(int) from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron')
     and exists (select 1 from pg_extension where extname = 'pg_net') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'quest-topup';
    perform cron.schedule('quest-topup', '23 * * * *', $job$ select public.run_topup(2); $job$);
  end if;
end $$;
