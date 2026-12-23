-- ============================================================================
-- 208 · PRACTICE PAPERS LIKE THE REAL EXAM — the fourth pillar (Pooja, 23 Dec): a paper shaped like the official test,
-- sat against the clock, marked properly, assessed like his own papers, then harder if he did well, more practice if not.
--
-- What was wrong (207's read-out of the live database):
--   · a practice paper always scored 0 — answers were never recorded against the paper (submit_answer lost that step),
--     and start_exam never wrote down which questions it set;
--   · questions were picked at random: no level, no spread across the exam's topics, repeats of ones he had done;
--   · a question whose picture is cut from an uploaded page was set without its picture (it cannot be answered);
--   · the result was only right/wrong — no report card, no review with Ananya, no next step.
--
-- What this does:
--   1. submit_answer records every answer given in a paper against that paper again (exam_items).
--   2. start_paper(family, part, chapters, count, minutes): a paper for one part of an exam — questions spread evenly over
--      that part's topics, ones he has never answered first, at his level (harder after a strong paper), only questions
--      that are ready, keyed and show their picture. Every question set is written down.
--      start_exam (chapter quizzes, older callers) writes down its questions too and skips pictureless ones.
--   3. finish_exam: the score counts every question set (unanswered = not done, never wrong), and the paper becomes a
--      report card like his own papers (paper_checks) — the colour table, why each was wrong (a parent), Ananya's review,
--      the practice round. It returns the next step: harder (80%+), same level (50–79%), practice first (under 50%).
-- Safe to re-run.
-- ============================================================================

alter table public.exam_mocks add column if not exists family text;
alter table public.exam_mocks add column if not exists part text;
alter table public.exam_mocks add column if not exists level int;
alter table public.exam_mocks add column if not exists check_id bigint;
alter table public.exam_items add column if not exists ord int;   -- the question's number in the paper, as he saw it

-- a question can be set in a paper only if it can be answered on the screen: no picture needed, or its picture is
-- drawn (svg) or served (url) — a crop box alone is not shown in a paper
create or replace function public.paper_ready(p_svg text, p_url text, p_box jsonb) returns boolean
language sql immutable as $$ select p_box is null or p_svg is not null or p_url is not null $$;

-- 1. answers in a paper are recorded against the paper (the live function, plus that one step)
create or replace function public.submit_answer(p_chapter integer, p_idx integer, p_answer text, p_hints integer DEFAULT 0,
  p_working boolean DEFAULT false, p_mode text DEFAULT 'quest'::text, p_seconds integer DEFAULT NULL::integer, p_exam_id uuid DEFAULT NULL::uuid)
 RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
declare
  v_student uuid := auth.uid();
  v_key text; v_method text; v_correct boolean; v_xp int := 0; v_tier int;
  v_reveal boolean; v_streak int; v_misses int; v_attempt_id bigint;
begin
  if v_student is null then raise exception 'not signed in' using errcode = '28000'; end if;

  select case when coalesce(a.mark_mode,'auto') = 'manual' then null else a.answer_key end,
         a.method, coalesce(c.tier,1)
    into v_key, v_method, v_tier
  from problem_answers a
  join problems p on p.chapter = a.chapter and p.idx = a.idx
  join chapters c on c.n = a.chapter
  where a.chapter = p_chapter and a.idx = p_idx;

  if v_key is not null then
    v_correct := same_answer_q(p_chapter, p_idx, p_answer, v_key);   -- 198: "A" and "4000" agree when A is 4000
  end if;

  v_xp := case when v_correct is true then xp_for(v_tier, p_hints, p_working, p_mode) else 0 end;

  insert into attempts (student_id, chapter, idx, ok, hints, working, xp, mode, answer_given, seconds, exam_id)
  values (v_student, p_chapter, p_idx, v_correct, coalesce(p_hints,0), coalesce(p_working,false),
          v_xp, coalesce(p_mode,'quest'), p_answer, p_seconds, p_exam_id)
  returning id into v_attempt_id;

  -- 208: the answer belongs to the paper it was given in (only a paper of his, still open)
  -- only a question that paper set; a paper started before 208 (nothing written down) takes the answer as it comes
  if p_exam_id is not null and exists (select 1 from exam_mocks m where m.id = p_exam_id and m.student_id = v_student
                                                                  and m.submitted_at is null) then
    update exam_items set answer_given = p_answer, ok = v_correct, marks_awarded = case when v_correct is true then 1 else 0 end
     where exam_id = p_exam_id and chapter = p_chapter and idx = p_idx;
    if not found and not exists (select 1 from exam_items where exam_id = p_exam_id) then
      insert into exam_items (exam_id, chapter, idx, answer_given, ok, marks_awarded)
      values (p_exam_id, p_chapter, p_idx, p_answer, v_correct, case when v_correct is true then 1 else 0 end)
      on conflict (exam_id, chapter, idx) do nothing;
    end if;
  end if;

  perform touch_chapter(v_student, p_chapter);

  if v_correct is false then
    insert into weak_queue (student_id, chapter, idx, misses, next_review, correct_streak, technique, last_seen)
    values (v_student, p_chapter, p_idx, 1, current_date + 1, 0,
            (select technique_tags[1] from problems where chapter = p_chapter and idx = p_idx), current_date)
    on conflict (student_id, chapter, idx) do update
      set misses = weak_queue.misses + 1,
          correct_streak = 0,
          last_seen = current_date,
          next_review = current_date + (case when weak_queue.misses + 1 >= 3 then 7
                                             when weak_queue.misses + 1 = 2 then 3 else 1 end);
    select misses into v_misses from weak_queue
      where student_id = v_student and chapter = p_chapter and idx = p_idx;
    if v_misses >= 3 then
      insert into chapter_progress (student_id, chapter, weak) values (v_student, p_chapter, true)
      on conflict (student_id, chapter) do update set weak = true;
    end if;
  elsif v_correct is true then
    select correct_streak into v_streak from weak_queue
      where student_id = v_student and chapter = p_chapter and idx = p_idx;
    if v_streak is not null then
      if v_streak + 1 >= 2 then
        delete from weak_queue where student_id = v_student and chapter = p_chapter and idx = p_idx;
      else
        update weak_queue set correct_streak = v_streak + 1, next_review = current_date + 7
         where student_id = v_student and chapter = p_chapter and idx = p_idx;
      end if;
    end if;
  end if;

  update profiles set xp = coalesce(xp,0) + v_xp, level = 1 + (coalesce(xp,0) + v_xp)/300
   where student_id = v_student;

  v_reveal := (p_exam_id is null)
              or exists (select 1 from exam_mocks e where e.id = p_exam_id and e.submitted_at is not null);

  return json_build_object(
    'attempt_id', v_attempt_id,
    'revealed', v_reveal,
    'correct',   case when v_reveal then v_correct end,
    'needs_manual_mark', case when v_reveal then v_key is null end,
    'xp',        case when v_reveal then v_xp else 0 end,
    'method',    case when v_reveal then v_method end
  );
end $function$;

-- his level for a paper of this exam: from his last finished paper of it (2 = the exam's own level)
create or replace function public.paper_level(p_student uuid, p_family text) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select case when m.pct >= 80 then least(coalesce(m.level, 2) + 1, 3)
                               when m.pct < 50 then greatest(coalesce(m.level, 2) - 1, 1)
                               else coalesce(m.level, 2) end
                     from exam_mocks m
                    where m.student_id = p_student and m.family = p_family and m.submitted_at is not null and m.kind = 'mock'
                    order by m.submitted_at desc limit 1), 2);
