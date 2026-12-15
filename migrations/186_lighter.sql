-- 186: lighter and calmer, so the live app and the quality run never overload the database.
--   exam_board() — read by every screen and every reply from Ananya — counted the questions left once per exam card
--   AND once per part inside bank_parts (about 160 full passes over the bank per call). It now counts once.
--   bank_parts() likewise counts once instead of once per part; an index makes "has he tried this one" fast.
--   today_plan() worked out exam_board() twice (once itself, once again inside plan_basis); now once.
--   run_topup() can be paused: the quality run pauses it for its own duration (setup.sql / teardown.sql), so writing
--   new questions never competes with the tests; it resumes by itself when the pause runs out.
-- Safe to re-run.

create index if not exists attempts_student_question on attempts (student_id, chapter, idx);

create or replace function public.bank_parts(v uuid)
returns table (family text, part text, ord bigint, subject text, left_ int, has_topics boolean, days_left int)
language sql stable security definer set search_path = public as $$
  with bl as materialized (select * from bank_left(v)),               -- once, not once per part
       st as materialized (select x.key as family, coalesce(s.section, 'Mathematics') as part, s.subject
                             from strands s join exams x on x.id = s.exam_id where s.source = 'book')
  select p.family, e->>'part', o,
         coalesce((select mode() within group (order by st.subject) from st where st.family = p.family and st.part = e->>'part'), 'maths'),
         coalesce((select sum(l.left_) from bl l where l.family = p.family and l.section = e->>'part'), 0)::int,
         exists (select 1 from st where st.family = p.family and st.part = e->>'part'),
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
  with bl as materialized (select * from bank_left(v)),          -- once, not once per card and per part
       bp as materialized (select * from bank_parts(v)),
       ex as (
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
                'ready', coalesce((select sum(l.ready) from bl l where l.family = c.family), 0),
                'left', coalesce((select sum(l.left_) from bl l where l.family = c.family and l.subject <> 'writing'), 0),
                'parts', (select coalesce(json_agg(json_build_object('part', p.part, 'left', p.left_, 'low', p.left_ < case when p.subject = 'writing' then 3 else 15 end) order by p.ord), '[]'::json)
                            from bp p where p.family = c.family))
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

