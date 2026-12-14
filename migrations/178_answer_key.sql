-- ============================================================================
-- 178_answer_key.sql
-- "0 new questions to try" on every exam: bank_left and start_exam looked for the answer in problem_answers.answer,
-- but questions read from uploaded papers keep it in answer_key (answer is empty). A question counts as markable when
-- either holds it — the same rule start_placement uses. Run once. Safe to re-run.
-- ============================================================================

create or replace function public.bank_left(v uuid)
returns table (family text, section text, subject text, ready int, left_ int)
language sql stable security definer set search_path = public as $$
  select x.key,
         coalesce(s.section, case when s.source = 'book' then 'Mathematics' else 'Your papers' end),
         coalesce(s.subject, 'maths'),
         count(*)::int,
         (count(*) filter (where case when coalesce(s.subject, 'maths') = 'writing'
                 then not exists (select 1 from writing_pieces w where w.student_id = v and w.prompt = p.prompt)
                 else not exists (select 1 from attempts a where a.student_id = v and a.chapter = p.chapter and a.idx = p.idx) end))::int
    from problems p
    join strands s on s.n = p.chapter
    join exams x on x.id = s.exam_id
    left join problem_answers pa on pa.chapter = p.chapter and pa.idx = p.idx
   where p.status in ('cleared', 'provisional')
     and (coalesce(s.subject, 'maths') = 'writing'
          or coalesce(nullif(btrim(pa.answer_key), ''), nullif(btrim(pa.answer), '')) is not null)
   group by 1, 2, 3;
$$;

create or replace function public.start_exam(
  p_kind text default 'mock', p_chapters int[] default null, p_count int default 10,
  p_minutes int default 40, p_pass int default 70
) returns json
language plpgsql security definer set search_path = public as $$
declare v_student uuid := auth.uid(); v_id uuid; v_items json;
begin
  if v_student is null then raise exception 'not signed in' using errcode = '28000'; end if;
  insert into exam_mocks (student_id, kind, scope, total, pass_bar, started_at)
  values (v_student, coalesce(p_kind, 'mock'),
          case when p_chapters is null then 'all' else array_to_string(p_chapters, ',') end,
          coalesce(p_count, 10), coalesce(p_pass, 70), now())
  returning id into v_id;

  select coalesce(json_agg(row_to_json(t) order by t.ord), '[]'::json) into v_items
  from (
    select p.chapter, p.idx, p.prompt, p.options, p.diagram_svg, p.difficulty, row_number() over () as ord
      from problems p
      join problem_answers a on a.chapter = p.chapter and a.idx = p.idx
       and coalesce(nullif(btrim(a.answer_key), ''), nullif(btrim(a.answer), '')) is not null
      join strands s on s.n = p.chapter and s.subject <> 'writing'
     where p.status in ('cleared', 'provisional')
       and (p_chapters is null or p.chapter = any(p_chapters))
     order by random()
     limit greatest(1, coalesce(p_count, 10))
  ) t;

  update exam_mocks set total = json_array_length(v_items) where id = v_id;
  return json_build_object('exam_id', v_id, 'minutes', coalesce(p_minutes, 40),
                           'pass_bar', coalesce(p_pass, 70), 'items', v_items);
end $$;
grant execute on function public.start_exam(text, int[], int, int, int) to authenticated;
