-- ============================================================================
-- 198 · Multiple-choice answers are marked by what they MEAN, and his Numerical Reasoning paper is re-marked (22 Dec)
--
-- What went wrong: Atharv answers multiple-choice papers with letters ("1. A", "2. D"). The answer key in Quest is
-- the option itself ("4000", "5"). Marking compared "A" with "4000" — so every letter was wrong, on his answer sheet
-- and when his parent typed the letters in by hand. He had 18 of 20 right (only Q11 and Q19 were wrong).
--
--   option_text(options, letter)   the option a letter stands for ("A 4000" → "4000")
--   answer_meaning(chapter, idx, t) a letter becomes its option; "A 4000" becomes "4000"; anything else as given
--   same_answer_q(chapter, idx, a, b)   the one marking rule for a question: letters, options and numbers all agree
--   submit_answer()                uses same_answer_q (it compared raw text)
--   the Numerical Reasoning Practice Test 1 paper: each question numbered (· Q1 … · Q20), its answer key set from the
--   solved paper, Q14 joined into one question, and his paper checks and paper attempts re-marked.
-- Safe to re-run.
-- ============================================================================

create or replace function public.option_text(p_options jsonb, p_letter text) returns text
language sql immutable as $$
  with o as (
    select value #>> '{}' as t, ordinality - 1 as i
      from jsonb_array_elements(case when jsonb_typeof(p_options) = 'array' then p_options else '[]'::jsonb end) with ordinality)
  select coalesce(
    -- an option printed with its letter: "A 4000", "(B) 5", "C. 33", "D) 30"
    (select btrim(regexp_replace(t, '^\s*\(?[A-Ea-e]\)?[\s.):-]+', '')) from o
      where t ~* ('^\s*\(?' || p_letter || '\)?[\s.):-]') order by i limit 1),
    -- options without letters: A is the first
    (select btrim(t) from o where i = ascii(upper(p_letter)) - 65))
$$;

create or replace function public.answer_meaning(p_chapter int, p_idx int, p_text text) returns text
language plpgsql stable security definer set search_path = public as $$
declare opts jsonb; t text := btrim(coalesce(p_text, '')); l text;
begin
  select options into opts from problems where chapter = p_chapter and idx = p_idx;
  -- "A", "a", "(A)", "option A", "A." → the option it stands for
  l := (regexp_match(t, '^\s*(?:option\s+|letter\s+)?\(?([A-Ea-e])\)?[.)]?\s*$', 'i'))[1];
  if l is not null and opts is not null then return coalesce(option_text(opts, l), upper(l)); end if;
  if l is not null then return upper(l); end if;
  -- "A 4000" / "B) 5" — an option written with its letter → the option
  if t ~* '^\s*\(?[A-E]\)?[\s.):-]+\S' then return btrim(regexp_replace(t, '^\s*\(?[A-Ea-e]\)?[\s.):-]+', '')); end if;
  return t;
end $$;

