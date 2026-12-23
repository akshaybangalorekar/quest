-- ============================================================================
-- 206 · Two clean-ups found reading his whole chat and the question bank (23 Dec). Safe to re-run.
--   1. HIS CONVERSATION HELD HIS PARENT'S. Every reply Ananya wrote to a parent was saved twice: once in the
--      parent's thread and once in his. So she read her own notes to Mum ("he's kept going…", "nothing has moved
--      since my last reassessment") as part of HIS conversation — where he was, how far the review had got, what to
--      say when he came back. The copies in his thread are removed (the parent's thread keeps them); weekly reports
--      move to the parent's thread; and the bare "Let's get going." lines (an empty answer that was saved) go.
--   2. QUESTIONS BELOW THE EXAM'S LEVEL, OR OF THE WRONG KIND, ARE RETIRED (kept, never served):
--      - the first maths questions written for AAS from its website (one step, Year 3–4 level: "240 + 180");
--      - the same kind in Edutest (ferry times filed under "Algebra", one-step measurement and number);
--      - Edutest "Matrices" written as matrix algebra — in Edutest and AAS, "matrices" are NUMBER MATRICES (grids).
--      A retired question is not served, not counted as ready, and not put in front of a parent to review.
-- ============================================================================

-- 1. his thread holds only his conversation
do $$
declare n int;
begin
  delete from chat_messages c
   where coalesce(c.thread, 'child') = 'child' and c.role = 'coach' and c.meta->>'mode' = 'parent'
     and exists (select 1 from chat_messages p where p.student_id = c.student_id and p.thread = 'parent'
                   and p.role = 'coach' and p.body = c.body);
  get diagnostics n = row_count;
  raise notice 'replies to a parent removed from his conversation (the parent''s copy kept): %', n;

  update chat_messages set thread = 'parent'
   where coalesce(thread, 'child') = 'child' and role = 'coach' and meta->>'mode' in ('parent', 'weekly', 'parent-weekly');
  get diagnostics n = row_count;
  raise notice 'parent-facing messages moved to the parent''s conversation: %', n;

  delete from chat_messages where role = 'coach' and btrim(body) = 'Let''s get going.';
  get diagnostics n = row_count;
  raise notice 'empty "Let''s get going." lines removed: %', n;
end $$;

-- 2. a retired question is never served and never waits for a parent
create or replace function public.needs_parent(p_status text, p_paper bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when p_status in ('cleared', 'provisional', 'retired') then false
    when p_status = 'draft' and p_paper is not null and exists (
      select 1 from papers x where x.id = p_paper
         and coalesce(x.read_state->>'stage', '') in ('reading', 'answers', 'saving', 'checking')) then false
    else true end;
$$;

do $$
declare n int;
begin
  -- AAS: the website-written first five of each maths topic (Data, Measurements, Numbers, Patterns, Space, Working
  -- mathematically) — one-step, far below the tutor's paper he is measured against
  update problems p set status = 'retired',
         status_note = 'retired 23 Dec: one-step question, below the AAS Year 7 scholarship level'
   where p.status in ('cleared', 'provisional') and p.paper_id is null
     and p.chapter in (198, 199, 200, 201, 202, 204) and p.idx between 1 and 5
     and p.chapter in (select s.n from strands s join exams e on e.id = s.exam_id where e.key = 'aas');
  get diagnostics n = row_count;
  raise notice 'AAS questions retired as below level: %', n;

  -- Edutest: the one-step openers of Algebra (really times and measures), Measurement and geometry, and Number
  update problems p set status = 'retired',
         status_note = 'retired 23 Dec: one-step question, below the Edutest Year 7 level (or filed under the wrong topic)'
   where p.status in ('cleared', 'provisional') and p.paper_id is null
     and p.chapter in (205, 211, 215) and p.idx between 1 and 5
     and p.chapter in (select s.n from strands s join exams e on e.id = s.exam_id where e.key = 'edutest');
  get diagnostics n = row_count;
  raise notice 'Edutest questions retired as below level: %', n;

  -- Edutest "Matrices" written as matrix algebra: the wrong kind of question for this exam
  update problems p set status = 'retired',
         status_note = 'retired 23 Dec: matrix algebra — Edutest "matrices" are number grids with a pattern'
   where p.status in ('cleared', 'provisional') and p.paper_id is null
     and p.prompt ~* '\mmatrix [a-z]\M.*\mrow 1\M'
     and p.chapter in (select s.n from strands s join exams e on e.id = s.exam_id where e.key = 'edutest');
  get diagnostics n = row_count;
  raise notice 'Edutest matrix-algebra questions retired: %', n;
end $$;
