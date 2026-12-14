-- 184: the last gaps.
--  1. New questions are written automatically the moment a part of a paper falls below 20 new questions for him
--     (writing: below 3) — after any answer he gives, and every 10 minutes as a safety net. Nothing to press.
--  2. A question he thinks is wrong can be reported from the card: it is taken away from him at once and goes to
--     the parent's review list with his reason.
--  3. today_plan() for a child who does not practise every day: it is worked out fresh each day (never a schedule
--     to catch up on); after 3+ days away it says welcome back, starts with a short review of the last topic and
--     keeps the day under 40 minutes; strong topics untouched for 3 weeks get a quick "keep it fresh" check; and
--     the parent sees the pace — at his recent rate, are there enough sessions left for the topics not yet strong.
-- Safe to re-run.

-- 1. the top-up: 20, not 15; sooner (cooldown 45 minutes, not 3 hours); more parts at a time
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

-- after he answers, look (at most every 3 minutes) — an answer is never held up or lost because of this
create or replace function public.topup_after_answer() returns trigger
language plpgsql security definer set search_path = public as $$
declare last_at timestamptz;
begin
  begin
    select nullif(value, '')::timestamptz into last_at from app_config where key = 'topup_poked_at';
    if last_at is null or last_at < now() - interval '3 minutes' then
      insert into app_config (key, value) values ('topup_poked_at', now()::text)
        on conflict (key) do update set value = excluded.value;
      perform run_topup(2);
    end if;
  exception when others then
    raise warning 'top-up after an answer was skipped: %', sqlerrm;
  end;
  return null;
end $$;
drop trigger if exists topup_after_answer on attempts;
create trigger topup_after_answer after insert on attempts for each statement execute function public.topup_after_answer();

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron')
     and exists (select 1 from pg_extension where extname = 'pg_net') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'quest-topup';
    perform cron.schedule('quest-topup', '*/10 * * * *', $job$ select public.run_topup(4); $job$);
  end if;
end $$;

-- 2. "this question looks wrong": off his list at once, onto the parent's review list with his words
create table if not exists public.question_reports (
  id bigserial primary key,
  student_id uuid references auth.users(id) on delete cascade,
  chapter int not null, idx int not null,
  reason text, by_parent boolean default false,
  at timestamptz default now()
);
alter table public.question_reports enable row level security;

create or replace function public.report_question(p_chapter int, p_idx int, p_reason text default null) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := coalesce(viewing_student(), auth.uid()); who text := case when is_parent() then 'a parent' else 'Atharv' end;
begin
  if v is null then raise exception 'not signed in'; end if;
  if not exists (select 1 from problems where chapter = p_chapter and idx = p_idx) then raise exception 'no such question'; end if;
  insert into question_reports (student_id, chapter, idx, reason, by_parent) values (v, p_chapter, p_idx, left(p_reason, 300), is_parent());
  update problems set status = 'failed',
         status_note = format('Reported by %s: %s', who, coalesce(nullif(btrim(p_reason), ''), 'something is wrong with it'))
   where chapter = p_chapter and idx = p_idx;
  return json_build_object('ok', true);
end $$;
grant execute on function public.report_question(int, int, text) to authenticated;

-- 3. the plan
create or replace function public.today_plan() returns json
language plpgsql stable security definer set search_path = public as $$
declare
  v uuid := coalesce(viewing_student(), auth.uid());
  d date := (now() at time zone 'Australia/Melbourne')::date;
  b json; ps json; nx json; fam text; dl int; phase text; head text;
  items jsonb := '[]'::jsonb; budget int; used int := 0; ntopics int; nq int;
  r record; parts json; best int; bestscore numeric; i int; s numeric; rule text := null;
  weak text; fdue int; done_t int; wr jsonb;
  last_day date; gap int; active14 int; notstrong int; sessions numeric; per numeric; pace jsonb := null;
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
  budget := case phase when 'exam' then 0 when 'light' then 20 when 'sharpen' then 50 when 'strengthen' then 55 else 55 end;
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
                               when 'scope' then 0.6 else 0.05 end) as score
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
        case when r.edl is null then r.ename || ' (no date yet)'
             when r.efam = fam then format('%s in %s days, the nearest exam', r.ename, r.edl)
             else format('%s in %s days', r.ename, r.edl) end),
      'action', 'startChapter', 'a0', r.n, 'target', nq, 'done', done_t, 'finished', done_t >= nq);
    used := used + round(nq * 1.5);
  end loop;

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
    select count(distinct (a.created_at at time zone 'Australia/Melbourne')::date) into active14
      from attempts a where a.student_id = v and a.created_at > now() - interval '14 days';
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
    'next', (select x from jsonb_array_elements(items) x where not (x->>'finished')::boolean limit 1));
end $$;
grant execute on function public.today_plan() to authenticated;