create or replace function public.same_answer_q(p_chapter int, p_idx int, a text, b text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(btrim(a), '') <> '' and coalesce(btrim(b), '') <> '' and (
         normalize_answer(answer_meaning(p_chapter, p_idx, a)) = normalize_answer(answer_meaning(p_chapter, p_idx, b))
      or normalize_answer(a) = normalize_answer(b))
$$;
grant execute on function public.option_text(jsonb, text) to authenticated;
grant execute on function public.answer_meaning(int, int, text) to authenticated;
grant execute on function public.same_answer_q(int, int, text, text) to authenticated;

-- submit_answer: as in 031, with the one marking rule
create or replace function submit_answer(
  p_chapter int, p_idx int, p_answer text, p_hints int default 0,
  p_working boolean default false, p_mode text default 'quest',
  p_seconds int default null, p_exam_id uuid default null
) returns json
language plpgsql security definer set search_path = public as $$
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
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- The Numerical Reasoning Practice Test 1 paper, solved and checked by hand (22 Dec):
--   1 A 4000 · 2 D 5 · 3 A 33 · 4 D 30 · 5 C 81 · 6 B 40 · 7 C 32 · 8 C 6 · 9 B 16 · 10 E 1 · 11 B 12 · 12 D 15
--   13 A 5 · 14 B 4 · 15 B 100 cm · 16 B 3 · 17 B $40 · 18 E Cannon ball · 19 B one coat = four shirts · 20 C 3, 6
-- Each copy of the paper is numbered by its order on the pages, but only when its anchors agree (Q13 is the apples,
-- Q15 is Albert, Q20 is "multiplied … 18"); otherwise it is left alone and a notice says so.
-- ---------------------------------------------------------------------------------------------------------------
do $$
declare
  pp record; q record; n int; ok_anchor boolean; letters text[] := array['A','D','A','D','C','B','C','C','B','E','B','D','A','B','B','B','B','E','B','C'];
  train record; fixed int := 0; k text; chk record; it jsonb; newitems jsonb; rightn int; pq record;
begin
  for pp in select id, title from papers where title ilike 'Numerical Reasoning Practice Test 1%' and coalesce(role, 'paper') <> 'answers' loop
    -- Q14 was split over two pages ("A steam train can hold 10 people at one time." and the question): one question
    select chapter, idx, prompt into train from problems where paper_id = pp.id and prompt ilike '%steam train%' limit 1;
    if train.chapter is not null and train.prompt not ilike '%33 people%' then
      update problems set prompt = 'A steam train can hold 10 people at one time. If each carriage can only make one trip, how many carriages are needed to take 33 people?',
             options = '["A 3.3","B 4","C 2","D 3","E 5"]'::jsonb, status = case when status = 'failed' then 'provisional' else status end,
             status_note = 'joined into one question (it was split over two pages)'
       where chapter = train.chapter and idx = train.idx;
      -- the second half, read as a question of its own, goes
      delete from problems where paper_id = pp.id and prompt ilike '%carriages are needed to take 33%' and not (chapter = train.chapter and idx = train.idx)
        and prompt not ilike '%steam train%';
    end if;

    -- the anchors: the order on the pages must put these where the paper has them
    ok_anchor := true;
    for q in select chapter, idx, prompt, row_number() over (order by paper_page nulls last, idx) as rn
               from problems where paper_id = pp.id loop
      if q.prompt ilike '%Sandy%apples%' and q.rn <> 13 then ok_anchor := false; end if;
      if q.prompt ilike '%Albert%' and q.rn <> 15 then ok_anchor := false; end if;
      if q.prompt ilike '%multiplied by another gives 18%' and q.rn <> 20 then ok_anchor := false; end if;
    end loop;
    if (select count(*) from problems where paper_id = pp.id) <> 20 or not ok_anchor then
      raise notice 'paper % (%): % questions, anchors %, left as it is — check it by hand', pp.id, pp.title,
        (select count(*) from problems where paper_id = pp.id), case when ok_anchor then 'agree' else 'do not agree' end;
      continue;
    end if;

    for q in select chapter, idx, options, row_number() over (order by paper_page nulls last, idx) as rn
               from problems where paper_id = pp.id loop
      n := q.rn;
      update problems set source_ref = regexp_replace(pp.title, '\.[a-z0-9]+$', '', 'i') || ' · Q' || n where chapter = q.chapter and idx = q.idx;
      k := coalesce(option_text(q.options, letters[n]), letters[n]);
      insert into problem_answers (chapter, idx, answer, answer_key, mark_mode, mark_note, verified)
      values (q.chapter, q.idx, k, k, 'auto', 'checked by hand 22 Dec 2026', true)
      on conflict (chapter, idx) do update set answer_key = excluded.answer_key, answer = excluded.answer, mark_mode = 'auto',
        mark_note = excluded.mark_note, verified = true;
      fixed := fixed + 1;
    end loop;

    -- his paper checks of this paper: re-marked with the right key and the letter rule
    for chk in select c.id, c.items as its, c.student_id as sid, c.at as cat, c.by_parent as bp from paper_checks c where c.paper_id = pp.id loop
      newitems := '[]'::jsonb; rightn := 0;
      for it in select value from jsonb_array_elements(chk.its) loop
        select chapter, idx into pq from problems where paper_id = pp.id and source_ref ~ ('· Q' || (it->>'n') || '$') limit 1;
        if pq.chapter is not null and coalesce(it->>'his', '') <> '' then
          it := jsonb_set(it, '{right}', to_jsonb(same_answer_q(pq.chapter, pq.idx, it->>'his',
                  (select answer_key from problem_answers where chapter = pq.chapter and idx = pq.idx))));
        end if;
        if (it->>'right')::boolean is true then rightn := rightn + 1; end if;
        -- his record: the answer he gave to THIS question (the old pairing could be one question out after the split Q14)
        if pq.chapter is not null and coalesce(it->>'his', '') <> '' and not coalesce(chk.bp, false) then
          delete from attempts where student_id = chk.sid and chapter = pq.chapter and idx = pq.idx and mode = 'paper';
          insert into attempts (student_id, chapter, idx, ok, hints, working, xp, mode, answer_given, created_at)
          values (chk.sid, pq.chapter, pq.idx, (it->>'right')::boolean, 0, true, 0, 'paper', it->>'his', chk.cat);
        end if;
        newitems := newitems || jsonb_build_array(it);
      end loop;
      update paper_checks set items = newitems, right_ = rightn, marked_by = 'key' where id = chk.id;
      raise notice 'paper check % re-marked: % right', chk.id, rightn;
    end loop;

    -- questions wrongly put on his "weak" list by the old marking are freed
    delete from weak_queue w using problems p, attempts a
     where p.paper_id = pp.id and w.chapter = p.chapter and w.idx = p.idx
       and a.student_id = w.student_id and a.chapter = p.chapter and a.idx = p.idx and a.mode = 'paper' and a.ok is true
       and not exists (select 1 from attempts a2 where a2.student_id = w.student_id and a2.chapter = w.chapter and a2.idx = w.idx and a2.ok is false and a2.mode <> 'paper');
  end loop;
  raise notice 'Numerical Reasoning Practice Test 1: % questions numbered and keyed', fixed;
end $$;

-- paper_check_view (as in 196) with the answers held for a parent's check
create or replace function public.paper_check_view() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('id', c.id, 'title', coalesce(c.title, 'a paper'), 'total', c.total, 'right', c.right_,
           'paper_total', c.paper_total, 'blank', to_json(c.blank),
           'marked_by', c.marked_by, 'by_parent', c.by_parent, 'at', to_char(c.at at time zone 'Australia/Melbourne', 'DD Mon HH24:MI'),
           'right_ns', (select coalesce(json_agg(i->>'n' order by nullif(regexp_replace(i->>'n', '\D', '', 'g'), '')::int nulls last), '[]'::json)
                          from jsonb_array_elements(c.items) i where (i->>'right')::boolean is true),
           'wrong', (select coalesce(json_agg(json_build_object('n', i->>'n', 'question', left(i->>'question', 160), 'his', i->>'his',
                        'where', w.feedback->>'look_at', 'probe', w.feedback->>'probe', 'slip', w.feedback->>'slip_kind', 'family', w.slip_family,
                        'fix', w.feedback->>'fix', 'check', w.feedback->>'check_question', 'photo', w.id)
                        order by nullif(regexp_replace(i->>'n', '\D', '', 'g'), '')::int nulls last), '[]'::json)
                       from jsonb_array_elements(c.items) i left join working_reviews w on w.id = (i->>'review_id')::bigint
                      where (i->>'right')::boolean is false),
           'unsure', (select count(*) from jsonb_array_elements(c.items) i where i->>'right' is null and coalesce((i->>'held')::boolean, false) = false),
           -- 198: answers held because the marking looked broken — never "wrong", a parent checks the key first
           'held', (select coalesce(json_agg(i->>'n'), '[]'::json) from jsonb_array_elements(c.items) i where coalesce((i->>'held')::boolean, false)))
         order by c.at desc), '[]'::json)
    from paper_checks c
   where c.student_id = coalesce(viewing_student(), auth.uid())
     and c.id in (select id from paper_checks where student_id = coalesce(viewing_student(), auth.uid()) order by at desc limit 30)
$$;
grant execute on function public.paper_check_view() to authenticated;
