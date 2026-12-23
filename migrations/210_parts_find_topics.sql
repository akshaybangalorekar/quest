-- ============================================================================
-- 210 · Every exam part finds its topics (23 Dec, from 209's dry run on the live bank: "AMC paper: NO TOPICS LINKED",
-- "ELMS Mathematics: NO TOPICS LINKED" — no practice paper could be made for either, though the bank has questions).
--   · a part's topics are the exam's official topics filed under that part (as before);
--   · an exam with ONE part (AMC, ICAS, Olympiad) takes all its official maths topics when none is filed under the part;
--   · ELMS is one Edutest mathematics test: it takes Edutest's Mathematics topics.
-- Safe to re-run.
-- ============================================================================
create or replace function public.exam_parts(p_family text) returns json
language sql stable security definer set search_path = public as $function$
  with secs as (
    select p.family, e, o, count(*) over (partition by p.family) as nparts
      from exam_profiles p, jsonb_array_elements(p.sections) with ordinality as x(e, o)
     where p.family = p_family and coalesce((e->>'practised')::boolean, true)
  )
  select coalesce(json_agg(json_build_object(
           'part', e->>'part', 'minutes', (e->>'minutes')::int, 'questions', (e->>'questions')::int,
           'answers', e->>'answers',
           'estimate', coalesce(e->>'from', 'official') <> 'official' or e->>'count_from' is not null,
           'writing', e->>'part' = 'Written expression',
           'chapters', coalesce(
              -- the topics filed under this part
              (select json_agg(s.n order by s.n) from strands s join exams x on x.id = s.exam_id
                where x.key = secs.family and s.source = 'book' and coalesce(s.section, 'Mathematics') = e->>'part'),
              -- a one-part exam: all its official maths topics
              case when secs.nparts = 1 then
                (select json_agg(s.n order by s.n) from strands s join exams x on x.id = s.exam_id
                  where x.key = secs.family and s.source = 'book' and coalesce(s.subject, 'maths') = 'maths'
                    and s.title not ilike '%to be sorted%') end,
              -- ELMS is one Edutest mathematics test
              case when secs.family = 'elms' then
                (select json_agg(s.n order by s.n) from strands s join exams x on x.id = s.exam_id
                  where x.key = 'edutest' and s.source = 'book' and coalesce(s.section, 'Mathematics') = 'Mathematics'
                    and coalesce(s.subject, 'maths') = 'maths') end,
              '[]'::json))
         order by o), '[]'::json)
  from secs;
$function$;
grant execute on function public.exam_parts(text) to authenticated;

-- number matrices that SAY their rule ("each column increases by…", "each row adds 3") give the task away, and two of
-- the three written today were the same question: retired, so new ones (grid drawn, rule hidden) take their place
do $$
declare n int;
begin
  update problems p set status = 'retired', status_note = 'retired 23 Dec: the question states the rule — finding it is the task'
   where p.status in ('cleared', 'provisional') and p.paper_id is null
     and p.prompt ~* 'matrix' and p.prompt ~* '(increases|adds|goes up|decreases) (by )?(the same amount|[0-9]+)'
     and p.chapter in (select s.n from strands s join exams e on e.id = s.exam_id where e.key = 'edutest');
  get diagnostics n = row_count;
  raise notice 'number matrices that gave their rule away, retired: %', n;
end $$;
