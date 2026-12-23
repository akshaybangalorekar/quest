-- ============================================================================
-- 212 · Near-copies, a fair rule (23 Dec). 211 compared whole prompts, so the questions on one reading passage all looked
-- like copies of the first (they share the passage) — 35 good reading questions were retired, which left the AAS and
-- Edutest reading papers with 4 and 5 questions. Short templates were caught too ("opposite of VICTORY" / "opposite of
-- PERMIT", two different number grids, the same cyclist with new numbers). This puts back every question 211 retired and
-- applies the rule make-questions now uses:
--   · a passage question is compared only with questions on the SAME passage, and only by its own question;
--   · the numbers must be the same, in the same order;
--   · when both answers are known they must be the same answer;
--   · 80% the same words — or, with two or more of the same numbers, half the words — is the same question.
-- The question from his papers, or the older one, is kept. Safe to re-run.
-- ============================================================================
do $$
declare back_ int; n int;
begin
  update problems set status = 'provisional', status_note = null
   where status = 'retired' and status_note = 'retired 23 Dec: a near-copy of a question already in the bank';
  get diagnostics back_ = row_count;
  raise notice 'put back from 211: %', back_;

  drop table if exists qtok2;
  create temp table qtok2 on commit drop as
  with base as (
    select p.chapter, p.idx, e.key as exam, p.paper_id, coalesce(p.created_at, now()) as made,
           regexp_match(p.prompt, '^(.*)\n\nQuestion:\s*(.*)$') as pm, p.prompt,
           (select coalesce(a.answer_key, a.answer) from problem_answers a where a.chapter = p.chapter and a.idx = p.idx limit 1) as ans
      from problems p join strands s on s.n = p.chapter join exams e on e.id = s.exam_id
     where p.status in ('cleared', 'provisional')
  ), q as (
    select chapter, idx, exam, paper_id, made,
           coalesce(left(pm[1], 200), '') as passage, coalesce(pm[2], prompt) as qtext,
           regexp_replace(split_part(regexp_replace(lower(coalesce(ans, '')), '^\s*\(?[a-e]\)?[).:]\s+', ''), ' — ', 1), '[^a-z0-9.]', '', 'g') as akey
      from base
  )
  select chapter, idx, exam, paper_id, made, passage, akey,
         array(select distinct m[1] from regexp_matches(lower(qtext), '([a-z]+)', 'g') as m
                where m[1] <> all (array['the','and','what','how','many','which','with','from','that','this','are','has','have','its','is','of','in','to','a','an'])) as words,
         coalesce((select string_agg(m[1], ',' order by o) from regexp_matches(qtext, '([0-9]+(?:\.[0-9]+)?)', 'g') with ordinality as t(m, o)), '') as nums
    from q;

  with pairs as (
    select b.chapter, b.idx, a.akey as ka, b.akey as kb,
           cardinality(array(select unnest(a.words) intersect select unnest(b.words)))::numeric as both_,
           cardinality(a.words) as na, cardinality(b.words) as nb,
           case when b.nums = '' then 0 else cardinality(string_to_array(b.nums, ',')) end as nc
      from qtok2 a join qtok2 b on a.exam = b.exam and (a.chapter, a.idx) <> (b.chapter, b.idx)
                               and a.passage = b.passage and a.nums = b.nums
     where b.paper_id is null                                              -- only a written question is ever retired
       and (a.paper_id is not null
            or b.paper_id is null and a.paper_id is null and (a.made, a.chapter, a.idx) < (b.made, b.chapter, b.idx))
       and cardinality(a.words) > 0 and cardinality(b.words) > 0
  ), close as (
    select distinct chapter, idx from pairs
     where case when ka <> '' and kb <> ''
                then ka = kb and (both_ / (na + nb - both_) >= 0.8 or (nc >= 2 and both_ / (na + nb - both_) >= 0.5))
                else both_ / (na + nb - both_) >= 0.9 end
  )
  update problems p set status = 'retired', status_note = 'retired 23 Dec: the same question as one already in the bank'
    from close c where p.chapter = c.chapter and p.idx = c.idx and p.status in ('cleared', 'provisional');
  get diagnostics n = row_count;
  raise notice 'retired as the same question: %', n;
end $$;
