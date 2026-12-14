-- 183: what to do today, and why — one plan, worked out from the time left and how he is doing, read by his Home,
-- the parent's Today screen and Ananya (child and parent), so nobody has to decide and everyone sees the same thing.
--
-- today_plan() builds it from the functions the screens already use (one source per fact):
--   exam_board()      days left per exam, every topic's label from his last 10 answers
--   exam_parts()      the parts of each paper (for a timed part, and whether there is writing)
--   practice_status() tables and formulas not yet strong, his rough-work habits
--   working_reviews   the same kind of mistake made again and again (migration 182)
-- The phase comes from the nearest exam: build (> 6 weeks), strengthen (15–42 days), sharpen (4–14), light (1–3),
-- exam day. Each topic scores urgency × need: urgency = 1 / (1 + days left / 14) (an exam without a date counts
-- a little), need = Needs more practice 1.0 (not started 0.95, under 5 tried 0.9) · Scope for improvement 0.6 ·
-- Strong 0.05. Every item says why, in words both screens can show, and whether it is done today.
-- Safe to re-run.

create or replace function public.today_plan() returns json
language plpgsql stable security definer set search_path = public as $$
declare
  v uuid := coalesce(viewing_student(), auth.uid());
  d date := (now() at time zone 'Australia/Melbourne')::date;
  b json; ps json; nx json; fam text; dl int; phase text; head text;
  items jsonb := '[]'::jsonb; budget int; used int := 0; ntopics int; nq int;
  r record; parts json; best int; bestscore numeric; i int; s numeric; rule text := null;
  weak text; fdue int; done_t int; wr jsonb;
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

  -- writing (decided first, so its time is kept free), when a paper has a written part and he has not written for a while
  if fam is not null and phase <> 'light' then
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
  if fam is not null and phase in ('strengthen', 'sharpen', 'light')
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

  -- one rule for the day, from his habits
  if coalesce((ps->'habits'->>'multi_step')::int, 0) >= 3
     and (ps->'habits'->>'with_working')::numeric / greatest((ps->'habits'->>'multi_step')::numeric, 1) < 0.6 then
    rule := format('Show the working on every question with more than one step — last week it was shown on %s of %s.',
                   ps->'habits'->>'with_working', ps->'habits'->>'multi_step');
  elsif coalesce((ps->'habits'->>'too_fast_wrong')::int, 0) >= 3 then
    rule := format('Slow down on long questions: %s were answered in under 20 seconds and wrong last week.', ps->'habits'->>'too_fast_wrong');
  end if;

  return json_build_object('phase', phase, 'headline', head, 'exam', nx->>'name', 'family', fam, 'days_left', dl,
    'minutes', used, 'items', items, 'rule', rule,
    'next', (select x from jsonb_array_elements(items) x where not (x->>'finished')::boolean limit 1));
end $$;
grant execute on function public.today_plan() to authenticated;
