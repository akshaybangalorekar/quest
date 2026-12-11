-- 163: every screen and every function reads the exam format from exam_profiles — nothing else holds a copy.
--   exam_specs()           (the timetable and the track cards) now built from exam_profiles
--   readiness_by_school()  (the parent's facts for Ananya) now built from exam_profiles
--   exam_profiles          gains where each exam sits on the plan (track) and which bank answers for each section
-- Also corrects three seed facts with what the old hand-typed table knew: McKinnon sits one 30-minute Edutest
-- mathematics test; ICAS ends with a few typed answers; the Olympiad is four contests a year.
-- Run after 162. Safe to re-run.

alter table public.exam_profiles add column if not exists track text;   -- the exam's name on the plan
alter table public.exam_profiles add column if not exists sits  text;   -- who sits it / which paper (matches the calendar)

update exam_profiles set track = 'Olympiad', sits = 'The book · APSMO Division J' where family = 'olympiad';
update exam_profiles set track = 'AMC',      sits = 'Australian Maths Competition' where family = 'amc';
update exam_profiles set track = 'ICAS',     sits = 'ICAS Mathematics'             where family = 'icas';
update exam_profiles set track = 'Edutest',  sits = 'Kilvington Grammar'           where family = 'edutest';
update exam_profiles set track = 'Edutest',  sits = 'McKinnon Secondary (ELMS)'    where family = 'elms';
update exam_profiles set track = 'AAS',      sits = 'Camberwell Grammar'           where family = 'aas';

-- which bank of questions answers for each practised section (kept when a site change is accepted)
update exam_profiles set sections = (
  select jsonb_agg(case
    when family = 'edutest' and s->>'part' = 'Numerical reasoning' then s || '{"bank":"edutest"}'
    when family = 'edutest' and s->>'part' = 'Mathematics'         then s || '{"bank":"elms"}'
    when family = 'elms'                                           then s || '{"bank":"elms"}'
    when family = 'aas'      and s->>'part' = 'Mathematics'        then s || '{"bank":"aas"}'
    when family = 'olympiad'                                       then s || '{"bank":"book"}'
    when family = 'icas'                                           then s || '{"bank":"icas"}'
    when family = 'amc'                                            then s || '{"bank":"amc"}'
    else s end order by ord)
  from jsonb_array_elements(sections) with ordinality as x(s, ord));

-- seed corrections (only while nobody has accepted a site change for these)
update exam_profiles set
  sections = '[{"part":"Mathematics","minutes":30,"questions":30,"answers":"multiple choice","calculator":false,"practised":true,"from":"guide","bank":"elms"}]',
  style = 'One Edutest mathematics test, timed on its own — held early in September. Since 2018 the Year 7 program accelerates Mathematics only. The school does not publish the format: 30 minutes is the standard Edutest test length, and the question count is an estimate.'
 where family = 'elms' and last_note is distinct from 'updated from the official site';

update exam_profiles set sections = jsonb_set(sections, '{0,answers}', '"multiple choice, with a few typed answers at the end"')
 where family = 'icas' and last_note is distinct from 'updated from the official site';

update exam_profiles set style =
  'Five problem-solving questions, one mark each, done alone in 30 minutes. Four contests across the year (May to September), each its own paper. Questions get harder from A to E and reward a clever strategy over long working.'
 where family = 'olympiad' and last_note is distinct from 'updated from the official site';

-- the timetable's view of each paper, built from the one table
create or replace function public.exam_specs() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object(
    'family', p.track, 'key', p.family, 'sits', p.sits, 'name', p.name, 'paper', p.paper,
    'minutes', (select sum((s->>'minutes')::int) from jsonb_array_elements(p.sections) s),
    'questions', (select sum((s->>'questions')::int) from jsonb_array_elements(p.sections) s
                   where coalesce((s->>'practised')::boolean, true)),
    'note', p.style,
    'sections', p.sections,
    'timing', case when jsonb_array_length(p.sections) > 1
                   then jsonb_array_length(p.sections) || ' separately timed tests'
                   else 'one paper, timed as a whole' end,
    'breaks', null) order by array_position(array['aas','edutest','elms','olympiad','amc','icas'], p.family)), '[]'::json)
  from exam_profiles p;
$$;
grant execute on function public.exam_specs() to authenticated;

-- the parent's readiness facts, per school and section, built from the one table
create or replace function public.readiness_by_school() returns json
language plpgsql security definer set search_path = public as $$
declare
  v uuid := auth.uid();
  v_out json;
