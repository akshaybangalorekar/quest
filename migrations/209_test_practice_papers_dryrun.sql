-- ============================================================================
-- 209 · A TEST, NOT A CHANGE — it always ends with an error on purpose, so NOTHING it does is kept (the whole run is
-- rolled back) and it is never recorded as applied: run it as often as you like.
-- It sits a practice paper for every part of every exam, as Atharv would, on the live question bank, and prints:
--   format — questions asked for vs set, minutes, answer style (options A–E), topics covered;
--   quality — at his level, new to him, pictures that show, no retired or unkeyed questions;
--   marking — half answered right (by letter), a few wrong, a few left blank: score, "not done", the report card made,
--             and the next step (harder / same / practice).
-- ============================================================================
do $$
declare
  kid uuid := coalesce((select student_id from profiles where student_id = '95ce8d94-799f-4528-b8fe-b840731e6a9e'),
                       (select student_id from profiles where coalesce(name, '') ilike 'atharv%' order by student_id limit 1));
  fam record; part json; p json; f json; it json; k int; n int; eid uuid; opts int; bad int; fresh int; pics int;
  topics int; spread text; lvl text; ans text; key text; lines int := 0; npas int; breaks int;
begin
  if kid is null then raise exception 'no student found'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', kid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', kid::text, true);

  for fam in select family from exam_profiles where family in ('aas', 'edutest', 'elms', 'amc', 'icas') order by family loop
    for part in select value from json_array_elements(exam_parts(fam.family)::json) loop
      if coalesce((part->>'writing')::boolean, false) then
        raise notice '% · %: writing — one piece, % min (marked by Ananya, not by key)', fam.family, part->>'part', part->>'minutes';
        continue;
      end if;
      if json_array_length(coalesce(part->'chapters', '[]'::json)) = 0 then
        raise notice '% · %: NO TOPICS LINKED — no paper can be made for this part yet', fam.family, part->>'part';
        continue;
      end if;
      p := start_paper(fam.family, part->>'part', array(select (x #>> '{}')::int from json_array_elements(part->'chapters') x),
                       (part->>'questions')::int, (part->>'minutes')::int);
      eid := (p->>'exam_id')::uuid;
      n := json_array_length(p->'items');
      select count(*) filter (where json_typeof(i->'options') = 'array' and json_array_length(i->'options') = 5),
             count(*) filter (where not exists (select 1 from problems q where q.chapter = (i->>'chapter')::int and q.idx = (i->>'idx')::int
                                                  and q.status in ('cleared', 'provisional'))),
             count(*) filter (where not exists (select 1 from attempts a where a.student_id = kid and a.chapter = (i->>'chapter')::int
                                                  and a.idx = (i->>'idx')::int and a.exam_id is distinct from eid)),
             count(*) filter (where i->>'diagram_svg' is not null or i->>'diagram_url' is not null),
             count(distinct i->>'chapter')
        into opts, bad, fresh, pics, topics
        from json_array_elements(p->'items') i;
      select string_agg(c || '×' || cnt, ' ') into spread from (select i->>'chapter' c, count(*) cnt from json_array_elements(p->'items') i group by 1 order by 1) s;
      select string_agg(d || ':' || cnt, ' ') into lvl from (select i->>'difficulty' d, count(*) cnt from json_array_elements(p->'items') i group by 1 order by 1) s;
      raise notice '% · % — asked % in % min, set % (%), level %; 5 options: %/%, new to him: %/%, with a picture: %, not ready: %; topics % of % (%); difficulty %',
        fam.family, part->>'part', part->>'questions', p->>'minutes', n, case when (p->>'short')::boolean then 'SHORT' else 'full' end,
        p->>'level', opts, n, fresh, n, pics, bad, topics, json_array_length(part->'chapters'), spread, lvl;

      -- reading parts: how many passages, and is every passage's questions together (a passage never comes back later)
      with s as (select t.pos, (regexp_match(t.i->>'prompt', '^(.*)\n\nQuestion:'))[1] as pas
                   from json_array_elements(p->'items') with ordinality as t(i, pos)),
           g as (select pas, lag(pas) over (order by pos) as prev from s where pas is not null)
      select count(distinct pas), count(*) filter (where prev is distinct from pas) into npas, breaks from g;
      if npas > 0 then
        raise notice '      reading: % passages, %', npas, case when breaks = npas then 'each passage''s questions together' else 'PASSAGES MIXED (' || breaks || ' switches)' end;
      end if;

      -- he answers: the first half right (tapping the right option, as on his screen), then two wrong, the rest blank
      k := 0;
      for it in select value from json_array_elements(p->'items') loop
        k := k + 1;
        select coalesce(nullif(btrim(a.answer_key), ''), a.answer) into key from problem_answers a
         where a.chapter = (it->>'chapter')::int and a.idx = (it->>'idx')::int;
        if k <= n / 2 then
          ans := coalesce((select o #>> '{}' from json_array_elements(case when json_typeof(it->'options') = 'array' then it->'options' else '[]'::json end) o
                            where same_answer_q((it->>'chapter')::int, (it->>'idx')::int, o #>> '{}', key) limit 1), key);
        elsif k <= n / 2 + 2 then ans := 'zzz';
        else ans := null;
        end if;
        if ans is not null then perform submit_answer((it->>'chapter')::int, (it->>'idx')::int, ans, 0, false, 'mock', null, eid); end if;
      end loop;
      f := finish_exam(eid);
      raise notice '      marked: % of % (% pct), answered %, next step: %, report card: %',
        f->>'score', f->>'total', f->>'pct', f->>'answered', f->>'next',
        coalesce((select title || ' — ' || right_ || ' right of ' || total || ' answered, ' || coalesce(paper_total, 0) || ' set, not done: ' || coalesce(array_length(blank, 1), 0)
                    from paper_checks where id = (f->>'check_id')::bigint), 'NONE');
      lines := lines + 1;
    end loop;
  end loop;
  raise exception 'DRY RUN FINISHED — % papers sat and marked; everything above was rolled back, nothing was kept', lines;
end $$;
