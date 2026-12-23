-- ============================================================================
-- 214 · "N new" for every part, counted over the topics a paper is made from (23 Dec).
--   · bank_parts() matched a part to its questions by the strand's section name, so a part whose name is not a section
--     — "AMC paper", "Olympiad contest", and ELMS (one Edutest mathematics test, with no strands of its own) — always
--     said 0 new, while the practice paper for it was built full from 30 new questions.
--   · 210 rebuilt exam_parts() to find every part's topics and, in doing so, dropped its "left" figure, so the
--     timed-test list stopped saying how many new questions each part has.
-- Now one function, part_chapters(), says which topics belong to each part (the 210 rule). exam_parts() and
-- bank_parts() both read it, so the paper, the "N new" on the timed-test list, the exam cards and the hourly top-up
-- count the same questions: ready, keyed, not hand-marked, its picture showing, not yet tried by him (for writing: no
-- piece written to that prompt). Safe to re-run.
-- ============================================================================
create or replace function public.part_chapters(p_family text)
returns table (part text, ord bigint, chapters int[])
language sql stable security definer set search_path = public as $$
  with secs as (
    select p.family, e, o, count(*) over (partition by p.family) as nparts
      from exam_profiles p, jsonb_array_elements(p.sections) with ordinality as x(e, o)
     where p.family = p_family and coalesce((e->>'practised')::boolean, true)
  )
  select e->>'part', o, coalesce(
           -- the topics filed under this part
           nullif(array(select s.n from strands s join exams x on x.id = s.exam_id
                         where x.key = secs.family and s.source = 'book' and coalesce(s.section, 'Mathematics') = e->>'part'
                         order by s.n), '{}'),
           -- a one-part exam: all its official maths topics
           case when secs.nparts = 1 then
             nullif(array(select s.n from strands s join exams x on x.id = s.exam_id
                           where x.key = secs.family and s.source = 'book' and coalesce(s.subject, 'maths') = 'maths'
                             and s.title not ilike '%to be sorted%' order by s.n), '{}') end,
           -- ELMS is one Edutest mathematics test
           case when secs.family = 'elms' then
             nullif(array(select s.n from strands s join exams x on x.id = s.exam_id
                           where x.key = 'edutest' and s.source = 'book' and coalesce(s.section, 'Mathematics') = 'Mathematics'
                             and coalesce(s.subject, 'maths') = 'maths' order by s.n), '{}') end,
           '{}'::int[])
    from secs;
$$;
grant execute on function public.part_chapters(text) to authenticated;

create or replace function public.bank_parts(v uuid)
returns table (family text, part text, ord bigint, subject text, left_ int, has_topics boolean, days_left int)
language sql stable security definer set search_path = public as $$
  with lc as materialized (          -- new questions per topic, counted once
    select p.chapter,
           (count(*) filter (where case when coalesce(s.subject, 'maths') = 'writing'
                 then not exists (select 1 from writing_pieces w where w.student_id = v and w.prompt = p.prompt)
                 else not exists (select 1 from attempts a where a.student_id = v and a.chapter = p.chapter and a.idx = p.idx) end))::int as left_
      from problems p
      join strands s on s.n = p.chapter
      left join problem_answers pa on pa.chapter = p.chapter and pa.idx = p.idx
     where p.status in ('cleared', 'provisional')
       and (coalesce(s.subject, 'maths') = 'writing'
            or (coalesce(nullif(btrim(pa.answer_key), ''), nullif(btrim(pa.answer), '')) is not null
                and coalesce(pa.mark_mode, 'auto') <> 'manual'
                and paper_ready(p.diagram_svg, p.diagram_url, p.diagram_box)))
     group by 1
  ), parts as (
    select p.family, pc.part, pc.ord, pc.chapters as chs, p.cal_match
      from exam_profiles p cross join lateral part_chapters(p.family) pc
  )
  select pt.family, pt.part, pt.ord,
         coalesce((select mode() within group (order by coalesce(s.subject, 'maths')) from strands s where s.n = any(pt.chs)), 'maths'),
         coalesce((select sum(lc.left_) from lc where lc.chapter = any(pt.chs)), 0)::int,
         cardinality(pt.chs) > 0,
         (select min(c.sits_on) - (now() at time zone 'Australia/Melbourne')::date from exam_calendar c
           where c.student_id = v and pt.cal_match is not null and c.exam ~* pt.cal_match
             and c.sits_on >= (now() at time zone 'Australia/Melbourne')::date)
    from parts pt;
$$;

create or replace function public.exam_parts(p_family text) returns json
language sql stable security definer set search_path = public as $function$
  with bp as materialized (select * from bank_parts(coalesce(viewing_student(), auth.uid())) where family = p_family)
  select coalesce(json_agg(json_build_object(
           'part', e->>'part', 'minutes', (e->>'minutes')::int, 'questions', (e->>'questions')::int,
           'answers', e->>'answers',
           'estimate', coalesce(e->>'from', 'official') <> 'official' or e->>'count_from' is not null,
           'writing', e->>'part' = 'Written expression',
           'left', coalesce((select bp.left_ from bp where bp.part = e->>'part'), 0),
           'chapters', coalesce((select to_json(pc.chapters) from part_chapters(p_family) pc where pc.part = e->>'part'), '[]'::json))
         order by o), '[]'::json)
  from exam_profiles p, jsonb_array_elements(p.sections) with ordinality as x(e, o)
  where p.family = p_family and coalesce((e->>'practised')::boolean, true);
