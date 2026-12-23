-- ============================================================================
-- 216 · The weekly summary as an assessment (23 Dec). "This week's summary" was a paragraph written by the model.
-- Now it is worked out from his own records, like a paper's report card: what the week held, what improved, what
-- needs work, the mistakes that came back, his papers, and what next week should focus on. Every figure is counted
-- here, once; the app only lays it out. Safe to re-run.
-- ============================================================================
create or replace function public.weekly_review() returns json
language sql stable security definer set search_path = public as $$
  with who as (select coalesce(viewing_student(), auth.uid()) as v),
  bounds as (select now() - interval '7 days' as wk, now() - interval '14 days' as pw),
  a as (   -- his marked answers, with the topic each belongs to
    select at.chapter, at.ok, at.created_at, s.title, x.key as exam
      from attempts at, who
      join strands s on true
      join exams x on x.id = s.exam_id
     where at.student_id = who.v and s.n = at.chapter and at.ok is not null
       and s.title not ilike '%to be sorted%'
  ),
  t as (   -- per topic: this week, and everything before it
    select chapter, exam, split_part(title, ' · ', array_length(string_to_array(title, ' · '), 1)) as topic,
           count(*) filter (where created_at > (select wk from bounds)) as now_n,
           count(*) filter (where created_at > (select wk from bounds) and ok) as now_r,
           count(*) filter (where created_at <= (select wk from bounds)) as before_n,
           count(*) filter (where created_at <= (select wk from bounds) and ok) as before_r
      from a group by 1, 2, 3
  ),
  mk as (
    select w.slip_family as mistake, count(*)::int as times
      from working_reviews w, who
     where w.student_id = who.v and w.slip_family is not null and w.slip_family <> 'other'
       and w.created_at > (select wk from bounds)
     group by 1 having count(*) >= 2
  ),
  pc as (
    select distinct on (coalesce(c.paper_id::text, c.title)) c.title, c.right_, c.total, c.paper_total, c.at
      from paper_checks c, who
     where c.student_id = who.v and c.at > (select wk from bounds)
     order by coalesce(c.paper_id::text, c.title), c.at desc
  )
  select json_build_object(
    'from', to_char((select wk from bounds) at time zone 'Australia/Melbourne', 'DD Mon'),
    'to', to_char(now() at time zone 'Australia/Melbourne', 'DD Mon'),
    'answered', (select count(*) from a where created_at > (select wk from bounds)),
    'right', (select count(*) from a where created_at > (select wk from bounds) and ok),
    'prev_answered', (select count(*) from a where created_at > (select pw from bounds) and created_at <= (select wk from bounds)),
    'prev_right', (select count(*) from a where created_at > (select pw from bounds) and created_at <= (select wk from bounds) and ok),
    'days', (select count(distinct (d at time zone 'Australia/Melbourne')::date) from (
               select created_at as d from a where created_at > (select wk from bounds)
               union all select td.at from table_drill td, who where td.student_id = who.v and td.at > (select wk from bounds)) z),
    'tables', (select json_build_object('n', count(*), 'right', count(*) filter (where ok)) from table_drill td, who
                where td.student_id = who.v and td.at > (select wk from bounds)),
    'formulas', (select json_build_object('n', count(*), 'right', count(*) filter (where ok), 'different', count(distinct formula_id))
                  from formula_log f, who where f.student_id = who.v and f.at > (select wk from bounds)),
    'writing', (select count(*) from writing_pieces wp, who where wp.student_id = who.v and wp.created_at > (select wk from bounds)),
    'improved', (select coalesce(json_agg(json_build_object('topic', topic, 'exam', exam, 'now', now_r || ' of ' || now_n,
                        'before', before_r || ' of ' || before_n) order by (now_r::numeric / now_n - before_r::numeric / before_n) desc), '[]'::json)
                   from t where now_n >= 4 and before_n >= 4 and now_r::numeric / now_n - before_r::numeric / before_n >= 0.2),
    'strong', (select coalesce(json_agg(json_build_object('topic', topic, 'exam', exam, 'now', now_r || ' of ' || now_n) order by now_n desc), '[]'::json)
                 from t where now_n >= 4 and now_r::numeric / now_n >= 0.8),
    'to_improve', (select coalesce(json_agg(json_build_object('topic', topic, 'exam', exam, 'now', now_r || ' of ' || now_n,
                          'before', case when before_n > 0 then before_r || ' of ' || before_n end) order by now_r::numeric / now_n, now_n desc), '[]'::json)
                     from (select * from t where now_n >= 3 and now_r::numeric / now_n < 0.6 order by now_r::numeric / now_n limit 5) q),
    'mistakes', (select coalesce(json_agg(json_build_object('mistake', mistake, 'times', times) order by times desc), '[]'::json) from mk),
    'papers', (select coalesce(json_agg(json_build_object('title', title, 'right', right_, 'answered', total, 'set', paper_total,
                       'at', to_char(at at time zone 'Australia/Melbourne', 'DD Mon')) order by at), '[]'::json) from pc)
  );
$$;
grant execute on function public.weekly_review() to authenticated;
