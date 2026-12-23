-- ============================================================================
-- 213 · Reading papers read like the real test (23 Dec). The practice paper took reading questions one topic at a time
-- in turn, so one paper jumped between four or five passages — two questions on "The Kite Repair", then one on "The
-- Rock Pool", then back. Now a reading part picks WHOLE passages (unseen ones first) and keeps each passage's questions
-- together, in order; the paper screen shows the passage once, above its questions. Every other part is unchanged.
-- Safe to re-run.
-- ============================================================================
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

  -- a reading part is read passage by passage, as in the real test: whole passages are chosen (unseen ones first, the
  -- part's topics in turn) and each passage's questions come together, in order. Every other part is spread over its
  -- topics (one from each in turn), never-answered first, nearest his level, then random, easiest first.
  create temp table if not exists _pool (chapter int, idx int, prompt text, options jsonb, diagram_svg text, diagram_url text,
                                         difficulty int, fresh boolean, r float8, passage text) on commit drop;
  truncate _pool;
  insert into _pool
  select p.chapter, p.idx, p.prompt, to_jsonb(p.options), p.diagram_svg, p.diagram_url, coalesce(p.difficulty, 2),
         not exists (select 1 from attempts a where a.student_id = v_student and a.chapter = p.chapter and a.idx = p.idx),
         random(), (regexp_match(p.prompt, '^(.*)\n\nQuestion:'))[1]
    from problems p
    join problem_answers k on k.chapter = p.chapter and k.idx = p.idx
     and coalesce(nullif(btrim(k.answer_key), ''), nullif(btrim(k.answer), '')) is not null
     and coalesce(k.mark_mode, 'auto') <> 'manual'
   where p.chapter = any(p_chapters) and p.status in ('cleared', 'provisional')
     and paper_ready(p.diagram_svg, p.diagram_url, p.diagram_box);

  if exists (select 1 from _pool where passage is not null) then
    with pas as (
      select chapter, passage, count(*) as n, sum(fresh::int) as nfresh, random() as r
        from _pool where passage is not null group by chapter, passage
    ), turned as (
      select *, row_number() over (partition by chapter order by nfresh desc, r) as turn from pas
    ), ordered as (
      select *, row_number() over (order by turn, nfresh desc, r) as prank,
             coalesce(sum(n) over (order by turn, nfresh desc, r rows between unbounded preceding and 1 preceding), 0) as before
        from turned
    ), chosen as (
      select q.*, o.prank from _pool q join ordered o on o.chapter = q.chapter and o.passage = q.passage
       where o.before < greatest(1, coalesce(p_count, 20))
       order by o.prank, q.idx limit greatest(1, coalesce(p_count, 20))
    )
    select coalesce(json_agg(json_build_object('chapter', c.chapter, 'idx', c.idx, 'prompt', c.prompt, 'options', c.options,
              'diagram_svg', c.diagram_svg, 'diagram_url', c.diagram_url, 'difficulty', c.difficulty)
              order by c.prank, c.idx), '[]'::json)
      into v_items from chosen c;
  else
    with ranked as (
      select *, row_number() over (partition by chapter order by fresh desc, abs(difficulty - v_level), r) as turn
        from _pool
    ), chosen as (
      select * from ranked order by turn, fresh desc, abs(difficulty - v_level), r limit greatest(1, coalesce(p_count, 20))
    )
    select coalesce(json_agg(json_build_object('chapter', c.chapter, 'idx', c.idx, 'prompt', c.prompt, 'options', c.options,
              'diagram_svg', c.diagram_svg, 'diagram_url', c.diagram_url, 'difficulty', c.difficulty)
              order by c.difficulty, c.r), '[]'::json)
      into v_items from chosen c;
  end if;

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