$$;

-- 2. a paper for one part of an exam
create or replace function public.start_paper(p_family text, p_part text, p_chapters int[], p_count int, p_minutes int)
returns json language plpgsql security definer set search_path = public as $$
declare v_student uuid := auth.uid(); v_id uuid; v_items json; v_level int; v_n int;
begin
  if v_student is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if coalesce(array_length(p_chapters, 1), 0) = 0 then raise exception 'no topics for this part yet'; end if;
  v_level := paper_level(v_student, p_family);

  insert into exam_mocks (student_id, kind, scope, total, pass_bar, started_at, minutes, family, part, level)
  values (v_student, 'mock', coalesce(p_part, 'paper'), 0, 60, now(), coalesce(p_minutes, 30), p_family, p_part, v_level)
  returning id into v_id;

  -- spread over the part's topics (one from each topic in turn), never-answered first, nearest his level, then random
  with pool as (
    select p.chapter, p.idx, p.prompt, p.options, p.diagram_svg, p.diagram_url, coalesce(p.difficulty, 2) as difficulty,
           not exists (select 1 from attempts a where a.student_id = v_student and a.chapter = p.chapter and a.idx = p.idx) as fresh,
           random() as r
      from problems p
      join problem_answers k on k.chapter = p.chapter and k.idx = p.idx
       and coalesce(nullif(btrim(k.answer_key), ''), nullif(btrim(k.answer), '')) is not null
       and coalesce(k.mark_mode, 'auto') <> 'manual'
     where p.chapter = any(p_chapters) and p.status in ('cleared', 'provisional')
       and paper_ready(p.diagram_svg, p.diagram_url, p.diagram_box)
  ), ranked as (
    select *, row_number() over (partition by chapter order by fresh desc, abs(difficulty - v_level), r) as turn
      from pool
  ), chosen as (
    select * from ranked order by turn, fresh desc, abs(difficulty - v_level), r limit greatest(1, coalesce(p_count, 20))
  )
  select coalesce(json_agg(json_build_object('chapter', c.chapter, 'idx', c.idx, 'prompt', c.prompt, 'options', c.options,
            'diagram_svg', c.diagram_svg, 'diagram_url', c.diagram_url, 'difficulty', c.difficulty)
            order by c.difficulty, c.r), '[]'::json)
    into v_items from chosen c;

  insert into exam_items (exam_id, chapter, idx, ord)
  select v_id, (i->>'chapter')::int, (i->>'idx')::int, k::int from json_array_elements(v_items) with ordinality as t(i, k)
  on conflict do nothing;
  v_n := json_array_length(v_items);
  update exam_mocks set total = v_n where id = v_id;

  return json_build_object('exam_id', v_id, 'minutes', coalesce(p_minutes, 30), 'level', v_level, 'items', v_items,
                           'asked', coalesce(p_count, 20), 'short', v_n < coalesce(p_count, 20));
