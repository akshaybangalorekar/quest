-- 158: the parent's review list shows everything that is not ready (held back or waiting to be checked), with the
-- options and the stored answer, so a parent can judge it — and a parent can approve one with a single tap.

create or replace function public.ambiguous_questions(p_limit integer default 100) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(row_to_json(x) order by x.chapter, x.idx), '[]'::json) from (
    select p.chapter, p.idx, p.prompt, p.status, p.options,
           (p.diagram_svg is not null or p.diagram_box is not null) as has_figure,
           coalesce(nullif(btrim(p.status_note), ''), case when p.status = 'draft' then 'not checked yet'
                                                         else 'no reason was recorded' end) as why,
           coalesce(p.source_ref, 'source not recorded') as source_ref,
           a.answer_key, a.mark_mode,
           e.key as exam, s.title as strand
    from problems p
    join strands s on s.n = p.chapter
    join exams e on e.id = s.exam_id
    left join problem_answers a on a.chapter = p.chapter and a.idx = p.idx
    where p.status not in ('cleared', 'provisional')
    order by p.chapter, p.idx
    limit least(greatest(p_limit, 1), 300)) x;
$$;
grant execute on function public.ambiguous_questions(integer) to authenticated;

-- a parent read it and it is right: it becomes usable (provisional), with a note saying who approved it
create or replace function public.approve_question(p_chapter int, p_idx int) returns json
language plpgsql security definer set search_path = public as $$
declare v_key text;
begin
  if not is_parent() then raise exception 'only a parent can do this' using errcode = '42501'; end if;
  select answer_key into v_key from problem_answers where chapter = p_chapter and idx = p_idx;
  update problems set status = 'provisional',
         status_note = case when coalesce(btrim(v_key), '') = '' then 'approved by a parent — a parent marks it'
                            else 'approved by a parent' end,
         status_at = now()
   where chapter = p_chapter and idx = p_idx;
  return json_build_object('approved', found, 'auto_marked', coalesce(btrim(v_key), '') <> '');
end $$;
grant execute on function public.approve_question(int, int) to authenticated;
