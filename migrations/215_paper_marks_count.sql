-- ============================================================================
-- 215 · Marks from his papers count towards his topics (23 Dec). A paper he did on paper and sent in was marked
-- question by question (paper_checks), but those marks never reached his topic labels: the Edutest card said "Not
-- started" after an 18 of 20. Now each marked question of a paper check is matched to the same question in the bank
-- (by its words) and recorded as his answer to it, dated when the paper was marked — so the topic labels ("8 of his
-- last 10"), "new to him" and the plan all see it.
--   · only questions marked right or wrong count: a blank, an unreadable answer or a mark held for the parent's check
--     does not;
--   · the newest check of a paper replaces an older check of the same paper (a paper sent twice counts once);
--   · a practice paper made in the app is left alone: its answers were recorded as he gave them.
-- A paper whose questions are not in the bank cannot be matched; the report below says how many matched. Safe to re-run.
-- ============================================================================
create or replace function public.credit_paper_check(p_check bigint) returns int
language plpgsql security definer set search_path = public as $$
declare c record; n int := 0;
  norm constant text := '[^a-z0-9]';
begin
  select * into c from paper_checks where id = p_check;
  if c.id is null then return 0; end if;
  if exists (select 1 from exam_mocks m where m.check_id = c.id) then return 0; end if;   -- an in-app practice paper
  -- this paper's earlier checks are replaced by this one
  delete from attempts a
   where a.student_id = c.student_id and a.mode like 'paper#%'
     and substr(a.mode, 7) in (select o.id::text from paper_checks o
                                where o.student_id = c.student_id and o.id <> c.id
                                  and (o.paper_id = c.paper_id or o.title = c.title));
  delete from attempts a where a.student_id = c.student_id and a.mode = 'paper#' || c.id;
  insert into attempts (student_id, chapter, idx, ok, answer_given, mode, created_at, updated_at)
  select distinct on (m.chapter, m.idx) c.student_id, m.chapter, m.idx, (i->>'right')::boolean, left(i->>'his', 200),
         'paper#' || c.id, c.at, c.at
    from jsonb_array_elements(c.items) i
    cross join lateral (
      select p.chapter, p.idx from problems p,
             lateral (select regexp_replace(lower(p.prompt), norm, '', 'g') as a, regexp_replace(lower(i->>'question'), norm, '', 'g') as b) t
       where p.status in ('cleared', 'provisional')
         and least(length(t.a), length(t.b)) >= 25
         and left(t.a, least(70, length(t.a), length(t.b))) = left(t.b, least(70, length(t.a), length(t.b)))
       order by (p.paper_id is not distinct from c.paper_id) desc, p.chapter, p.idx
       limit 1) m
   where i->>'right' in ('true', 'false')
     and not coalesce((i->>'held')::boolean, false);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.credit_paper_check(bigint) from anon, authenticated;

create or replace function public.paper_check_credit_trg() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform credit_paper_check(new.id);
  return new;
end $$;
drop trigger if exists paper_check_credit on public.paper_checks;
create trigger paper_check_credit after insert or update of items on public.paper_checks
  for each row execute function public.paper_check_credit_trg();

-- the papers already marked: the newest check of each paper
do $$
declare r record; got int; total int := 0; marked int;
begin
  for r in select distinct on (student_id, coalesce(paper_id::text, title)) id, title,
                  (select count(*) from jsonb_array_elements(items) i where i->>'right' in ('true', 'false')) as m
             from paper_checks c
            where not exists (select 1 from exam_mocks x where x.check_id = c.id)
            order by student_id, coalesce(paper_id::text, title), at desc loop
    got := credit_paper_check(r.id);
    total := total + got;
    raise notice '%: % of % marked questions matched in the bank and counted', r.title, got, r.m;
  end loop;
  raise notice 'answers from his papers now counted: %', total;
end $$;
