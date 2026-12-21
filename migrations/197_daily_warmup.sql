-- ============================================================================
-- 197 · The daily warm-up, as Pooja asked (21 Dec):
--   once a day only, about 15 minutes, before his other work:
--   - tables from 29× DOWN to 12× (he has done 12–16 many times): today's table is the highest from 29 down that is
--     not yet Strong; most of the questions are on it, a few go back over the bigger ones he has already made strong
--   - formulas due (up to 3) and conversions (kg↔g, cm↔m, mm, km, L↔mL, hours, minutes, tonnes; 4 a day)
--   warmup_days      the days he finished it — Ananya and the plan ask for it only when today is not done
--   finish_warmup()  he finished today's   ·  warmup_done_today()  ·  warmup_focus()  today's table
-- Safe to re-run.
-- ============================================================================

insert into public.formulas (topic, name, formula, apply_q, vars, answer, unit, ord) values
('Conversions', 'Kilograms to grams', '1 kg = 1000 g', 'How many grams is {k} kg?', '{"a":[1,9,1],"b":[0,9,1],"k":"a + b/10"}', 'k*1000', 'g', 101),
('Conversions', 'Grams to kilograms', '1000 g = 1 kg', 'How many kilograms is {g} g?', '{"g":[250,9750,250]}', 'g/1000', 'kg', 102),
('Conversions', 'Metres to centimetres', '1 m = 100 cm', 'How many centimetres is {m} m?', '{"a":[1,9,1],"b":[1,9,1],"m":"a + b/10"}', 'm*100', 'cm', 103),
('Conversions', 'Centimetres to metres', '100 cm = 1 m', 'How many metres is {c} cm?', '{"c":[50,950,25]}', 'c/100', 'm', 104),
('Conversions', 'Centimetres to millimetres', '1 cm = 10 mm', 'How many millimetres is {c} cm?', '{"a":[2,30,1],"b":[1,9,1],"c":"a + b/10"}', 'c*10', 'mm', 105),
('Conversions', 'Kilometres to metres', '1 km = 1000 m', 'How many metres is {k} km?', '{"a":[1,9,1],"b":[1,9,1],"k":"a + b/10"}', 'k*1000', 'm', 106),
('Conversions', 'Metres to kilometres', '1000 m = 1 km', 'How many kilometres is {m} m?', '{"m":[500,9500,250]}', 'm/1000', 'km', 107),
('Conversions', 'Litres to millilitres', '1 L = 1000 mL', 'How many millilitres is {l} L?', '{"a":[1,6,1],"b":[1,9,1],"l":"a + b/10"}', 'l*1000', 'mL', 108),
('Conversions', 'Millilitres to litres', '1000 mL = 1 L', 'How many litres is {m} mL?', '{"m":[250,7750,250]}', 'm/1000', 'L', 109),
('Conversions', 'Hours to minutes', '1 hour = 60 minutes', 'How many minutes is {h} hours?', '{"a":[1,5,1],"q":[1,3,1],"h":"a + q/4"}', 'h*60', 'minutes', 110),
('Conversions', 'Minutes to seconds', '1 minute = 60 seconds', 'How many seconds is {m} minutes?', '{"m":[2,15,1]}', 'm*60', 'seconds', 111),
('Conversions', 'Tonnes to kilograms', '1 tonne = 1000 kg', 'How many kilograms is {t} tonnes?', '{"a":[1,9,1],"b":[1,9,1],"t":"a + b/10"}', 't*1000', 'kg', 112),
('Conversions', 'Square metres to square centimetres', '1 m² = 10 000 cm² (100 × 100)', 'How many square centimetres is {m} m²?', '{"m":[2,9,1]}', 'm*10000', 'cm²', 113)
on conflict (name) do nothing;

create table if not exists public.warmup_days (
  student_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  at timestamptz not null default now(),
  primary key (student_id, day)
);
alter table public.warmup_days enable row level security;

create or replace function public.warmup_done_today() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from warmup_days where student_id = coalesce(viewing_student(), auth.uid())
                  and day = (now() at time zone 'Australia/Melbourne')::date);
$$;
grant execute on function public.warmup_done_today() to authenticated;

create or replace function public.finish_warmup() returns void
language sql security definer set search_path = public as $$
  insert into warmup_days (student_id, day) values (auth.uid(), (now() at time zone 'Australia/Melbourne')::date)
  on conflict do nothing;
$$;
grant execute on function public.finish_warmup() to authenticated;

