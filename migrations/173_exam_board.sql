-- ============================================================================
-- 173_exam_board.sql
-- ONE read for everything about his exams and his progress, shared by his Home, his Progress page, each exam's
-- page, the parent's Exams page and Ananya:
--   exam_board()        each exam (card name, badge, date, days left, last practised) with one tile per official
--                       topic and its label; this week; today; the three topics to work on next
--   the label rule      from his last 10 marked answers in a topic, counted from the start of the current round:
--                         strong                 8 or more right
--                         scope                  5 to 7 right
--                         practice               4 or fewer right, or fewer than 5 answers
--   rounds              "Start a new round": progress counts again from a date, for one exam or all of them.
--                       Nothing is deleted; a round can be undone for 7 days; rounds can be compared.
-- Run once. Safe to re-run.
-- ============================================================================

-- what each card is called, its badge, and how its row in the calendar is found (one place, not the app code)
alter table public.exam_profiles add column if not exists card_name text;
alter table public.exam_profiles add column if not exists badge text;
alter table public.exam_profiles add column if not exists colour text;
alter table public.exam_profiles add column if not exists cal_match text;
alter table public.exam_profiles add column if not exists ord int;
alter table public.strands add column if not exists section text;

update exam_profiles set card_name = 'Camberwell AAS',     badge = 'AAS', colour = '#C96442', cal_match = 'aas|camberwell',              ord = 1 where family = 'aas';
update exam_profiles set card_name = 'Kilvington Edutest', badge = 'ET',  colour = '#4F7A4A', cal_match = 'edutest|kilvington',          ord = 2 where family = 'edutest';
update exam_profiles set card_name = 'Maths Olympiad',     badge = 'OLY', colour = '#6B6A63', cal_match = 'apsmo|olympiad|division j',   ord = 3 where family = 'olympiad';
update exam_profiles set card_name = 'AMC',                badge = 'AMC', colour = '#B07D2B', cal_match = '\mamc\M|australian math',     ord = 4 where family = 'amc';
update exam_profiles set card_name = 'ICAS Maths',         badge = 'IC',  colour = '#A94A38', cal_match = 'icas',                        ord = 5 where family = 'icas';
update exam_profiles set card_name = 'McKinnon ELMS',      badge = 'EL',  colour = '#1F1E1D', cal_match = 'elms|mckinnon',               ord = 6 where family = 'elms';

-- rounds: when his progress starts counting again
create table if not exists public.rounds (
  id          bigserial primary key,
  student_id  uuid not null references auth.users(id) on delete cascade,
  family      text,                               -- null = every exam
  started_at  timestamptz not null default now(),
  undone_at   timestamptz,
  created_by  uuid
);
alter table public.rounds enable row level security;
create index if not exists rounds_student on public.rounds (student_id, started_at desc);

create or replace function public.round_start(v uuid, fam text) returns timestamptz
language sql stable security definer set search_path = public as $$
  select coalesce(max(started_at), '-infinity'::timestamptz) from rounds
   where student_id = v and undone_at is null and (family is null or family = fam);
$$;

-- the round before the current one (for the comparison)
create or replace function public.round_before(v uuid, fam text) returns timestamptz
language sql stable security definer set search_path = public as $$
  select coalesce((select max(started_at) from rounds
                    where student_id = v and undone_at is null and (family is null or family = fam)
                      and started_at < round_start(v, fam)), '-infinity'::timestamptz);
$$;

create or replace function public.topic_label(p_right int, p_tried int) returns text
language sql immutable as $$
  select case when p_right >= 8 then 'strong'
              when p_tried < 5 then 'practice'
              when p_right >= 5 then 'scope'
              else 'practice' end;
$$;

