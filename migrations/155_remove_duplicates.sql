-- 155: duplicates are removed from the bank rather than counted as "held back".
-- A duplicate is not a wrong question — it is a second copy of one that is kept. Counting the copies as
-- held back made it look as if hundreds of questions were faulty. Each copy is archived first, so nothing
-- is lost, and a copy that any of his work points at is left alone.

create table if not exists public.removed_duplicates (
  chapter int, idx int, prompt text, kept_as text, row jsonb, answer jsonb,
  removed_at timestamptz default now(),
  primary key (chapter, idx)
);
alter table public.removed_duplicates enable row level security;

create temporary table to_remove on commit drop as
select p.chapter, p.idx,
       coalesce(substring(p.status_note from 'same question as ([0-9]+/[0-9]+)'), '') as kept_as
from problems p
where p.status = 'failed'
  and (p.status_note ilike '%same question as%' or p.status_note ilike 'a test row%')
  and not exists (select 1 from attempts a where a.chapter = p.chapter and a.idx = p.idx)
  and not exists (select 1 from exam_items e where e.chapter = p.chapter and e.idx = p.idx)
  and not exists (select 1 from working_reviews w where w.chapter = p.chapter and w.idx = p.idx)
  and not exists (select 1 from weak_queue q where q.chapter = p.chapter and q.idx = p.idx)
  and not exists (select 1 from skipped_questions s where s.chapter = p.chapter and s.idx = p.idx);

insert into removed_duplicates (chapter, idx, prompt, kept_as, row, answer)
select p.chapter, p.idx, p.prompt, r.kept_as, to_jsonb(p),
       (select to_jsonb(a) from problem_answers a where a.chapter = p.chapter and a.idx = p.idx)
from problems p join to_remove r using (chapter, idx)
on conflict (chapter, idx) do nothing;

-- problem_answers and exam_map follow by ON DELETE CASCADE
delete from problems p using to_remove r where p.chapter = r.chapter and p.idx = r.idx;

select (select count(*) from removed_duplicates) as archived,
       (select count(*) from problems) as questions_now,
       (select count(*) from problems where status in ('cleared','provisional')) as ready,
       (select count(*) from problems where status not in ('cleared','provisional')) as to_review;