-- today's table: the highest from 29 down to 12 that is not yet Strong (8 of his last 10 right, under 10 s)
create or replace function public.warmup_focus() returns int
language sql stable security definer set search_path = public as $$
  with who as (select coalesce(viewing_student(), auth.uid()) as v),
  t as (
    select n,
           (select count(*) from (select 1 from table_drill d, who where d.student_id = who.v and d.a = n order by d.at desc limit 10) z) as tried,
           (select count(*) filter (where ok) from (select d.ok from table_drill d, who where d.student_id = who.v and d.a = n order by d.at desc limit 10) z) as rgt,
           (select avg(seconds) from (select d.seconds from table_drill d, who where d.student_id = who.v and d.a = n and d.ok order by d.at desc limit 10) z) as secs
      from generate_series(12, 29) n)
  select coalesce((select n from t where not (tried >= 5 and rgt >= 8 and coalesce(secs, 99) < 10) order by n desc limit 1), 12);
$$;
grant execute on function public.warmup_focus() to authenticated;

create or replace function public.warmup_plan() returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := coalesce(viewing_student(), auth.uid()); f int := warmup_focus(); picks jsonb := '[]'::jsonb; b int;
begin
  -- every fact of today's table (×2 to ×12), shuffled, then the ones above 12 (×13 to ×15) — about 14
  for b in select g from generate_series(2, 15) g order by random() loop
    picks := picks || jsonb_build_object('a', f, 'b', b);
  end loop;
  -- and a second time round, ×2 to ×12 in a new order, so it sticks
  for b in select g from generate_series(2, 12) g order by random() loop
    picks := picks || jsonb_build_object('a', f, 'b', b);
  end loop;
  -- his misses on today's table in the last week come back once more
  for b in select distinct d.b from table_drill d where d.student_id = v and d.a = f and not d.ok and d.at > now() - interval '7 days' limit 6 loop
    picks := picks || jsonb_build_object('a', f, 'b', b);
  end loop;
  -- a few from the bigger tables he has already made strong (between today's table and 29), so they stay
  if f < 29 then
    for b in select 1 from generate_series(1, 6) loop
      picks := picks || jsonb_build_object('a', f + 1 + floor(random() * (29 - f))::int, 'b', 2 + floor(random() * 11)::int);
    end loop;
  end if;
  return json_build_object(
    'focus', f,
    'minutes', 15,
    'done_today', warmup_done_today(),
    'tables', picks,
    'formulas', (select coalesce(json_agg(row_to_json(d)), '[]'::json) from (
        select fo.id, fo.topic, fo.name, fo.formula, fo.apply_q, fo.vars, fo.answer, fo.unit
          from formulas fo
          left join lateral (select l.ok, l.at from formula_log l where l.student_id = v and l.formula_id = fo.id and l.kind = 'recall'
                              order by l.at desc limit 1) last on true
          left join lateral (select count(*) as streak from (select l.ok from formula_log l where l.student_id = v and l.formula_id = fo.id
                              and l.kind = 'recall' order by l.at desc limit 5) z where z.ok) st on true
         where fo.topic <> 'Conversions'
           and (last.at is null or not last.ok
            or last.at < now() - (case least(st.streak, 5) when 1 then 1 when 2 then 3 when 3 then 7 when 4 then 14 else 30 end) * interval '1 day')
         order by (last.at is null), last.ok nulls first, fo.ord
         limit 3) d),
    -- 4 conversions a day: the ones he missed or has not done first, then any
    'conversions', (select coalesce(json_agg(row_to_json(d)), '[]'::json) from (
        select fo.id, fo.topic, fo.name, fo.formula, fo.apply_q, fo.vars, fo.answer, fo.unit
          from formulas fo
          left join lateral (select l.ok, l.at from formula_log l where l.student_id = v and l.formula_id = fo.id
                              order by l.at desc limit 1) last on true
         where fo.topic = 'Conversions'
         order by (last.at is not null and last.ok), last.at nulls first, random()
         limit 4) d));
end $$;
grant execute on function public.warmup_plan() to authenticated;

-- today's plan: the warm-up is 15 minutes, first, and done when he has finished it today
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
  -- once a day, 15 minutes, before anything else: tables from 29× down to 12×, formulas and conversions (Pooja, 21 Dec)
  items := items || jsonb_build_object('kind', 'warmup', 'title', 'Warm-up: tables (29× down to 12×), formulas and conversions', 'minutes', 15,
    'why', concat_ws(' · ', 'once a day, before the rest', 'today''s table: ' || warmup_focus() || '×',
                     case when fdue > 0 then fdue || ' formula' || case when fdue = 1 then '' else 's' end || ' due for a recap' end,
                     'kg↔g, cm↔m and the other conversions'),
    'action', 'startWarmup', 'target', 1, 'done', case when warmup_done_today() then 1 else 0 end,
    'finished', warmup_done_today());
  used := 15;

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
