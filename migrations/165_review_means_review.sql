-- 165: "waiting for your review" means a question that needs YOU — not one Ananya is still checking.
-- A question from a paper that is being read right now is still in the checker's hands, so it is not counted
-- in the strip, the file list or the review list until the checker has finished with it. Safe to re-run.

create or replace function public.needs_parent(p_status text, p_paper bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when p_status in ('cleared', 'provisional') then false
    when p_status = 'draft' and p_paper is not null and exists (
      select 1 from papers x where x.id = p_paper
         and coalesce(x.read_state->>'stage', '') in ('reading', 'answers', 'saving', 'checking')) then false
    else true end;
$$;

create or replace function public.ambiguous_questions(p_limit integer default 100) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(row_to_json(x) order by x.chapter, x.idx), '[]'::json) from (
    select p.chapter, p.idx, p.prompt, p.status, p.options,
           (p.diagram_svg is not null or p.diagram_box is not null) as has_figure,
           coalesce(nullif(btrim(p.status_note), ''), case when p.status = 'draft'
             then 'never checked — read it and decide' else 'no reason was recorded' end) as why,
           coalesce(p.source_ref, 'source not recorded') as source_ref,
           a.answer_key, a.mark_mode,
           e.key as exam, s.title as strand
    from problems p
    join strands s on s.n = p.chapter
    join exams e on e.id = s.exam_id
    left join problem_answers a on a.chapter = p.chapter and a.idx = p.idx
    where needs_parent(p.status, p.paper_id)
    order by p.chapter, p.idx
    limit least(greatest(p_limit, 1), 300)) x;
$$;
grant execute on function public.ambiguous_questions(integer) to authenticated;

create or replace function public.papers_list() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(x order by x.id desc), '[]'::json) from (
    select p.id, p.title, p.exam, p.role, p.answers_for, p.created_at as uploaded_at,
           (select k.title from papers k where k.answers_for = p.id limit 1) as key_title,
           coalesce(p.read_state->>'stage',
             case when exists (select 1 from problems q where q.paper_id = p.id) then 'done' else 'waiting' end) as stage,
           p.read_state->>'detail' as detail,
           (select count(*) from paper_pages g where g.paper_id = p.id) as pages,
           (select count(*) from problems q where q.paper_id = p.id) as questions,
           (select count(*) from problems q where q.paper_id = p.id and q.status in ('cleared','provisional')) as ready,
           (select count(*) from problems q where q.paper_id = p.id and needs_parent(q.status, q.paper_id)) as to_review
    from papers p) x
  where is_parent();
$$;
grant execute on function public.papers_list() to authenticated;

create or replace function public.attention() returns json
language plpgsql stable security definer set search_path = public as $$
declare
  v_parent boolean := is_parent();
  v_waiting int;
  v_bal json; v_may json;
begin
  select count(*) into v_waiting from problems where needs_parent(status, paper_id);
  if not v_parent then
    return json_build_object('parent', false, 'review_waiting', v_waiting);
  end if;
  v_bal := model_balance();
  v_may := may_call_model();
  return json_build_object(
    'parent', true,
    'review_waiting', v_waiting,
    'exam_changes', (select coalesce(json_agg(name order by name), '[]'::json) from exam_profiles where pending is not null),
    'month_spent_inr', round(coalesce((v_bal->'month'->>'inr')::numeric, 0) * 1.18),
    'month_cap_inr', (v_bal->>'month_cap_inr')::numeric,
    'estimated_left_inr', (v_bal->>'estimated_left_inr')::numeric,
    'balance_entered', coalesce((v_bal->>'balance_inr')::numeric, 0) > 0,
    'low', (v_bal->>'low')::boolean,
    'paused', not coalesce((v_may->>'allowed')::boolean, true),
    'paused_reason', v_may->>'reason');
end $$;
grant execute on function public.attention() to authenticated;
