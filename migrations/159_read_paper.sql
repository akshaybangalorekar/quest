-- 159: a paper is read on the server, start to finish, without a browser holding it open.
--   paper_pages.text  : the text layer of a PDF page (extracted in the browser at upload; empty for scans/photos)
--   papers.role       : 'questions' or 'answers'
--   papers.answers_for: the question paper an answer key belongs to
--   papers.read_state : where the reader is (stage, rows read so far, the answer map, counts) — so each step can
--                       be retried and the reader can resume from any device
alter table public.paper_pages add column if not exists text text;
alter table public.papers add column if not exists role text not null default 'questions';
alter table public.papers add column if not exists answers_for bigint references public.papers(id) on delete set null;
alter table public.papers add column if not exists read_state jsonb not null default '{}'::jsonb;

-- what the parent sees for each file: one plain line, from one place
create or replace function public.paper_status(p_paper bigint) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'id', p.id, 'title', p.title, 'exam', p.exam, 'role', p.role, 'answers_for', p.answers_for,
    'stage', coalesce(p.read_state->>'stage', 'waiting'),
    'detail', p.read_state->>'detail',
    'pages', (select count(*) from paper_pages g where g.paper_id = p.id),
    'pages_done', (select count(*) from paper_pages g where g.paper_id = p.id and g.done),
    'questions', (select count(*) from problems q where q.paper_id = p.id),
    'ready', (select count(*) from problems q where q.paper_id = p.id and q.status in ('cleared','provisional')),
    'to_review', (select count(*) from problems q where q.paper_id = p.id and q.status not in ('cleared','provisional')))
  from papers p where p.id = p_paper and is_parent();
$$;
grant execute on function public.paper_status(bigint) to authenticated;

-- every file, newest first, with where its reading has got to — the one source for the Bank's file list
create or replace function public.papers_list() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(x order by x.id desc), '[]'::json) from (
    select p.id, p.title, p.exam, p.role, p.answers_for,
           (select k.title from papers k where k.answers_for = p.id limit 1) as key_title,
           coalesce(p.read_state->>'stage',
             case when exists (select 1 from problems q where q.paper_id = p.id) then 'done' else 'waiting' end) as stage,
           p.read_state->>'detail' as detail,
           (select count(*) from paper_pages g where g.paper_id = p.id) as pages,
           (select count(*) from problems q where q.paper_id = p.id) as questions,
           (select count(*) from problems q where q.paper_id = p.id and q.status in ('cleared','provisional')) as ready,
           (select count(*) from problems q where q.paper_id = p.id and q.status not in ('cleared','provisional')) as to_review
    from papers p) x
  where is_parent();
$$;
grant execute on function public.papers_list() to authenticated;