begin
  if v is null then raise exception 'not signed in' using errcode = '28000'; end if;

  with detail as (
    select p.sits as school, p.track as exam, s->>'part' as part,
           coalesce((s->>'minutes')::int, 0) as minutes, x.ord as seq,
           case when coalesce((s->>'practised')::boolean, true) then s->>'bank' end as kind
    from exam_profiles p, jsonb_array_elements(p.sections) with ordinality as x(s, ord)
  ),
  counted as (
    select d.*, (d.kind is not null) as covered,
           coalesce((select count(*) from problems q where d.kind is not null and q.source = d.kind), 0) as loaded,
           coalesce((select count(*) from attempts a join problems q on q.chapter = a.chapter and q.idx = a.idx
                     where d.kind is not null and a.student_id = v and q.source = d.kind), 0) as tried,
           coalesce((select count(*) from attempts a join problems q on q.chapter = a.chapter and q.idx = a.idx
                     where d.kind is not null and a.student_id = v and q.source = d.kind and a.ok), 0) as correct
    from detail d
  ),
  judged as (
    select *,
      case when not covered then 'not measured here'
           when loaded = 0 then 'no questions yet'
           when tried < 15 then 'too early to say'
           when tried < 30 then 'some evidence'
           when round(100.0 * correct / tried) >= 80 then 'solid'
           when round(100.0 * correct / tried) >= 60 then 'coming along'
           else 'needs work' end as verdict
    from counted
  )
  select coalesce(json_agg(row_to_json(g) order by g.exam, g.school), '[]'::json) into v_out
  from (
    select school, exam,
           sum(minutes) as sits_minutes,
           sum(minutes) filter (where covered) as measured_minutes,
           case
             when bool_or(verdict = 'needs work') then 'needs work'
             when bool_and(verdict = 'not measured here') then 'nothing measured yet'
             when bool_or(verdict = 'not measured here') and bool_or(verdict in ('solid','coming along')) then 'partly measured'
             when bool_and(verdict in ('solid','coming along')) then 'solid'
             when bool_or(verdict in ('solid','coming along','some evidence')) then 'partly measured'
             else 'too early to say'
           end as headline,
           json_agg(json_build_object(
             'part', part, 'minutes', minutes, 'covered', covered, 'loaded', loaded,
             'tried', tried, 'correct', correct,
             'accuracy', case when tried = 0 then null else round(100.0 * correct / tried) end,
             'verdict', verdict) order by seq) as sections
    from judged group by school, exam
  ) g;

  return json_build_object('schools', v_out);
end $$;
grant execute on function public.readiness_by_school() to authenticated;

-- the screens read track and sits too
create or replace function public.exam_profiles_view() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object(
    'family', family, 'track', track, 'sits', sits, 'name', name, 'provider', provider, 'paper', paper,
    'sections', sections, 'style', style, 'topics', topics, 'sources', sources, 'evidence', evidence,
    'checked_at', checked_at, 'changed_at', changed_at, 'last_note', last_note,
    'pending', case when is_parent() then pending end, 'pending_at', pending_at)
    order by array_position(array['aas','edutest','elms','olympiad','amc','icas'], family)), '[]'::json)
  from exam_profiles;
$$;
grant execute on function public.exam_profiles_view() to authenticated;

-- accepting a site change keeps which bank answers for a section, and whether Quest practises it
create or replace function public.exam_profile_decide(p_family text, p_use boolean) returns json
language plpgsql security definer set search_path = public as $$
declare p exam_profiles; c jsonb; v_new jsonb;
begin
  if not is_parent() then raise exception 'only a parent can do this' using errcode = '42501'; end if;
  select * into p from exam_profiles where family = p_family for update;
  if not found or p.pending is null then return json_build_object('ok', true, 'nothing', true); end if;
  if p_use then
    for c in select * from jsonb_array_elements(coalesce(p.pending->'changes', '[]'::jsonb)) loop
      if c->>'field' = 'sections' and jsonb_typeof(c->'value') = 'array' then
        select jsonb_agg(n || jsonb_strip_nulls(jsonb_build_object(
                 'bank', o->'bank', 'practised', coalesce(o->'practised', n->'practised'))) order by ord)
          into v_new
          from jsonb_array_elements(c->'value') with ordinality as x(n, ord)
          left join lateral (select o from jsonb_array_elements(p.sections) o
                              where lower(o->>'part') = lower(n->>'part') limit 1) old on true;
        update exam_profiles set sections = coalesce(v_new, sections) where family = p_family;
      elsif c->>'field' = 'style' then
        update exam_profiles set style = c->>'value' where family = p_family;
      elsif c->>'field' = 'paper' then
        update exam_profiles set paper = c->>'value' where family = p_family;
      elsif c->>'field' = 'topics' and jsonb_typeof(c->'value') = 'array' then
        update exam_profiles set topics = array(select jsonb_array_elements_text(c->'value')) where family = p_family;
      end if;
      update exam_profiles set evidence = coalesce(evidence, '[]'::jsonb) ||
        jsonb_build_array(jsonb_build_object('says', c->>'quote', 'url', c->>'url'))
       where family = p_family;
    end loop;
    update exam_profiles set changed_at = now(), last_note = 'updated from the official site' where family = p_family;
  else
    update exam_profiles set last_note = 'a site change was looked at and kept as it was' where family = p_family;
  end if;
  update exam_profiles set pending = null, pending_at = null where family = p_family;
  return json_build_object('ok', true, 'used', p_use);
end $$;
grant execute on function public.exam_profile_decide(text, boolean) to authenticated;