drop function if exists public.plan_basis();
create or replace function public.plan_basis(p_board json default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare b json := coalesce(p_board, exam_board()); nx json; out jsonb;
begin
  select e into nx from json_array_elements(b->'exams') e
   where (e->>'days_left') is not null and (e->>'days_left')::int >= 0 order by (e->>'days_left')::int limit 1;
  select jsonb_build_object(
    'exam', nx->>'name',
    'sections', coalesce((select jsonb_agg(jsonb_build_object('part', x->>'part', 'minutes', nullif(x->>'minutes', '')::int,
                    'official', coalesce(x->>'from', 'official') = 'official',
                    'weight', section_weight(nx->>'family', x->>'part'),
                    'strong', (select count(*) from json_array_elements(nx->'topics') t where coalesce(t->>'section', 'Mathematics') = x->>'part' and t->>'label' = 'strong'),
                    'topics', (select count(*) from json_array_elements(nx->'topics') t where coalesce(t->>'section', 'Mathematics') = x->>'part')))
                  from exam_profiles p, jsonb_array_elements(p.sections) x
                 where p.family = nx->>'family' and coalesce((x->>'practised')::boolean, true)), '[]'::jsonb),
    'evidence', coalesce((select jsonb_agg(jsonb_build_object('key', e.key, 'claim', e.claim, 'quote', e.quote, 'source', e.source,
                    'url', e.url, 'kind', e.kind, 'checked_on', to_char(e.checked_on, 'DD Mon YYYY')) order by e.kind <> 'official', e.id)
                  from plan_evidence e
                 where not e.key like 'format:%' or e.key = 'format:' || coalesce(nx->>'family', '')), '[]'::jsonb))
  into out;
  return out;
end $$;
grant execute on function public.plan_basis(json) to authenticated;

create or replace function public.run_topup(p_max int default 4) returns int
language plpgsql security definer set search_path = public as $$
declare
  v uuid := (select student_id from guardians g join profiles pr using (student_id)
              where pr.name not like 'QA%' order by g.created_at limit 1);
  tok text := (select value from app_config where key = 'drain_token');
  r record; n int := 0; ask int;
begin
  if v is null or tok is null then return 0; end if;
  if not coalesce((may_call_model()->>'allowed')::boolean, false) then return 0; end if;
  -- paused (the quality run sets this, so its tests never compete with question writing for the database)
  if coalesce((select nullif(value, '')::timestamptz from app_config where key = 'topup_paused_until'), '-infinity') > now() then return 0; end if;
  for r in
    select * from bank_parts(v) b
     where b.has_topics and b.left_ < case when b.subject = 'writing' then 3 else 20 end
       and coalesce(b.days_left, 0) >= 0
       and not exists (select 1 from question_topups q where q.student_id = v and q.exam = b.family || ' · ' || b.part
                         and q.at > now() - interval '45 minutes')
     order by b.days_left nulls last, b.ord
     limit greatest(1, p_max)
  loop
    ask := case r.subject when 'reading' then 5 when 'writing' then 2 else 12 end;
    insert into question_topups (student_id, exam, asked_for, made, reason)
    values (v, r.family || ' · ' || r.part, ask, 0, 'asked automatically: ' || r.left_ || ' new left (below 20)');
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

create or replace function public.today_plan() returns json
language plpgsql stable security definer set search_path = public as $$
declare
  v uuid := coalesce(viewing_student(), auth.uid());
  d date := (now() at time zone 'Australia/Melbourne')::date;
  b json; ps json; nx json; fam text; dl int; phase text; head text;
  items jsonb := '[]'::jsonb; budget int; used int := 0; ntopics int; nq int;
  r record; parts json; best int; bestscore numeric; i int; s numeric; rule text := null;
  weak text; fdue int; done_t int; wr jsonb;
  last_day date; gap int; active14 int; weekly int; per_week numeric; daily int; ev jsonb; notstrong int; sessions numeric; per numeric; pace jsonb := null;
begin
  if v is null then return json_build_object('items', '[]'::json); end if;
  b := exam_board();
  ps := practice_status();
  -- the nearest exam with a date still ahead
  select e into nx from json_array_elements(b->'exams') e
   where (e->>'days_left') is not null and (e->>'days_left')::int >= 0 order by (e->>'days_left')::int limit 1;
  fam := nx->>'family'; dl := (nx->>'days_left')::int;
  phase := case when dl is null then 'build' when dl = 0 then 'exam' when dl <= 3 then 'light'
                when dl <= 14 then 'sharpen' when dl <= 42 then 'strengthen' else 'build' end;
  head := case phase
    when 'exam' then format('%s is today. No new work today — good luck!', nx->>'name')
    when 'light' then format('%s is in %s day%s. Keep it light: the warm-up, one short timed part, and an early night.', nx->>'name', dl, case when dl = 1 then '' else 's' end)
    when 'sharpen' then format('%s is in %s days. This week is about exam speed: timed parts, and tidying up the topics that are nearly there.', nx->>'name', dl)
    when 'strengthen' then format('%s is in %s days. Strengthen the weakest topics, and sit one timed part each week.', nx->>'name', dl)
    else case when nx is null then 'No exam date is set yet, so today builds up the topics that are not strong.'
              else format('%s is %s days away. Time to build up the topics that are not strong yet.', nx->>'name', dl) end end;
  -- how long a day is: the weekly time the preparation guides recommend (plan_evidence), shared over the days he
  -- actually practises (his last 14 days, at least 2 a week), between 30 and 75 minutes; lighter in the final week
  weekly := coalesce((select value::int from plan_evidence where key = 'weekly_minutes' order by id limit 1), 240);
  select count(distinct (a.created_at at time zone 'Australia/Melbourne')::date) into active14
    from attempts a where a.student_id = v and a.created_at > now() - interval '14 days';
  per_week := greatest(2, coalesce(active14, 0) / 2.0);
  daily := least(75, greatest(30, round(weekly / per_week)));
  budget := case phase when 'exam' then 0 when 'light' then 20
                       when 'sharpen' then case when dl <= 7 then least(daily, 40) else daily end else daily end;
  -- he does not practise every day: the plan is worked out fresh each day from where he is, never a schedule to
  -- catch up on. After a gap it welcomes him back, starts with a short review and keeps the day shorter.
  select max(x) into last_day from (
    select max((a.created_at at time zone 'Australia/Melbourne')::date) as x from attempts a where a.student_id = v
    union all select max((t.at at time zone 'Australia/Melbourne')::date) from table_drill t where t.student_id = v) z;
  gap := case when last_day is null then null else d - last_day end;
  if gap >= 3 and phase <> 'exam' then
    head := format('Welcome back — %s days since the last practice. ', gap) || head;
    budget := least(budget, 40);
  end if;
  ntopics := case phase when 'build' then 3 when 'strengthen' then 2 when 'sharpen' then 1 else 0 end;
  nq := case phase when 'sharpen' then 8 else 10 end;

  if phase = 'exam' then
    return json_build_object('phase', phase, 'headline', head, 'exam', nx->>'name', 'family', fam, 'days_left', dl,
                             'minutes', 0, 'items', '[]'::json, 'rule', null);
  end if;

  -- 1. the warm-up: tables to 30 and the formulas due today
  select string_agg(x->>'table' || '×', ', ') into weak
    from (select x from json_array_elements(ps->'tables') x where x->>'label' <> 'strong'
           order by (x->>'label' = 'scope'), (x->>'table')::int limit 3) z;
  fdue := coalesce(json_array_length(warmup_plan()->'formulas'), 0);
  items := items || jsonb_build_object('kind', 'warmup', 'title', 'Warm-up: tables and formulas', 'minutes', 3,
    'why', concat_ws(' · ', case when weak is not null then 'tables not yet strong: ' || weak else 'keeps tables to 30 fast' end,
                     case when fdue > 0 then fdue || ' formula' || case when fdue = 1 then '' else 's' end || ' due for a recap' end),
    'action', 'startWarmup', 'target', 12, 'done', coalesce((ps->'today'->>'tables')::int, 0),
    'finished', coalesce((ps->'today'->>'tables')::int, 0) >= 10);
  used := 3;

  -- 2. a mistake he keeps making (3+ times in 30 days): ten minutes on it, with his working shown
  select w.slip_family as fam_, count(*) as times, min(w.created_at) as since into r
    from working_reviews w where w.student_id = v and w.slip_family is not null and w.slip_family not in ('other', 'no working shown')
     and w.created_at > now() - interval '30 days' group by w.slip_family having count(*) >= 3 order by count(*) desc limit 1;
  if r.fam_ is not null and phase <> 'light' then
    items := items || jsonb_build_object('kind', 'mistake', 'title', 'Fix a habit: ' || r.fam_, 'minutes', 8,
      'why', format('made %s times since %s, in photos of the working', r.times, to_char(r.since at time zone 'Australia/Melbourne', 'DD Mon')),
      'action', 'planTalk', 'a0', 'mistake', 'a1', r.fam_, 'target', 3,
      'done', (select count(*) from working_reviews w where w.student_id = v and (w.created_at at time zone 'Australia/Melbourne')::date = d),
      'finished', exists (select 1 from working_reviews w where w.student_id = v and (w.created_at at time zone 'Australia/Melbourne')::date = d
                                                          and coalesce(w.slip_family, '') <> r.fam_));
    used := used + 8;
  end if;

  -- after a gap: a short review of the topic he last worked on, before anything new
  if gap >= 3 then
    select a.chapter as n, regexp_replace(s.title, '^.*·\s*', '') as title, max(a.created_at) as at into r
      from attempts a join strands s on s.n = a.chapter and s.source = 'book'
     where a.student_id = v and a.ok is not null group by a.chapter, s.title order by max(a.created_at) desc limit 1;
    if r.n is not null then
      done_t := (select count(*) from attempts a where a.student_id = v and a.chapter = r.n and a.ok is not null
                  and (a.created_at at time zone 'Australia/Melbourne')::date = d);
      items := items || jsonb_build_object('kind', 'review', 'title', format('Warm back up: %s — 6 questions', r.title), 'minutes', 8,
        'why', format('last practised on %s; a short run brings it back before anything new', to_char(r.at at time zone 'Australia/Melbourne', 'DD Mon')),
        'action', 'startChapter', 'a0', r.n, 'target', 6, 'done', done_t, 'finished', done_t >= 6);
      used := used + 8;
      ntopics := greatest(ntopics - 1, 0);
    end if;
  end if;

  -- writing (decided first, so its time is kept free), when a paper has a written part and he has not written for a while
  if fam is not null and phase <> 'light' and coalesce(gap, 0) < 3 then
    parts := coalesce(parts, exam_parts(fam));
    for i in 0 .. coalesce(json_array_length(parts), 0) - 1 loop
      if (parts->i->>'writing')::boolean and not exists (
           select 1 from writing_pieces w where w.student_id = v
              and w.created_at > now() - case phase when 'sharpen' then interval '4 days' else interval '7 days' end
              and (w.created_at at time zone 'Australia/Melbourne')::date < d) then
        wr := jsonb_build_object('kind', 'writing', 'title', format('Write: %s', nx->>'name'), 'minutes', coalesce((parts->i->>'minutes')::int, 25),
          'why', coalesce('last piece written on ' || (select to_char(max(w.created_at) at time zone 'Australia/Melbourne', 'DD Mon') from writing_pieces w where w.student_id = v),
                          'no writing practised yet') || format(' · %s has a written part', nx->>'name'),
          'action', 'startPart', 'a0', fam, 'a1', i, 'target', 1,
          'done', (select count(*) from writing_pieces w where w.student_id = v and (w.created_at at time zone 'Australia/Melbourne')::date = d),
          'finished', exists (select 1 from writing_pieces w where w.student_id = v and (w.created_at at time zone 'Australia/Melbourne')::date = d));
        budget := budget - coalesce((parts->i->>'minutes')::int, 25);
        exit;
      end if;
    end loop;
  end if;

  -- 3. the topics that matter most now
  for r in
    select * from (
      select distinct on (lower(t->>'title')) t->>'title' as title, (t->>'n')::int as n, e->>'name' as ename, e->>'family' as efam,
             (t->>'tried')::int as tried, (t->>'right')::int as rgt, t->>'label' as label, (e->>'days_left')::int as edl,
             (case when e->>'days_left' is null then 0.15 when (e->>'days_left')::int < 0 then 0 else 1 / (1 + (e->>'days_left')::numeric / 14) end) *
             (case t->>'label' when 'practice' then case when coalesce((t->>'tried')::int, 0) = 0 then 0.95 when (t->>'tried')::int < 5 then 0.9 else 1.0 end
                               when 'scope' then 0.6 else 0.05 end) *
             section_weight(e->>'family', coalesce(t->>'section', 'Mathematics')) *
             -- the guides: most of the week on the weak sections; a section that is already mostly strong counts half
             (case when section_strong_share(e, coalesce(t->>'section', 'Mathematics')) >= 0.7 then 0.5 else 1 end) as score,
             coalesce(t->>'section', 'Mathematics') as sec, section_weight(e->>'family', coalesce(t->>'section', 'Mathematics')) as sw
        from json_array_elements(b->'exams') e, json_array_elements(e->'topics') t
       where coalesce((e->>'days_left')::int, 999) >= 0 and t->>'label' <> 'strong'
         and (t->>'n')::int not in (select (x->>'a0')::int from jsonb_array_elements(items) x where x->>'action' = 'startChapter')
       order by lower(t->>'title'), 9 desc) z
     order by score desc, tried desc limit ntopics
  loop
    exit when used + round(nq * 1.5) > budget;
    done_t := (select count(*) from attempts a where a.student_id = v and a.chapter = r.n and a.ok is not null
                and (a.created_at at time zone 'Australia/Melbourne')::date = d);
    items := items || jsonb_build_object('kind', 'topic', 'title', format('%s — %s questions', r.title, nq), 'minutes', round(nq * 1.5),
      'why', concat_ws(' · ',
        case when coalesce(r.tried, 0) = 0 then 'not started yet'
             when r.label = 'practice' and r.tried < 5 then format('only %s tried so far', r.tried)
             else format('%s of the last %s right (%s)', r.rgt, r.tried, case r.label when 'practice' then 'Needs more practice' else 'Scope for improvement' end) end,
        case when r.sw >= 1.2 then format('%s is the biggest part of the paper', r.sec) end,
        case when r.edl is null then r.ename || ' (no date yet)'
             when r.efam = fam then format('%s in %s days, the nearest exam', r.ename, r.edl)
             else format('%s in %s days', r.ename, r.edl) end),
      'action', 'startChapter', 'a0', r.n, 'target', nq, 'done', done_t, 'finished', done_t >= nq);
    used := used + round(nq * 1.5);
  end loop;

  -- the guides: two or three full practice papers in the last six weeks, on a weekend morning at the exam's start time
  if fam is not null and dl between 4 and 42 and coalesce(gap, 0) < 3
     and extract(isodow from d) in (6, 7)
     and (select count(distinct (m.started_at at time zone 'Australia/Melbourne')::date) from exam_mocks m
           where m.student_id = v and m.kind = 'mock' and m.started_at > now() - interval '42 days'
             and (select count(*) from exam_mocks m2 where m2.student_id = v and m2.kind = 'mock'
                   and (m2.started_at at time zone 'Australia/Melbourne')::date = (m.started_at at time zone 'Australia/Melbourne')::date) >= 3) < 3
     and not exists (select 1 from exam_mocks m where m.student_id = v and m.kind = 'mock' and m.started_at > now() - interval '6 days') then
    items := jsonb_build_array(items->0) || jsonb_build_object('kind', 'paper', 'title', format('Full practice paper: %s, all parts in order', nx->>'name'),
      'minutes', coalesce((select sum((x->>'minutes')::int) from json_array_elements(exam_parts(fam)) x), 120),
      'why', format('%s days left: the preparation guides suggest two or three full papers in the last six weeks, on a weekend morning at the exam''s start time', dl),
      'action', 'wholePaper', 'a0', fam, 'target', 1, 'done', 0, 'finished', false);
    return json_build_object('phase', phase, 'headline', head || ' Today is a full practice paper — like the real thing.', 'exam', nx->>'name',
      'family', fam, 'days_left', dl, 'minutes', 3 + coalesce((select sum((x->>'minutes')::int) from json_array_elements(exam_parts(fam)) x), 120),
      'items', items, 'rule', null, 'pace', null, 'days_since', gap, 'basis', plan_basis(b),
      'next', (select x from jsonb_array_elements(items) x where not (x->>'finished')::boolean limit 1));
  end if;

  -- 4. a timed part of the nearest paper, at exam speed (weekly when strengthening, every other day when sharpening)
  if fam is not null and phase in ('strengthen', 'sharpen', 'light') and coalesce(gap, 0) < 3   -- not on a welcome-back day
     and not exists (select 1 from exam_mocks m join strands s on s.n = nullif(split_part(m.scope, ',', 1), '')::int
                       join exams x on x.id = s.exam_id
                      where m.student_id = v and m.kind = 'mock' and x.key = fam and m.scope ~ '^\d'
                        and m.started_at > now() - case phase when 'strengthen' then interval '7 days' when 'sharpen' then interval '2 days' else interval '1 day' end
                        and (m.started_at at time zone 'Australia/Melbourne')::date < d) then
    parts := exam_parts(fam);
    best := null; bestscore := 99;
    for i in 0 .. coalesce(json_array_length(parts), 0) - 1 loop
      continue when (parts->i->>'writing')::boolean or json_array_length(parts->i->'chapters') = 0;
      -- the part whose topics are weakest
      select avg(case t->>'label' when 'strong' then 1 when 'scope' then 0.5 else 0 end) into s
        from json_array_elements(nx->'topics') t where (t->>'n')::int in (select (c)::text::int from json_array_elements(parts->i->'chapters') c);
      if coalesce(s, 0) < bestscore then bestscore := coalesce(s, 0); best := i; end if;
    end loop;
    if best is not null and (phase <> 'light' or dl >= 2) then
      items := items || jsonb_build_object('kind', 'timed', 'title', format('Timed: %s — %s', nx->>'name', parts->best->>'part'),
        'minutes', coalesce((parts->best->>'minutes')::int, 20),
        'why', case phase when 'strengthen' then format('one timed part a week, %s days out', dl)
                          when 'sharpen' then format('%s days left: practise at exam speed', dl)
                          else 'a short run at exam speed keeps the timing fresh' end ||
               case when bestscore < 0.5 then ' · its topics are the least strong' else '' end,
        'action', 'startPart', 'a0', fam, 'a1', best, 'target', 1,
        'done', (select count(*) from exam_mocks m where m.student_id = v and m.kind = 'mock'
                   and (m.started_at at time zone 'Australia/Melbourne')::date = d),
        'finished', exists (select 1 from exam_mocks m where m.student_id = v and m.kind = 'mock' and m.submitted_at is not null
                   and (m.started_at at time zone 'Australia/Melbourne')::date = d));
      used := used + coalesce((parts->best->>'minutes')::int, 20);
    end if;
  end if;

  -- in the last two weeks a timed part and a written piece take turns, so a day stays under about an hour
  if wr is not null and not (phase = 'sharpen' and items @> '[{"kind":"timed"}]'::jsonb) then items := items || wr; used := used + (wr->>'minutes')::int; end if;

  -- strong, but not touched for three weeks: a quick check so it does not fade before the exam
  if phase in ('build', 'strengthen', 'sharpen') and used + 8 <= budget + 5 then
    select t->>'title' as title, (t->>'n')::int as n, e->>'name' as ename, la.at into r
      from json_array_elements(b->'exams') e, json_array_elements(e->'topics') t,
           lateral (select max(a.created_at) as at from attempts a where a.student_id = v and a.chapter = (t->>'n')::int) la
     where t->>'label' = 'strong' and coalesce((e->>'days_left')::int, 999) >= 0 and la.at < now() - interval '21 days'
     order by coalesce((e->>'days_left')::int, 999), la.at limit 1;
    if r.n is not null then
      done_t := (select count(*) from attempts a where a.student_id = v and a.chapter = r.n and a.ok is not null
                  and (a.created_at at time zone 'Australia/Melbourne')::date = d);
      items := items || jsonb_build_object('kind', 'topic', 'title', format('Keep it fresh: %s — 5 questions', r.title), 'minutes', 8,
        'why', format('Strong, but last practised %s days ago · %s — a quick check stops it fading', d - (r.at at time zone 'Australia/Melbourne')::date, r.ename),
        'action', 'startChapter', 'a0', r.n, 'target', 5, 'done', done_t, 'finished', done_t >= 5);
      used := used + 8;
    end if;
  end if;

  -- the pace, for his parents: at the rate he has been practising, is there time for the topics not yet strong?
  if dl is not null and dl > 0 then
    select count(*) into notstrong from json_array_elements(nx->'topics') t where t->>'label' <> 'strong';
    sessions := round(dl * greatest(active14, 1) / 14.0, 1);
    per := round(notstrong / greatest(sessions, 1), 1);
    pace := jsonb_build_object('active_days_14', active14, 'sessions_left', sessions, 'not_strong', notstrong, 'per_session', per,
      'verdict', case when notstrong = 0 then 'on track' when per <= 0.5 then 'on track' when per <= 1 then 'tight' else 'behind' end,
      'note', format('He practised on %s of the last 14 days. At that rate there are about %s sessions before %s, for %s topics not yet strong (%s per session) — %s.',
        active14, sessions, nx->>'name', notstrong, per,
        case when notstrong = 0 then 'on track'
             when per <= 0.5 then 'on track'
             when per <= 1 then 'tight: 4 or 5 sessions a week would make it comfortable'
             else format('behind: about %s sessions a week are needed', least(7, greatest(3, ceil(notstrong * 2.0 / greatest(dl, 1) * 7)))) end));
  end if;

  -- one rule for the day, from his habits
  if coalesce((ps->'habits'->>'multi_step')::int, 0) >= 3
     and (ps->'habits'->>'with_working')::numeric / greatest((ps->'habits'->>'multi_step')::numeric, 1) < 0.6 then
    rule := format('Show the working on every question with more than one step — last week it was shown on %s of %s.',
                   ps->'habits'->>'with_working', ps->'habits'->>'multi_step');
  elsif coalesce((ps->'habits'->>'too_fast_wrong')::int, 0) >= 3 then
    rule := format('Slow down on long questions: %s were answered in under 20 seconds and wrong last week.', ps->'habits'->>'too_fast_wrong');
  end if;

  return json_build_object('phase', phase, 'headline', head, 'exam', nx->>'name', 'family', fam, 'days_left', dl,
    'minutes', used, 'items', items, 'rule', rule, 'pace', pace, 'days_since', gap,
    'basis', plan_basis(b) || jsonb_build_object('daily_minutes', daily, 'weekly_minutes', weekly, 'days_a_week', per_week),
    'next', (select x from jsonb_array_elements(items) x where not (x->>'finished')::boolean limit 1));
end $$;
grant execute on function public.today_plan() to authenticated;
