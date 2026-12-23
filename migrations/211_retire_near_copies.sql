-- ============================================================================
-- 211 · One question, one copy (23 Dec). Questions written for the bank came back as near-copies of ones already there
-- — "a 13 m ladder… 5 m from the wall" twice, copied from his tutor's paper with options added. In a practice paper a
-- near-copy is a question he has already seen. Within each exam, a written question (not from a paper) that is the
-- same as an earlier one — the same words, or the same numbers in nearly the same words — is retired. The question from
-- his papers, or the older one, is kept. (make-questions now refuses such copies before they are stored.) Safe to re-run.
-- ============================================================================
do $$
declare n int;
begin
  create temp table qtok on commit drop as
  select p.chapter, p.idx, e.key as exam, p.paper_id, coalesce(p.created_at, now()) as made,
         array(select distinct m[1] from regexp_matches(lower(p.prompt), '([a-z]{3,})', 'g') as m
                where m[1] <> all (array['the','and','what','how','many','which','with','from','that','this','are','has','have','its'])) as words,
         (select string_agg(m[1], ',' order by m[1]) from regexp_matches(lower(p.prompt), '([0-9]+(?:\.[0-9]+)?)', 'g') as m) as nums
    from problems p join strands s on s.n = p.chapter join exams e on e.id = s.exam_id
   where p.status in ('cleared', 'provisional');

  with pairs as (
    select b.chapter, b.idx,
           cardinality(array(select unnest(a.words) intersect select unnest(b.words)))::numeric as both_,
           cardinality(a.words) as na, cardinality(b.words) as nb, (a.nums is not null and a.nums = b.nums and a.nums like '%,%') as same_nums
      from qtok a join qtok b on a.exam = b.exam and (a.chapter, a.idx) <> (b.chapter, b.idx)
     where b.paper_id is null                                              -- only a written question is ever retired
       and (a.paper_id is not null and b.paper_id is null                  -- the paper's own question is kept
            or (a.paper_id is null) = (b.paper_id is null) and (a.made, a.chapter, a.idx) < (b.made, b.chapter, b.idx))
       and cardinality(a.words) > 0 and cardinality(b.words) > 0
  ), close as (
    select distinct chapter, idx from pairs
     where both_ / (na + nb - both_) >= 0.75 or (same_nums and both_ / (na + nb - both_) >= 0.4)
  )
  update problems p set status = 'retired', status_note = 'retired 23 Dec: a near-copy of a question already in the bank'
    from close c where p.chapter = c.chapter and p.idx = c.idx and p.status in ('cleared', 'provisional');
  get diagnostics n = row_count;
  raise notice 'near-copies retired: %', n;
end $$;
