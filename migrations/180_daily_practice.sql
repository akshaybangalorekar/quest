-- ============================================================================
-- 180_daily_practice.sql
-- A daily warm-up of about three minutes, so tables to 30 and the formulas he needs stay in his head:
--   formulas         the standard formulas his papers use (Year 6–8), each with a question that uses it
--   table_drill      every times-table answer he gives, marked here (a × b), with his time
--   formula_log      every formula he recalls (he marks himself after seeing it) and every use of it (marked here)
--   record_table()   marks a tables answer and keeps it
--   record_formula() keeps a recall or a use
--   warmup_plan()    today's warm-up: 12 tables questions weighted to his weakest tables, and the formulas due
--                    (never seen, missed last time, or due again after 1, 3, 7, 14, 30 days of getting it right)
--   practice_status() one read for him, for a parent and for Ananya: each table 2–30 and each formula with a label
--     Strong                 8+ of his last 10 right, and quick (tables: under 6 s to 12×, under 10 s beyond)
--     Scope for improvement  5 to 7 right, or right but slow
--     Needs more practice    4 or fewer, or fewer than 5 tried
-- Run once. Safe to re-run.
-- ============================================================================

create table if not exists public.formulas (
  id        serial primary key,
  topic     text not null,
  name      text not null unique,
  formula   text not null,
  apply_q   text not null,     -- a question with {placeholders}
  vars      jsonb not null,    -- placeholder -> [from, to, step], or an expression in earlier placeholders
  answer    text not null,     -- the expression for the answer, in the placeholders
  unit      text default '',
  ord       int default 0
);
alter table public.formulas enable row level security;

