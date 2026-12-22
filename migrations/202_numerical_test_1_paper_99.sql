-- ============================================================================
-- 202 · as 201, and also the paper his checks point to (201's log, 23 Dec: checks 19–22 point to paper 99, which 201
-- did not pick because a re-upload keeps each question once — paper 99's own questions lack the words it looked for).
-- His checks are re-marked from his answer sheet against the paper's answers, whatever Quest's copy holds.
-- 201 · Numerical Reasoning Practice Test 1, found by its QUESTIONS (not its title) — repaired and re-marked
-- 199 found no paper: it looked for the title, and the copy his check points to is named differently (he uploaded it
-- again on 22 Dec). Here every paper that holds this test's own questions (Sandy's apples, Albert's height, paper
-- planes, the dressmaker …) is repaired, and every check of it — or a check without a paper that is named like it —
-- re-marked. Each step says what it found, so the run's log shows exactly what happened.
--
-- 198 left this paper alone on purpose: Quest's copy has 18 questions, not 20 (Q14 was split over two pages and
-- others were lost or merged), so numbering them by order would have been wrong. Here each question is recognised by
-- its OWN options (every question's options, in order, are different), or by its words, and given its printed number
-- and its right answer. His paper checks are then re-marked from his answer sheet, read by hand on 22 Dec:
--   1 A · 2 D · 3 A · 4 D · 5 C · 6 B · 7 C · 8 C · 9 B · 10 E · 11 A · 12 D · 13 A · 14 B · 15 B · 16 B · 17 B · 18 E · 19 E · 20 C
-- against the paper's answers (solved by hand): 18 of 20 right — only Q11 (12, not 9) and Q19 (a coat = 4 shirts).
-- Safe to re-run.
-- ============================================================================
do $$
declare
  pp record; q record; sig text; n int; k text; matched int := 0; total_q int;
  key_letters text[] := array['A','D','A','D','C','B','C','C','B','E','B','D','A','B','B','B','B','E','B','C'];
  his_letters text[] := array['A','D','A','D','C','B','C','C','B','E','A','D','A','B','B','B','B','E','E','C'];
  -- each question's options, in order, without their letters
  sigs text[] := array['4000,5,3004,4004,4400', '3,8,2,5,0', '33,34,35,36,37', '10,3,50,30,80', '38,15,81,18,90',
                       '48,40,45,47,49', '24,30,32,36,42', '4,5,6,7,8', '15,16,17,18,19', '2,3,4,0,1',
                       '9,12,15,18,10', '20,16,17,15,13', '5,6,7,4,8', '3.3,4,2,3,5', '200 cm,100 cm,50 cm,150 cm,175 cm',
                       '4,3,2,5,6', '$20,$40,$10,$2,none of these', 'basketball,netball,beach ball,tennis ball,cannon ball', '', '18, 1,9, 2,3, 6,10, 8,2,8'];
  opts jsonb[] := array['["A 4000","B 5","C 3004","D 4004","E 4400"]','["A 3","B 8","C 2","D 5","E 0"]','["A 33","B 34","C 35","D 36","E 37"]',
    '["A 10","B 3","C 50","D 30","E 80"]','["A 38","B 15","C 81","D 18","E 90"]','["A 48","B 40","C 45","D 47","E 49"]','["A 24","B 30","C 32","D 36","E 42"]',
    '["A 4","B 5","C 6","D 7","E 8"]','["A 15","B 16","C 17","D 18","E 19"]','["A 2","B 3","C 4","D 0","E 1"]','["A 9","B 12","C 15","D 18","E 10"]',
    '["A 20","B 16","C 17","D 15","E 13"]','["A 5","B 6","C 7","D 4","E 8"]','["A 3.3","B 4","C 2","D 3","E 5"]',
    '["A 200 cm","B 100 cm","C 50 cm","D 150 cm","E 175 cm"]','["A 4","B 3","C 2","D 5","E 6"]','["A $20","B $40","C $10","D $2","E none of these"]',
    '["A Basketball","B Netball","C Beach ball","D Tennis ball","E Cannon ball"]',
    '["A Three shoes weigh the same as one coat.","B One coat weighs the same as four shirts.","C Two shirts plus three shoes weigh the same as half a coat.","D Three shoes and two shirts weigh more than one coat.","E One coat weighs the same as 5 shirts."]',
    '["A 18, 1","B 9, 2","C 3, 6","D 10, 8","E 2, 8"]']::jsonb[];
  chk record; it jsonb; newitems jsonb; rightn int; i int; pq record; seen text[];
begin
  raise notice 'checks named like it: %', (select coalesce(string_agg(c.id || ' (paper ' || coalesce(c.paper_id::text, 'none') || ', "' || coalesce(c.title, '') || '", ' || c.right_ || ' right)', '; '), 'none')
                                            from paper_checks c where c.title ~* 'numerical.?reasoning');
  for pp in select p.id, p.title from papers p
             where coalesce(p.role, 'paper') <> 'answers'
               and (select count(*) from problems qq where qq.paper_id = p.id
                     and qq.prompt ~* 'Sandy|Albert|paper planes|dressmaker|steam train|carriages.*33|basketball|shoes|multiplied by another gives 18|1000\D+2000') >= 3
                or p.id in (select c.paper_id from paper_checks c where c.paper_id is not null and c.title ~* 'numerical.?reasoning.?practice.?test.?1') loop
    select count(*) into total_q from problems where paper_id = pp.id;
    -- Q14, split over two pages, becomes one question again
    update problems set prompt = 'A steam train can hold 10 people at one time. If each carriage can only make one trip, how many carriages are needed to take 33 people?',
           options = opts[14], status_note = 'joined into one question (it was split over two pages)'
     where paper_id = pp.id and prompt ilike '%steam train%' and prompt not ilike '%33 people%';

    for q in select chapter, idx, prompt, options from problems where paper_id = pp.id order by paper_page nulls last, idx loop
      sig := lower((select string_agg(btrim(regexp_replace(value #>> '{}', '^\s*\(?[A-Ea-e]\)?[\s.):-]+', '')), ',' order by ordinality)
                      from jsonb_array_elements(case when jsonb_typeof(q.options) = 'array' then q.options else '[]'::jsonb end) with ordinality));
      n := null;
      if sig is not null and sig <> '' then
        for i in 1..20 loop if lower(sigs[i]) = sig and sigs[i] <> '' then n := i; end if; end loop;
      end if;
      -- by its words, when the options do not say
      if n is null then
        n := case when q.prompt ~* '1000.*2000' then 1
                  when q.prompt ~* 'Sandy' then 13 when q.prompt ~* 'steam train|carriages' then 14 when q.prompt ~* 'Albert' then 15
                  when q.prompt ~* 'paper planes' then 16 when q.prompt ~* 'dressmaker|dresses' then 17 when q.prompt ~* 'basketball|cannon' then 18
                  when q.prompt ~* 'shoes.*shirts|shirts.*coat' then 19 when q.prompt ~* 'multiplied by another gives 18' then 20
                  when q.prompt ~* '8\D+11\D+15\D+20\D+26' then 3 when q.prompt ~* '1\D+3\D+9\D+27' then 5
                  when q.prompt ~* '4\D+8\D+16\D+20\D+28\D+32' then 6 when q.prompt ~* '(^|\D)2\D+4\D+8\D+16\D*\?' then 7
                  when q.prompt ~* '20\D+1\D+\?\D+2\D+40' then 4 when q.prompt ~* '\?\D+6\D+7\D+8\D+9' then 2 end;
      end if;
      if n is null then raise notice 'paper %: question %/% not recognised: %', pp.id, q.chapter, q.idx, left(q.prompt, 80); continue; end if;
      if (q.options is null or jsonb_typeof(q.options) <> 'array') then update problems set options = opts[n] where chapter = q.chapter and idx = q.idx; end if;
      update problems set source_ref = regexp_replace(pp.title, '\.[a-z0-9]+$', '', 'i') || ' · Q' || n where chapter = q.chapter and idx = q.idx;
      k := coalesce(option_text(coalesce(case when jsonb_typeof(q.options) = 'array' then q.options end, opts[n]), key_letters[n]), key_letters[n]);
      insert into problem_answers (chapter, idx, answer, answer_key, mark_mode, mark_note, verified)
      values (q.chapter, q.idx, k, k, 'auto', 'checked by hand 22 Dec 2026', true)
      on conflict (chapter, idx) do update set answer_key = excluded.answer_key, answer = excluded.answer, mark_mode = 'auto',
        mark_note = excluded.mark_note, verified = true;
      matched := matched + 1;
    end loop;
    raise notice 'paper % (%): % questions in Quest, % recognised, numbered and keyed', pp.id, pp.title, total_q, matched;

    -- his checks of this paper: his 20 answers as he wrote them, marked against the paper's 20 answers
    for chk in select c.id, c.student_id as sid, c.at as cat, c.by_parent as bp from paper_checks c
                where c.paper_id = pp.id or (c.paper_id is null and c.title ~* 'numerical.?reasoning.?practice.?test.?1') loop
      newitems := '[]'::jsonb; rightn := 0;
      for i in 1..20 loop
        select chapter, idx, prompt into pq from problems where paper_id = pp.id and source_ref ~ ('· Q' || i || '$') limit 1;
        it := jsonb_build_object('n', i::text, 'his', his_letters[i], 'right', his_letters[i] = key_letters[i],
                                 'question', coalesce(left(pq.prompt, 300), 'Question ' || i));
        if his_letters[i] = key_letters[i] then rightn := rightn + 1; end if;
        newitems := newitems || jsonb_build_array(it);
        -- his record, for the questions Quest has
        if pq.chapter is not null and not coalesce(chk.bp, false) then
          delete from attempts where student_id = chk.sid and chapter = pq.chapter and idx = pq.idx and mode = 'paper';
          insert into attempts (student_id, chapter, idx, ok, hints, working, xp, mode, answer_given, created_at)
          values (chk.sid, pq.chapter, pq.idx, his_letters[i] = key_letters[i], 0, true, 0, 'paper', his_letters[i], chk.cat);
        end if;
      end loop;
      update paper_checks set items = newitems, right_ = rightn, total = 20, marked_by = 'key' where id = chk.id;
      begin
        update paper_checks set paper_total = 20, blank = '{}' where id = chk.id;
      exception when undefined_column then null;
      end;
      raise notice 'paper check % re-marked from his sheet: % of 20 right', chk.id, rightn;
    end loop;

    -- questions the old marking wrongly put on his "weak" list are freed
    delete from weak_queue w using problems p
     where p.paper_id = pp.id and w.chapter = p.chapter and w.idx = p.idx
       and not exists (select 1 from attempts a2 where a2.student_id = w.student_id and a2.chapter = w.chapter and a2.idx = w.idx and a2.ok is false);
  end loop;
end $$;