$function$;
grant execute on function public.exam_parts(text) to authenticated;

-- the exam card's "N new questions to try" is the sum of its parts, counted the same way (was: by section name)
create or replace function public.exam_board() returns json
language plpgsql stable security definer set search_path = public as $$
declare
  v uuid := coalesce(viewing_student(), auth.uid());
  d date := (now() at time zone 'Australia/Melbourne')::date;
  out json;
begin
  if v is null then return json_build_object('exams', '[]'::json); end if;
  with bl as materialized (select * from bank_left(v)),          -- once, not once per card and per part
       bp as materialized (select * from bank_parts(v)),
       ex as (
    select p.family, coalesce(p.card_name, p.name) as name, coalesce(p.badge, upper(left(p.family, 3))) as badge,
           coalesce(p.colour, '#6B6A63') as colour, coalesce(p.ord, 99) as ord, x.id as exam_id,
           cal.exam as calendar_exam, cal.sits_on as exam_on, cal.date_status,
           round_start(v, p.family) as rs
      from exam_profiles p
      left join exams x on x.key = p.family
      left join lateral (
        select c.exam, c.sits_on, c.date_status from exam_calendar c
         where c.student_id = v and p.cal_match is not null and c.exam ~* p.cal_match
         order by (c.sits_on >= d) desc nulls last, c.sits_on limit 1) cal on true
  ),
  tp as (
    select e.family, s.n, regexp_replace(s.title, '^.*·\s*', '') as title, coalesce(s.subject, 'maths') as subject,
           s.section, lt.tried, lt.rgt, topic_label(lt.rgt, lt.tried) as label
      from ex e
      join strands s on s.exam_id = e.exam_id and s.source = 'book' and s.title !~* 'to be sorted'
                    and coalesce(s.subject, 'maths') <> 'writing'   -- writing has no right or wrong: it is shown as pieces
      cross join lateral last_ten(v, s.n, e.rs) lt
  ),
  cards as (
    select e.*,
           case when e.exam_on is null then null else e.exam_on - d end as days_left,
           (select d - max((a.created_at at time zone 'Australia/Melbourne')::date)
              from attempts a join strands s on s.n = a.chapter
             where a.student_id = v and s.exam_id = e.exam_id) as days_since,
           (select coalesce(json_agg(json_build_object('n', t.n, 'title', t.title, 'subject', t.subject, 'section', t.section,
                     'tried', t.tried, 'right', t.rgt, 'label', t.label) order by t.subject <> 'maths', t.n), '[]'::json)
              from tp t where t.family = e.family) as topics,
           (select count(*) from tp t where t.family = e.family and t.label = 'strong') as strong,
           (select count(*) from tp t where t.family = e.family) as total
      from ex e
  )
  select json_build_object(
    'today', (select json_build_object('answered', count(*), 'right', count(*) filter (where ok))
                from attempts where student_id = v and ok is not null
                 and (created_at at time zone 'Australia/Melbourne')::date = d),
    'week', (select json_build_object('answered', count(*),
                     'right_pct', case when count(*) = 0 then null else round(100.0 * count(*) filter (where ok) / count(*)) end)
               from attempts where student_id = v and ok is not null and created_at > now() - interval '7 days'),
    'streak', coalesce((select streak_days from profiles where student_id = v), 0),
    'exams', (select coalesce(json_agg(json_build_object(
                'family', c.family, 'name', c.name, 'badge', c.badge, 'colour', c.colour,
                'calendar_exam', coalesce(c.calendar_exam, c.name), 'exam_on', c.exam_on, 'date_status', c.date_status,
                'days_left', c.days_left, 'days_since', c.days_since,
                'round_from', case when c.rs = '-infinity'::timestamptz then null else c.rs end,
                'topics', c.topics, 'strong', c.strong, 'total', c.total,
                'ready', coalesce((select sum(l.ready) from bl l where l.family = c.family), 0),
                'left', coalesce((select sum(p.left_) from bp p where p.family = c.family and p.subject <> 'writing'), 0),   -- 214: the parts' own count
                'parts', (select coalesce(json_agg(json_build_object('part', p.part, 'left', p.left_, 'low', p.left_ < case when p.subject = 'writing' then 3 else 15 end) order by p.ord), '[]'::json)
                            from bp p where p.family = c.family))
              order by (c.days_left is null or c.days_left < 0), c.days_left, c.ord), '[]'::json) from cards c),
    'work_on', (select coalesce(json_agg(json_build_object('n', w.n, 'title', w.title, 'family', w.family,
                    'tried', w.tried, 'right', w.rgt) order by w.ratio, w.tried desc), '[]'::json)
                  from (select * from (
                          select distinct on (tp.n) tp.n, tp.title, tp.family, tp.tried, tp.rgt,
                                 tp.rgt::numeric / greatest(tp.tried, 1) as ratio
                            from tp where tp.tried >= 3 and tp.label <> 'strong' order by tp.n) w1
                        order by w1.ratio, w1.tried desc limit 3) w)
  ) into out;
  return out;
end $$;


do $$
declare r record; kid uuid := (select student_id from profiles where student_id = '95ce8d94-799f-4528-b8fe-b840731e6a9e');
begin
  for r in select b.family, b.part, b.left_, b.has_topics from bank_parts(kid) b order by 1, 2 loop
    raise notice '% · %: % new%', r.family, r.part, r.left_, case when r.has_topics then '' else ' (no topics)' end;
  end loop;
end $$;
