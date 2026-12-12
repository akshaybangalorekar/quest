-- 169: the check-in (placement) said "there are no questions in the bank yet" with 770 ready. It counted questions
-- by three old flags (verified, verify_note, gate_state) that new questions never set. "Ready" has one meaning
-- everywhere: status cleared or provisional (v_problems_ok) — and it must have an answer the app can mark.
-- Safe to re-run.
create or replace function public.start_placement(p_count integer default 12)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_student uuid := coalesce(viewing_student(), auth.uid());
  v_exam uuid; v_items json;
begin
  if v_student is null then raise exception 'not signed in' using errcode = '28000'; end if;

  with ready as (
    select p.chapter, p.idx, p.difficulty, e.key
    from v_problems_ok p
    join strands s on s.n = p.chapter
    join exams e on e.id = s.exam_id
    join problem_answers a on a.chapter = p.chapter and a.idx = p.idx
    where coalesce(btrim(a.answer_key), '') <> '' and coalesce(a.mark_mode, 'auto') <> 'manual'
      and (p.diagram_svg is not null or p.diagram_box is not null
           or p.prompt !~* '(diagram|figure|shown (below|above)|in the picture)')
  ),
  per as (select greatest(1, ceil(coalesce(p_count, 12)::numeric / greatest(1, (select count(distinct key) from ready))))::int as want),
  picks as (
    select chapter, idx, key, row_number() over (partition by key order by difficulty, random()) as rn from ready
  )
  select json_agg(json_build_object('chapter', chapter, 'idx', idx, 'exam', key) order by key, rn) into v_items
  from picks where rn <= (select want from per);

  if v_items is not null and json_array_length(v_items) > coalesce(p_count, 12) then
    select json_agg(x order by x->>'exam') into v_items
    from (select x from json_array_elements(v_items) x limit coalesce(p_count, 12)) t;
  end if;

  insert into exam_mocks (student_id, kind, scope, total, pass_bar, started_at, minutes)
  values (v_student, 'placement', 'all his exams', coalesce(json_array_length(v_items), 0), 60, now(), 20)
  returning id into v_exam;

  insert into exam_items (exam_id, chapter, idx)
  select v_exam, (i->>'chapter')::int, (i->>'idx')::int from json_array_elements(coalesce(v_items, '[]'::json)) i;

  return json_build_object('exam_id', v_exam, 'minutes', 20,
    'items', coalesce((select json_agg(json_build_object('chapter', p.chapter, 'idx', p.idx,
                'exam', e.key, 'prompt', p.prompt, 'diagram_svg', p.diagram_svg, 'options', p.options,
                'status', p.status) order by e.key, p.idx)
      from exam_items ei
      join v_problems_ok p on p.chapter = ei.chapter and p.idx = ei.idx
      join strands s on s.n = p.chapter join exams e on e.id = s.exam_id
      where ei.exam_id = v_exam), '[]'::json));
end $$;
grant execute on function public.start_placement(integer) to authenticated;
