-- 188: Atharv can add a question paper (or its answer key) himself, from the paperclip in his chat, and it lands
-- exactly where a parent's upload goes; the parent's file list says "uploaded by Atharv". And when he sends his
-- answers to a paper, he can say which paper in his own words — "the one I gave you yesterday morning",
-- "yesterday's AAS paper", "the last paper my dad uploaded" — and resolve_paper() works out which one he means.
-- Safe to re-run.

create or replace function public.papers_list() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(x order by x.id desc), '[]'::json) from (
    select p.id, p.title, p.exam, p.role, p.answers_for, p.created_at as uploaded_at,
           (select k.title from papers k where k.answers_for = p.id limit 1) as key_title,
           coalesce(p.read_state->>'stage',
             case when exists (select 1 from problems q where q.paper_id = p.id) then 'done' else 'waiting' end) as stage,
           p.read_state->>'detail' as detail,
           (select count(*) from paper_pages g where g.paper_id = p.id) as pages,
           (select count(*) from problems q where q.paper_id = p.id) as questions,
           (select count(*) from problems q where q.paper_id = p.id and q.status in ('cleared','provisional')) as ready,
           (select count(*) from problems q where q.paper_id = p.id and needs_parent(q.status, q.paper_id)) as to_review,
           (p.uploaded_by is not null and p.uploaded_by = p.student_id) as by_child
    from papers p) x
  where is_parent();
$$;
grant execute on function public.papers_list() to authenticated;

-- the papers he could have done, with what he might say about them: which exam, who uploaded it, when
create or replace function public.paper_choices(p_exam text default null) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('id', x.id, 'title', x.title, 'exam', x.exam, 'questions', x.n,
           'by_child', x.by_child, 'when', to_char(x.created_at at time zone 'Australia/Melbourne', 'Dy DD Mon, HH12:MI am'))
           order by x.created_at desc), '[]'::json)
    from (select p.id, regexp_replace(p.title, '\.[a-z0-9]+$', '', 'i') as title, p.exam, p.created_at,
                 (p.uploaded_by is not null and p.uploaded_by = p.student_id) as by_child,
                 (select count(*) from problems q join problem_answers a on a.chapter = q.chapter and a.idx = q.idx
                   where q.paper_id = p.id and coalesce(nullif(btrim(a.answer_key), ''), nullif(btrim(a.answer), '')) is not null) as n
            from papers p
           where coalesce(p.role, 'questions') <> 'answers'
             and p.student_id = coalesce(viewing_student(), auth.uid())
             and (p_exam is null or p.exam ilike '%' || p_exam || '%'
                  or exists (select 1 from problems q join strands s on s.n = q.chapter join exams e on e.id = s.exam_id
                              where q.paper_id = p.id and e.key = p_exam))) x
   where x.n > 0
$$;
grant execute on function public.paper_choices(text) to authenticated;

-- "which paper?" in his own words. Each paper scores on what he said: the day (today, yesterday, a weekday, last
-- week), the time of day (morning, afternoon, evening), the exam (AAS, Edutest, Olympiad…), who uploaded it (I / my
-- dad, mum, parent) and words of its title; "the last one" favours the newest. Returns the best, whether it is a
-- clear winner, and the next two — the app asks him to tap one when it is not clear. Never guesses silently.
create or replace function public.resolve_paper(p_text text) returns json
language plpgsql stable security definer set search_path = public as $$
declare
  v uuid := coalesce(viewing_student(), auth.uid());
  t text := lower(coalesce(p_text, ''));
  d date := (now() at time zone 'Australia/Melbourne')::date;
  day_from date; day_to date; part text; exam_key text; who text; newest boolean; oldest boolean;
  wd int; out json;