end $$;
revoke execute on function public.start_paper(text, text, int[], int, int) from anon;
grant execute on function public.start_paper(text, text, int[], int, int) to authenticated;

-- start_exam (quizzes and older callers): the same as before, but its questions are written down and can be answered
create or replace function public.start_exam(
  p_kind text default 'mock', p_chapters int[] default null, p_count int default 10,
  p_minutes int default 40, p_pass int default 70
) returns json
language plpgsql security definer set search_path = public as $$
declare v_student uuid := auth.uid(); v_id uuid; v_items json;
begin
  if v_student is null then raise exception 'not signed in' using errcode = '28000'; end if;
  insert into exam_mocks (student_id, kind, scope, total, pass_bar, started_at, minutes)
  values (v_student, coalesce(p_kind, 'mock'),
          case when p_chapters is null then 'all' else array_to_string(p_chapters, ',') end,
          coalesce(p_count, 10), coalesce(p_pass, 70), now(), coalesce(p_minutes, 40))
  returning id into v_id;

  select coalesce(json_agg(row_to_json(t) order by t.ord), '[]'::json) into v_items
  from (
    select p.chapter, p.idx, p.prompt, p.options, p.diagram_svg, p.diagram_url, p.difficulty, row_number() over () as ord
      from problems p
      join problem_answers a on a.chapter = p.chapter and a.idx = p.idx
       and coalesce(nullif(btrim(a.answer_key), ''), nullif(btrim(a.answer), '')) is not null
      join strands s on s.n = p.chapter and coalesce(s.subject, 'maths') <> 'writing'
     where p.status in ('cleared', 'provisional')
       and paper_ready(p.diagram_svg, p.diagram_url, p.diagram_box)
       and (p_chapters is null or p.chapter = any(p_chapters))
     order by random()
     limit greatest(1, coalesce(p_count, 10))
  ) t;

  insert into exam_items (exam_id, chapter, idx, ord)
  select v_id, (i->>'chapter')::int, (i->>'idx')::int, k::int from json_array_elements(v_items) with ordinality as t(i, k)
  on conflict do nothing;
  update exam_mocks set total = json_array_length(v_items) where id = v_id;
  return json_build_object('exam_id', v_id, 'minutes', coalesce(p_minutes, 40),
                           'pass_bar', coalesce(p_pass, 70), 'items', v_items);
