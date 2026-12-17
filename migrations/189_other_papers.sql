-- 189: a paper that is not for one of his exams (a school worksheet, a tutor's sheet, a book). It is saved under his
-- nearest exam (so it is read, checked and served by the same machinery), with other_subject set: its questions are
-- filed only into that subject's official topics of that exam, labelled "From school / tutor", and a question that
-- fits none of his exam topics is kept with the paper but not used for practice. The parent's list shows it as an
-- "other" paper.
-- Safe to re-run.

alter table papers add column if not exists other_subject text check (other_subject in ('maths', 'reasoning', 'reading', 'writing'));

create or replace function public.set_paper_other(p_id bigint, p_subject text) returns json
language plpgsql security definer set search_path = public as $$
begin
  if not (is_parent() or exists (select 1 from papers where id = p_id and student_id = auth.uid())) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_subject not in ('maths', 'reasoning', 'reading', 'writing') then raise exception 'subject must be maths, reasoning, reading or writing'; end if;
  update papers set other_subject = p_subject where id = p_id and student_id = coalesce(viewing_student(), auth.uid());
  return json_build_object('ok', found);
end $$;
grant execute on function public.set_paper_other(bigint, text) to authenticated;

-- the parent's list: which papers are "other" (school, tutor, a book), and their subject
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
           (select count(*) from problems q where q.paper_id = p.id and needs_parent(q.status, q.paper_id)) as to_review,
           (p.uploaded_by is not null and p.uploaded_by = p.student_id) as by_child,
           p.other_subject
    from papers p) x
  where is_parent();
$$;
grant execute on function public.papers_list() to authenticated;
