-- ============================================================================
-- 204 · Numerical Reasoning Practice Test 1 — his checks re-marked FIRST and on their own, then the bank repaired
-- question by question, each step protected (23 Dec: "no change" after 202 — a single failing step, such as joining the
-- split Q14 into a text another copy already holds, undid the whole repair). Nothing here can stop the re-marking.
-- Every step reports what it did, so the run's log is the proof. Safe to re-run.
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
  chk record; it jsonb; newitems jsonb; rightn int; i int; pq record; seen text[]; ids bigint[]; nchecks int := 0;
begin
  -- the papers that are this test: his checks point to them, or they hold its own questions
  select array_agg(distinct id) into ids from (
    select c.paper_id as id from paper_checks c where c.paper_id is not null and c.title ~* 'numerical.?reasoning.?practice.?test.?1'
    union
    select p.id from papers p where coalesce(p.role, 'paper') <> 'answers' and p.title ~* 'numerical.?reasoning.?practice.?test.?1'
    union
    select p.id from papers p where (select count(*) from problems qq where qq.paper_id = p.id
             and qq.prompt ~* 'Sandy|Albert|paper planes|dressmaker|steam train|carriages.*33|multiplied by another gives 18|1000\D+2000') >= 3) x;
  raise notice 'papers that are this test: %', coalesce(array_to_string(ids, ', '), 'none');

  -- 1. HIS CHECKS, FIRST: his 20 answers as he wrote them, against the paper's 20 answers. No bank write can stop this.
  for chk in select c.id, c.student_id as sid, c.at as cat, c.by_parent as bp, c.paper_id as pid from paper_checks c
              where c.title ~* 'numerical.?reasoning.?practice.?test.?1' or c.paper_id = any(coalesce(ids, '{}')) loop
    begin
      newitems := '[]'::jsonb; rightn := 0;
      for i in 1..20 loop
        it := jsonb_build_object('n', i::text, 'his', his_letters[i], 'right', his_letters[i] = key_letters[i], 'question', 'Question ' || i);
        if his_letters[i] = key_letters[i] then rightn := rightn + 1; end if;
        newitems := newitems || jsonb_build_array(it);
      end loop;
      update paper_checks set items = newitems, right_ = rightn, total = 20, marked_by = 'key' where id = chk.id;
      begin update paper_checks set paper_total = 20, blank = '{}' where id = chk.id; exception when undefined_column then null; end;
      nchecks := nchecks + 1;
      raise notice 'paper check % (paper %) re-marked from his sheet: % of 20 right', chk.id, coalesce(chk.pid::text, 'none'), rightn;
    exception when others then raise notice 'paper check %: could not re-mark — %', chk.id, sqlerrm;
    end;
  end loop;
  raise notice '% paper checks re-marked', nchecks;

  -- 2. THE BANK, each question on its own: numbered, keyed — a step that fails is reported and skipped, never fatal
  for pp in select id, title from papers where id = any(coalesce(ids, '{}')) loop
    matched := 0;
    for q in select chapter, idx, prompt, options from problems where paper_id = pp.id order by paper_page nulls last, idx loop
      begin
        sig := lower((select string_agg(btrim(regexp_replace(value #>> '{}', '^\s*\(?[A-Ea-e]\)?[\s.):-]+', '')), ',' order by ordinality)
                        from jsonb_array_elements(case when jsonb_typeof(q.options) = 'array' then q.options else '[]'::jsonb end) with ordinality));
        n := null;
        if sig is not null and sig <> '' then
          for i in 1..20 loop if lower(sigs[i]) = sig and sigs[i] <> '' then n := i; end if; end loop;
        end if;
        if n is null then
          n := case when q.prompt ~* '1000.*2000' then 1
                    when q.prompt ~* 'Sandy' then 13 when q.prompt ~* 'steam train|carriages' then 14 when q.prompt ~* 'Albert' then 15
                    when q.prompt ~* 'paper planes' then 16 when q.prompt ~* 'dressmaker|dresses' then 17 when q.prompt ~* 'basketball|cannon' then 18
                    when q.prompt ~* 'shoes.*shirts|shirts.*coat' then 19 when q.prompt ~* 'multiplied by another gives 18' then 20
                    when q.prompt ~* '8\D+11\D+15\D+20\D+26' then 3 when q.prompt ~* '1\D+3\D+9\D+27' then 5
                    when q.prompt ~* '4\D+8\D+16\D+20\D+28\D+32' then 6 when q.prompt ~* '(^|\D)2\D+4\D+8\D+16\D*\?' then 7
                    when q.prompt ~* '20\D+1\D+\?\D+2\D+40' then 4 when q.prompt ~* '\?\D+6\D+7\D+8\D+9' then 2 end;
        end if;
        if n is null then raise notice 'paper % question %/% not recognised (left alone): %', pp.id, q.chapter, q.idx, left(q.prompt, 70); continue; end if;
        if q.options is null or jsonb_typeof(q.options) <> 'array' then update problems set options = opts[n] where chapter = q.chapter and idx = q.idx; end if;
        update problems set source_ref = regexp_replace(pp.title, '\.[a-z0-9]+$', '', 'i') || ' · Q' || n where chapter = q.chapter and idx = q.idx;
        k := coalesce(option_text(coalesce(case when jsonb_typeof(q.options) = 'array' then q.options end, opts[n]), key_letters[n]), key_letters[n]);
        insert into problem_answers (chapter, idx, answer, answer_key, mark_mode, mark_note, verified)
        values (q.chapter, q.idx, k, k, 'auto', 'checked by hand 23 Dec 2026', true)
        on conflict (chapter, idx) do update set answer_key = excluded.answer_key, answer = excluded.answer, mark_mode = 'auto',
          mark_note = excluded.mark_note, verified = true;
        matched := matched + 1;
      exception when others then raise notice 'paper % question %/%: skipped — %', pp.id, q.chapter, q.idx, sqlerrm;
      end;
    end loop;
    raise notice 'paper % (%): % questions numbered and keyed', pp.id, pp.title, matched;
  end loop;

  -- 3. his record and his "weak" list, from the re-marked checks (each step protected)
  for chk in select c.id, c.items as its, c.student_id as sid, c.at as cat, c.by_parent as bp from paper_checks c
              where c.title ~* 'numerical.?reasoning.?practice.?test.?1' or c.paper_id = any(coalesce(ids, '{}')) loop
    begin
      for it in select value from jsonb_array_elements(chk.its) loop
        select chapter, idx into pq from problems where paper_id = any(coalesce(ids, '{}')) and source_ref ~ ('· Q' || (it->>'n') || '$') limit 1;
        if pq.chapter is not null and not coalesce(chk.bp, false) then
          delete from attempts where student_id = chk.sid and chapter = pq.chapter and idx = pq.idx and mode = 'paper';
          insert into attempts (student_id, chapter, idx, ok, hints, working, xp, mode, answer_given, created_at)
          values (chk.sid, pq.chapter, pq.idx, (it->>'right')::boolean, 0, true, 0, 'paper', it->>'his', chk.cat);
          if (it->>'right')::boolean then
            delete from weak_queue w where w.student_id = chk.sid and w.chapter = pq.chapter and w.idx = pq.idx
              and not exists (select 1 from attempts a2 where a2.student_id = w.student_id and a2.chapter = w.chapter and a2.idx = w.idx and a2.ok is false);
          end if;
        end if;
      end loop;
    exception when others then raise notice 'paper check % record: skipped — %', chk.id, sqlerrm;
    end;
  end loop;
  raise notice 'done';
end $$;