end $$;
grant execute on function public.start_exam(text, int[], int, int, int) to authenticated;

-- 3. the result: every question set counts, and a practice paper becomes a report card like his own papers
create or replace function public.finish_exam(p_exam_id uuid) returns json
language plpgsql security definer set search_path = public as $$
declare
  v_student uuid := auth.uid(); v_row exam_mocks; v_score int; v_total int; v_answered int; v_pct int; v_items json;
  v_check bigint; v_next text; v_title text; v_name text;
begin
  if v_student is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into v_row from exam_mocks where id = p_exam_id and student_id = v_student;
  if not found then raise exception 'no such test for this student'; end if;

  -- the paper's size is how many questions were SET (every one is written down when the paper starts)
  select count(*), count(*) filter (where ok is true), count(*) filter (where nullif(btrim(answer_given), '') is not null)
    into v_total, v_score, v_answered from exam_items where exam_id = p_exam_id;
  if coalesce(v_total, 0) = 0 then v_total := coalesce(v_row.total, 0); end if;
  v_pct := case when coalesce(v_total, 0) = 0 then 0 else round(100.0 * coalesce(v_score, 0) / v_total) end;
  v_next := case when v_pct >= 80 then 'harder' when v_pct >= 50 then 'same' else 'practice' end;

  update exam_mocks
     set score = coalesce(v_score, 0), total = coalesce(v_total, 0), pct = v_pct,
         marks = coalesce(v_score, 0), marks_total = coalesce(v_total, 0),
         passed = v_pct >= coalesce(pass_bar, 60), submitted_at = coalesce(submitted_at, now())
   where id = p_exam_id;

  -- a practice paper (not a quiz or the placement check) becomes a report card, once
  if coalesce(v_row.kind, 'mock') = 'mock' and v_row.check_id is null and coalesce(v_total, 0) > 0 then
    v_name := coalesce((select coalesce(nullif(card_name, ''), name) from exam_profiles where family = v_row.family), upper(coalesce(v_row.family, '')));
    v_title := btrim(coalesce(nullif(v_name, ''), 'Practice') || ' practice paper'
               || coalesce(' · ' || nullif(v_row.part, ''), '')
               || ' · ' || to_char(now() at time zone 'Australia/Melbourne', 'DD Mon'));
    insert into paper_checks (student_id, sent_by, by_parent, paper_id, title, pages, total, right_, marked_by, items, paper_total, blank, at)
    select v_student, v_student, false, null, v_title, '{}', coalesce(v_answered, 0), coalesce(v_score, 0), 'key',
           coalesce((select jsonb_agg(jsonb_build_object(
                      'n', x.n::text, 'his', x.answer_given, 'right', x.ok, 'chapter', x.chapter, 'idx', x.idx,
                      'question', left(x.prompt || coalesce(E'\n' || (select string_agg(o #>> '{}', '  ') from jsonb_array_elements(
                                    case when jsonb_typeof(x.options) = 'array' then x.options else '[]'::jsonb end) o), ''), 700),
                      'key', x.answer_key, 'fix', x.method) order by x.n)
                       from (select coalesce(i.ord, 0) as n, i.*, p.prompt, p.options, a.answer_key, a.method
                               from exam_items i join problems p on p.chapter = i.chapter and p.idx = i.idx
                               left join problem_answers a on a.chapter = i.chapter and a.idx = i.idx
                              where i.exam_id = p_exam_id) x
                      where nullif(btrim(x.answer_given), '') is not null), '[]'::jsonb),
           v_total,
           coalesce((select array_agg(x.n::text order by x.n)
                       from (select coalesce(i.ord, 0) as n, i.* from exam_items i where i.exam_id = p_exam_id) x
                      where nullif(btrim(x.answer_given), '') is null), '{}'),
           now()
    returning id into v_check;
    update exam_mocks set check_id = v_check where id = p_exam_id;
  else
    v_check := v_row.check_id;
  end if;

  select coalesce(json_agg(json_build_object(
           'chapter', i.chapter, 'idx', i.idx, 'ok', i.ok,
           'given', i.answer_given, 'answer', a.answer_key, 'method', a.method) order by i.ord nulls last, i.chapter, i.idx), '[]'::json)
    into v_items
  from exam_items i left join problem_answers a on a.chapter = i.chapter and a.idx = i.idx
  where i.exam_id = p_exam_id;

  return json_build_object('score', coalesce(v_score, 0), 'total', coalesce(v_total, 0), 'answered', coalesce(v_answered, 0),
                           'pct', v_pct, 'passed', v_pct >= coalesce(v_row.pass_bar, 60),
                           'check_id', v_check, 'next', v_next, 'level', v_row.level, 'family', v_row.family, 'part', v_row.part,
                           'items', v_items);
