-- 168: the file list says whether each paper is official, so Ananya never calls a tutor's paper official. Safe to re-run.
create or replace function public.papers_list() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(x order by x.id desc), '[]'::json) from (
    select p.id, p.title, p.exam, p.role, p.answers_for, p.created_at as uploaded_at, coalesce(p.authority, '') like 'official_%' as official,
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