insert into public.formulas (topic, name, formula, apply_q, vars, answer, unit, ord) values
('Area', 'Area of a rectangle', 'Area = length × width', 'A rectangle is {l} cm long and {w} cm wide. What is its area?', '{"l":[4,20,1],"w":[3,12,1]}', 'l*w', 'cm²', 1),
('Area', 'Area of a triangle', 'Area = ½ × base × height', 'A triangle has a base of {b} cm and a height of {h} cm. What is its area?', '{"b":[4,20,2],"h":[3,15,1]}', 'b*h/2', 'cm²', 2),
('Area', 'Area of a parallelogram', 'Area = base × perpendicular height', 'A parallelogram has a base of {b} m and a perpendicular height of {h} m. What is its area?', '{"b":[5,18,1],"h":[3,12,1]}', 'b*h', 'm²', 3),
('Area', 'Area of a trapezium', 'Area = ½ × (a + b) × height', 'A trapezium has parallel sides {a} cm and {b} cm, and a height of {h} cm. What is its area?', '{"a":[3,11,1],"b":[13,21,2],"h":[2,10,2]}', '(a+b)*h/2', 'cm²', 4),
('Circles', 'Circumference of a circle', 'Circumference = π × diameter = 2 × π × radius', 'Using π = 3.14, what is the circumference of a circle with diameter {d} cm?', '{"d":[10,50,10]}', '3.14*d', 'cm', 5),
('Circles', 'Area of a circle', 'Area = π × radius²', 'Using π = 3.14, what is the area of a circle with radius {r} cm?', '{"r":[10,30,10]}', '3.14*r*r', 'cm²', 6),
('Volume', 'Volume of a cuboid', 'Volume = length × width × height', 'A box is {l} cm long, {w} cm wide and {h} cm tall. What is its volume?', '{"l":[3,12,1],"w":[2,8,1],"h":[2,6,1]}', 'l*w*h', 'cm³', 7),
('Volume', 'Volume of a prism', 'Volume = area of the cross-section × length', 'A prism has a cross-section of area {a} cm² and a length of {l} cm. What is its volume?', '{"a":[6,30,3],"l":[4,12,1]}', 'a*l', 'cm³', 8),
('Surface area', 'Surface area of a cube', 'Surface area = 6 × side²', 'A cube has sides of {s} cm. What is its surface area?', '{"s":[2,10,1]}', '6*s*s', 'cm²', 9),
('Surface area', 'Surface area of a cuboid', 'Surface area = 2 × (lw + lh + wh)', 'A cuboid is {l} cm by {w} cm by {h} cm. What is its surface area?', '{"l":[3,9,1],"w":[2,6,1],"h":[1,5,1]}', '2*(l*w+l*h+w*h)', 'cm²', 10),
('Pythagoras', 'Pythagoras'' theorem', 'c² = a² + b² (c is the longest side, opposite the right angle)', 'A right-angled triangle has shorter sides of {a} cm and {b} cm. How long is the longest side?', '{"k":[1,5,1],"a":"3*k","b":"4*k"}', '5*k', 'cm', 11),
('Rates', 'Speed', 'Speed = distance ÷ time', 'A car travels {d} km in {t} hours. What is its speed?', '{"t":[2,5,1],"d":[120,300,60]}', 'd/t', 'km/h', 12),
('Rates', 'Average speed', 'Average speed = total distance ÷ total time', 'Sam rides {a} km in 2 hours, then {b} km in 1 hour. What is his average speed?', '{"a":[30,90,30],"b":[30,90,30]}', '(a+b)/3', 'km/h', 13),
('Data', 'Mean', 'Mean = total ÷ how many', 'What is the mean of {a}, {b} and {c}?', '{"a":[3,9,3],"b":[6,12,3],"c":[9,15,3]}', '(a+b+c)/3', '', 14),
('Percentages', 'Percentage of an amount', 'p% of an amount = p ÷ 100 × amount', 'What is {p}% of {n}?', '{"p":[10,90,10],"n":[40,400,40]}', 'p*n/100', '', 15),
('Percentages', 'Percentage change', 'Percentage change = change ÷ original × 100', 'A price goes from ${o} to ${n}. What is the percentage increase?', '{"o":[20,80,20],"p":[10,50,10],"n":"o*(100+p)/100"}', 'p', '%', 16),
('Ratio', 'Sharing in a ratio', 'One part = total ÷ (sum of the ratio parts)', 'Share ${t} in the ratio 2 : 3. How much is the larger share?', '{"t":[50,500,50]}', 't*3/5', '$', 17),
('Angles', 'Angles in a triangle', 'The angles in a triangle add to 180°', 'Two angles of a triangle are {a}° and {b}°. What is the third angle?', '{"a":[30,70,10],"b":[40,80,10]}', '180-a-b', '°', 18),
('Angles', 'Angles in a quadrilateral', 'The angles in a quadrilateral add to 360°', 'Three angles of a quadrilateral are {a}°, {b}° and {c}°. What is the fourth?', '{"a":[70,100,10],"b":[80,110,10],"c":[60,90,10]}', '360-a-b-c', '°', 19),
('Angles', 'Interior angles of a polygon', 'Sum of interior angles = (number of sides − 2) × 180°', 'What do the interior angles of a polygon with {n} sides add up to?', '{"n":[5,10,1]}', '(n-2)*180', '°', 20),
('Chance', 'Probability', 'Probability = favourable outcomes ÷ all possible outcomes', 'A bag has {r} red and {b} blue marbles. What is the chance of picking red, as a percentage?', '{"r":[1,9,1],"b":"10-r"}', 'r*10', '%', 21),
('Measurement', 'Perimeter of a rectangle', 'Perimeter = 2 × (length + width)', 'A rectangle is {l} m by {w} m. What is its perimeter?', '{"l":[5,25,1],"w":[3,15,1]}', '2*(l+w)', 'm', 22),
('Measurement', 'Litres and cubic centimetres', '1 cm³ holds 1 mL; 1000 cm³ = 1 L', 'A tank holds {v} cm³. How many litres is that?', '{"v":[2000,9000,1000]}', 'v/1000', 'L', 23)
on conflict (name) do nothing;