end $$;
grant execute on function public.finish_exam(uuid) to authenticated;

-- the last practice paper and what comes next, for Ananya and the screens
create or replace function public.last_paper() returns json
language sql stable security definer set search_path = public as $$
  select coalesce((select json_build_object('family', m.family, 'part', m.part, 'score', m.score, 'total', m.total, 'pct', m.pct,
           'level', m.level, 'check_id', m.check_id,
           'at', to_char(m.submitted_at at time zone 'Australia/Melbourne', 'DD Mon HH24:MI'),
           'next', case when m.pct >= 80 then 'harder' when m.pct >= 50 then 'same' else 'practice' end)
      from exam_mocks m where m.student_id = coalesce(viewing_student(), auth.uid()) and m.kind = 'mock'
       and m.family is not null and m.submitted_at is not null
     order by m.submitted_at desc limit 1), 'null'::json);
$$;
grant execute on function public.last_paper() to authenticated;

-- a paper he stopped partway comes back in the same order, with its pictures and the answers he had already given
create or replace function public.open_paper() returns json
language sql security definer set search_path = public as $function$
  with who as (select coalesce(viewing_student(), auth.uid()) as sid)
  select coalesce((select json_build_object(
      'exam_id', m.id, 'kind', m.kind, 'total', m.total, 'started_at', m.started_at,
      'minutes', coalesce(m.minutes, 60), 'family', m.family, 'part', m.part,
      'items', coalesce((select json_agg(json_build_object(
                  'chapter', p.chapter, 'idx', p.idx, 'prompt', p.prompt,
                  'diagram_svg', p.diagram_svg, 'diagram_url', p.diagram_url, 'options', p.options,
                  'given', e.answer_given) order by e.ord nulls last, p.chapter, p.idx)
                from exam_items e join problems p on p.chapter = e.chapter and p.idx = e.idx
                where e.exam_id = m.id), '[]'::json))
    from exam_mocks m, who
    where m.student_id = who.sid and m.submitted_at is null
    order by m.started_at desc limit 1), 'null'::json);
$function$;
grant execute on function public.open_paper() to authenticated;