-- his last 10 marked answers in one topic between two moments
create or replace function public.last_ten(v uuid, p_chapter int, p_from timestamptz, p_to timestamptz default 'infinity')
returns table (tried int, rgt int)
language sql stable security definer set search_path = public as $$
  select count(*)::int, (count(*) filter (where z.ok))::int from (
    select a.ok from attempts a
     where a.student_id = v and a.chapter = p_chapter and a.ok is not null
       and a.created_at >= p_from and a.created_at < p_to
     order by a.created_at desc limit 10) z;
$$;

create or replace function public.exam_board() returns json
language plpgsql stable security definer set search_path = public as $$
declare
  v uuid := coalesce(viewing_student(), auth.uid());
  d date := (now() at time zone 'Australia/Melbourne')::date;
  out json;
begin
  if v is null then return json_build_object('exams', '[]'::json); end if;
  with ex as (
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
                'topics', c.topics, 'strong', c.strong, 'total', c.total)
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
grant execute on function public.exam_board() to authenticated;

-- a parent starts a new round: for one exam (p_family) or every exam (null)
create or replace function public.start_round(p_family text default null) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := viewing_student(); r rounds;
begin
  if not is_parent() then raise exception 'only a parent can start a new round' using errcode = '42501'; end if;
  if v is null then raise exception 'no student linked to this login' using errcode = '28000'; end if;
  if p_family is not null and not exists (select 1 from exam_profiles where family = p_family) then
    raise exception 'no exam called %', p_family using errcode = '22023';
  end if;
  insert into rounds (student_id, family, created_by) values (v, p_family, auth.uid()) returning * into r;
  return json_build_object('id', r.id, 'family', r.family, 'started_at', r.started_at);
end $$;
grant execute on function public.start_round(text) to authenticated;

-- undo the newest round, within 7 days
create or replace function public.undo_round(p_id bigint) returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := viewing_student(); r rounds;
begin
  if not is_parent() then raise exception 'only a parent can undo a round' using errcode = '42501'; end if;
  select * into r from rounds where id = p_id and student_id = v and undone_at is null;
  if not found then raise exception 'that round is not there to undo' using errcode = '22023'; end if;
  if r.started_at < now() - interval '7 days' then
    raise exception 'a round can only be undone within 7 days' using errcode = '22023';
  end if;
  update rounds set undone_at = now() where id = p_id;
  return json_build_object('ok', true);
end $$;
grant execute on function public.undo_round(bigint) to authenticated;

-- the parent's view of rounds: the rounds in force, which can still be undone, and last round vs this one per topic
create or replace function public.rounds_view() returns json
language plpgsql stable security definer set search_path = public as $$
declare v uuid := viewing_student();
begin
  if not is_parent() then return null; end if;
  return json_build_object(
    'rounds', (select coalesce(json_agg(json_build_object('id', r.id, 'family', r.family,
                   'name', coalesce((select coalesce(card_name, name) from exam_profiles where family = r.family), 'Every exam'),
                   'started_at', r.started_at, 'can_undo', r.started_at > now() - interval '7 days') order by r.started_at desc), '[]'::json)
                 from rounds r where r.student_id = v and r.undone_at is null),
    'compare', (select coalesce(json_agg(c order by c.family, c.n), '[]'::json) from (
        select p.family, coalesce(p.card_name, p.name) as exam, s.n, regexp_replace(s.title, '^.*·\s*', '') as title,
               b.tried as before_tried, b.rgt as before_right, n.tried as now_tried, n.rgt as now_right
          from exam_profiles p
          join exams x on x.key = p.family
          join strands s on s.exam_id = x.id and s.source = 'book' and s.title !~* 'to be sorted'
                    and coalesce(s.subject, 'maths') <> 'writing'
          cross join lateral last_ten(v, s.n, round_before(v, p.family), round_start(v, p.family)) b
          cross join lateral last_ten(v, s.n, round_start(v, p.family)) n
         where round_start(v, p.family) > '-infinity'::timestamptz and (b.tried > 0 or n.tried > 0)) c)
  );
end $$;
grant execute on function public.rounds_view() to authenticated;