create table if not exists public.table_drill (
  id bigserial primary key,
  student_id uuid not null references auth.users(id) on delete cascade,
  a int not null, b int not null, given int, ok boolean not null, seconds numeric,
  at timestamptz not null default now()
);
create index if not exists table_drill_student on public.table_drill (student_id, a, at desc);
alter table public.table_drill enable row level security;

create table if not exists public.formula_log (
  id bigserial primary key,
  student_id uuid not null references auth.users(id) on delete cascade,
  formula_id int not null references public.formulas(id) on delete cascade,
  kind text not null check (kind in ('recall', 'use')),
  ok boolean not null,
  at timestamptz not null default now()
);
create index if not exists formula_log_student on public.formula_log (student_id, formula_id, at desc);
alter table public.formula_log enable row level security;

-- a tables answer, marked here
create or replace function public.record_table(p_a int, p_b int, p_given int, p_seconds numeric) returns boolean
language plpgsql security definer set search_path = public as $$
declare v uuid := auth.uid(); ok boolean;
begin
  if v is null or is_parent() then raise exception 'only he can answer' using errcode = '42501'; end if;
  if p_a not between 1 and 30 or p_b not between 1 and 20 then raise exception 'not a table question' using errcode = '22023'; end if;
  ok := p_given is not null and p_given = p_a * p_b;
  insert into table_drill (student_id, a, b, given, ok, seconds) values (v, p_a, p_b, p_given, ok, p_seconds);
  return ok;
end $$;
grant execute on function public.record_table(int, int, int, numeric) to authenticated;

create or replace function public.record_formula(p_formula int, p_kind text, p_ok boolean) returns void
language plpgsql security definer set search_path = public as $$
declare v uuid := auth.uid();
begin
  if v is null or is_parent() then raise exception 'only he can answer' using errcode = '42501'; end if;
  insert into formula_log (student_id, formula_id, kind, ok) values (v, p_formula, p_kind, p_ok);
end $$;
grant execute on function public.record_formula(int, text, boolean) to authenticated;

-- one read: each table and each formula with its label (for him, a parent and Ananya)
create or replace function public.practice_status() returns json
language sql stable security definer set search_path = public as $$
  with who as (select coalesce(viewing_student(), auth.uid()) as v),
  t as (
    select n as tbl,
           (select count(*) from (select 1 from table_drill d, who where d.student_id = who.v and d.a = n order by d.at desc limit 10) z)::int as tried,
           (select count(*) filter (where ok) from (select d.ok from table_drill d, who where d.student_id = who.v and d.a = n order by d.at desc limit 10) z)::int as rgt,
           (select round(avg(seconds), 1) from (select d.seconds from table_drill d, who where d.student_id = who.v and d.a = n and d.ok order by d.at desc limit 10) z) as secs
      from generate_series(2, 30) n
  ),
  f as (
    select fo.id, fo.topic, fo.name, fo.formula,
           (select count(*) from (select 1 from formula_log l, who where l.student_id = who.v and l.formula_id = fo.id order by l.at desc limit 10) z)::int as tried,
           (select count(*) filter (where ok) from (select l.ok from formula_log l, who where l.student_id = who.v and l.formula_id = fo.id order by l.at desc limit 10) z)::int as rgt,
           (select max(at) from formula_log l, who where l.student_id = who.v and l.formula_id = fo.id) as last_at
      from formulas fo
  )
  select json_build_object(
    'tables', (select json_agg(json_build_object('table', tbl, 'tried', tried, 'right', rgt, 'seconds', secs,
                 'label', case when tried < 5 then 'practice'
                               when rgt >= 8 and coalesce(secs, 99) < case when tbl <= 12 then 6 else 10 end then 'strong'
                               when rgt >= 5 then 'scope' else 'practice' end) order by tbl) from t),
    'formulas', (select json_agg(json_build_object('id', id, 'topic', topic, 'name', name, 'formula', formula,
                   'tried', tried, 'right', rgt, 'last', last_at, 'label', topic_label(rgt, tried)) order by id) from f),
    'today', (select json_build_object('tables', count(*), 'right', count(*) filter (where ok)) from table_drill d, who
               where d.student_id = who.v and (d.at at time zone 'Australia/Melbourne')::date = (now() at time zone 'Australia/Melbourne')::date),
    -- rough work, last 7 days: multi-step questions (difficulty 2+ or a long question), how many had working with them
    -- (he said he wrote the steps, or sent a photo of them), how many were answered in under 20 seconds, and the
    -- calculation slips found in his photos
    'habits', (select json_build_object(
                 'multi_step', count(*),
                 'with_working', count(*) filter (where a.working or exists (select 1 from working_reviews w
                                   where w.student_id = a.student_id and w.chapter = a.chapter and w.idx = a.idx
                                     and w.created_at between a.created_at - interval '1 hour' and a.created_at + interval '1 hour')),
                 'too_fast', count(*) filter (where coalesce(a.seconds, 999) < 20),
                 'too_fast_wrong', count(*) filter (where coalesce(a.seconds, 999) < 20 and a.ok = false),
                 'calc_slips', (select count(*) from working_reviews w, who w2 where w.student_id = w2.v
                                  and w.created_at > now() - interval '7 days'
                                  and coalesce(w.feedback->>'slip_kind', '') ~* 'calculat|arithmetic|added|adding|subtract|multipl|divid|times|careless|copied|misread|sign'))
               from attempts a join problems p on p.chapter = a.chapter and p.idx = a.idx, who
              where a.student_id = who.v and a.created_at > now() - interval '7 days' and a.ok is not null
                and (coalesce(p.difficulty, 1) >= 2 or coalesce(array_length(regexp_split_to_array(btrim(p.prompt), '\s+'), 1), 0) > 22)));