begin
  if v is null then return json_build_object('best', null, 'confident', false, 'ranked', '[]'::json); end if;
  -- the day
  if t ~ 'day before yesterday' then day_from := d - 2; day_to := d - 2;
  elsif t ~ '\myesterday\M' then day_from := d - 1; day_to := d - 1;
  elsif t ~ '\m(today|this morning|this afternoon|this evening|tonight|just now)\M' then day_from := d; day_to := d;
  elsif t ~ '\mlast week\M' then day_from := d - 13; day_to := d - 6;
  elsif t ~ '\mthis week\M' then day_from := d - (extract(isodow from d)::int - 1); day_to := d;
  elsif t ~ '\m(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\M' then
    wd := array_position(array['monday','tuesday','wednesday','thursday','friday','saturday','sunday'],
                         substring(t from '\m(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\M'));
    day_to := d - ((extract(isodow from d)::int - wd + 7) % 7); day_from := day_to;
  elsif t ~ '(\d+|two|three|four|five) days ago' then
    day_to := d - coalesce(nullif(substring(t from '(\d+) days ago'), '')::int,
                           array_position(array['one','two','three','four','five'], substring(t from '\m(two|three|four|five) days ago'))); day_from := day_to;
  end if;
  part := case when t ~ '\mmorning\M' then 'morning' when t ~ '\mafternoon\M' then 'afternoon'
               when t ~ '\m(evening|tonight|night)\M' then 'evening' end;
  exam_key := case when t ~ '\m(aas|camberwell)\M' then 'aas' when t ~ '\m(edu ?test|kilvington)\M' then 'edutest'
                   when t ~ '\m(elms|mckinnon)\M' then 'elms' when t ~ '\molympiad\M' then 'olympiad'
                   when t ~ '\mamc\M' then 'amc' when t ~ '\micas\M' then 'icas' end;
  who := case when t ~ '\m(dad|daddy|father|papa|baba|mum|mummy|mom|mommy|mother|mama|aai|parents?)\M' then 'parent'
              when t ~ '\m(i gave|i sent|i uploaded|i added|i put|my own|i did upload|that i)\M' then 'child' end;
  newest := t ~ '\m(last|latest|newest|most recent|recent)\M';
  oldest := t ~ '\m(first|oldest|earliest)\M';

  with c as (
    select p.id, regexp_replace(p.title, '\.[a-z0-9]+$', '', 'i') as title, p.exam, p.created_at,
           (p.created_at at time zone 'Australia/Melbourne') as local_at,
           (p.uploaded_by is not null and p.uploaded_by = p.student_id) as by_child,
           (select string_agg(distinct e.key, ',') from problems q join strands s on s.n = q.chapter join exams e on e.id = s.exam_id where q.paper_id = p.id) as keys
      from papers p
     where p.student_id = v and coalesce(p.role, 'questions') <> 'answers'
       and exists (select 1 from problems q where q.paper_id = p.id)
  ), parts as (
    select c.*,
      case when day_from is null then 0 when c.local_at::date between day_from and day_to then 3 else -3 end as s_day,
      case when part is null then 0
           when part = 'morning' and extract(hour from c.local_at) between 4 and 11 then 1.5
           when part = 'afternoon' and extract(hour from c.local_at) between 12 and 16 then 1.5
           when part = 'evening' and extract(hour from c.local_at) >= 17 then 1.5 else -1 end as s_part,
      -- the exam: what the paper says it is first; the topics its questions were filed into only if it says nothing
      case when exam_key is null then 0
           when c.exam ilike '%' || exam_key || '%' or (exam_key = 'elms' and c.exam ilike '%mckinnon%')
                or (exam_key = 'edutest' and c.exam ~* 'elms|kilvington') or (exam_key = 'aas' and c.exam ~* 'camberwell') then 2.5
           when c.exam ~* 'aas|camberwell|edutest|kilvington|elms|mckinnon|olympiad|amc|icas' then -4
           when coalesce(c.keys, '') ~ exam_key then 1.5 else -4 end as s_exam,
      case when who is null then 0 when (who = 'child') = c.by_child then 2 else -3 end as s_who,
      coalesce((select count(*) * 1.5 from regexp_split_to_table(lower(c.title), '[^a-z0-9]+') w
                 where length(w) > 3 and w not in ('paper', 'test', 'practice', 'sample') and t ~ ('\m' || w || '\M')), 0) as s_title
    from c
  ), ranked as (
    select parts.*, (s_day >= 0 and s_part >= 0 and s_exam >= 0 and s_who >= 0) as fits from parts
  ), s as (
    select r.*,
      s_day + s_part + s_exam + s_who + s_title
      -- "the last one" / "the first one": the newest (oldest) of the papers that fit everything else he said
      + case when newest and fits and row_number() over (partition by fits order by created_at desc) = 1 then 1.5 else 0 end
      + case when oldest and fits and row_number() over (partition by fits order by created_at) = 1 then 1.5 else 0 end
      - 0.001 * extract(epoch from (now() - created_at)) / 86400 as score,     -- on a tie, the newer paper
      concat_ws(', ', r.exam, case when r.by_child then 'uploaded by him' else 'uploaded by a parent' end,
                to_char(r.local_at, 'Dy DD Mon, HH12:MI am')) as about
    from ranked r)
  select json_build_object(
      'best', (select id from s order by score desc limit 1),
      'confident', coalesce((select (a.score >= 1.4 and a.score - coalesce(b.score, -99) >= 1.4)
                               from (select score from s order by score desc limit 1) a
                               left join (select score from s order by score desc offset 1 limit 1) b on true), false),
      'ranked', coalesce((select json_agg(json_build_object('id', id, 'title', title, 'about', about, 'score', round(score::numeric, 2)) order by score desc)
                            from (select * from s order by score desc limit 3) z), '[]'::json))
    into out;
  return out;
end $$;
grant execute on function public.resolve_paper(text) to authenticated;

-- his own question papers (newest first), for "which paper are these the answers to?" when he adds an answer key
create or replace function public.my_question_papers() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('id', p.id, 'title', regexp_replace(p.title, '\.[a-z0-9]+$', '', 'i'), 'exam', p.exam,
           'by_child', (p.uploaded_by is not null and p.uploaded_by = p.student_id),
           'when', to_char(p.created_at at time zone 'Australia/Melbourne', 'Dy DD Mon, HH12:MI am')) order by p.created_at desc), '[]'::json)
    from (select * from papers where student_id = coalesce(viewing_student(), auth.uid()) and coalesce(role, 'questions') <> 'answers'
           order by created_at desc limit 12) p
$$;
grant execute on function public.my_question_papers() to authenticated;