$$;
grant execute on function public.practice_status() to authenticated;

-- today's warm-up: 12 tables questions weighted to his weakest tables; the formulas due today (at most 2)
create or replace function public.warmup_plan() returns json
language plpgsql security definer set search_path = public as $$
declare v uuid := auth.uid(); s json; picks jsonb := '[]'::jsonb; w record; i int := 0; strong_to int;
begin
  s := practice_status();
  -- once tables to 12 are strong, the bigger tables come in more often
  select count(*) into strong_to from json_array_elements(s->'tables') x where (x->>'table')::int <= 12 and x->>'label' = 'strong';
  for w in
    select (x->>'table')::int as tbl
      from json_array_elements(s->'tables') x,
           generate_series(1, case x->>'label' when 'practice' then 4 when 'scope' then 3 else 1 end
                                 * case when (x->>'table')::int > 12 and strong_to < 11 then 1 else 2 end) rep
     order by random() limit 12
  loop
    picks := picks || jsonb_build_object('a', w.tbl, 'b', 2 + floor(random() * (case when strong_to >= 11 then 14 else 11 end))::int);
  end loop;
  return json_build_object(
    'tables', picks,
    'formulas', (select coalesce(json_agg(row_to_json(d)), '[]'::json) from (
        select fo.id, fo.name, fo.formula, fo.apply_q, fo.vars, fo.answer, fo.unit
          from formulas fo
          left join lateral (select l.ok, l.at from formula_log l where l.student_id = v and l.formula_id = fo.id and l.kind = 'recall'
                              order by l.at desc limit 1) last on true
          left join lateral (select count(*) as streak from (select l.ok from formula_log l where l.student_id = v and l.formula_id = fo.id
                              and l.kind = 'recall' order by l.at desc limit 5) z where z.ok) st on true
         where last.at is null or not last.ok
            or last.at < now() - (case least(st.streak, 5) when 1 then 1 when 2 then 3 when 3 then 7 when 4 then 14 else 30 end) * interval '1 day'
         order by (last.at is null), last.ok nulls first, fo.ord
         limit 2) d));
end $$;
grant execute on function public.warmup_plan() to authenticated;
