-- ============================================================================
-- 175_all_sections.sql
-- Every section of AAS and Edutest, not only maths:
--   * official topics for general ability / verbal reasoning, reading and writing (subject reasoning/reading/writing)
--   * strands.section: which part of the paper a topic belongs to, so a whole paper can be built part by part
--   * exam_profiles: those parts are now practised; parts the board does not size get a planning size, marked estimate
--   * exam_parts(family): the parts of the paper in order, each with its minutes, questions and topics
--   * start_exam: only questions that passed the check and can be marked, with their options and drawing
--     (it used to pick from every question, checked or not, and dropped the options)
--   * writing_pieces: his written pieces, with Ananya's feedback, for him and for a parent
-- Run once. Safe to re-run.
-- ============================================================================

alter table public.strands add column if not exists section text;

-- the official topics of each non-maths part (names from the parts the exam boards publish)
do $$
declare r record; v_exam bigint; v_n int;
begin
  for r in select * from (values
    ('aas', 'General ability', 'reasoning', 'Word relationships'),
    ('aas', 'General ability', 'reasoning', 'Vocabulary in context'),
    ('aas', 'General ability', 'reasoning', 'Codes and sequences'),
    ('aas', 'General ability', 'reasoning', 'Logic and patterns'),
    ('aas', 'Reading comprehension', 'reading', 'Reading — stories'),
    ('aas', 'Reading comprehension', 'reading', 'Reading — information texts'),
    ('aas', 'Written expression', 'writing', 'Writing — a story'),
    ('aas', 'Written expression', 'writing', 'Writing — an argument'),
    ('edutest', 'Verbal reasoning', 'reasoning', 'Analogies'),
    ('edutest', 'Verbal reasoning', 'reasoning', 'Odd one out'),
    ('edutest', 'Verbal reasoning', 'reasoning', 'Word meanings'),
    ('edutest', 'Verbal reasoning', 'reasoning', 'Codes and sequences'),
    ('edutest', 'Reading comprehension', 'reading', 'Reading — stories'),
    ('edutest', 'Reading comprehension', 'reading', 'Reading — information texts'),
    ('edutest', 'Written expression', 'writing', 'Writing — a story'),
    ('edutest', 'Written expression', 'writing', 'Writing — an argument')
  ) t(fam, sec, subj, topic) loop
    select id into v_exam from exams where key = r.fam;
    continue when v_exam is null;
    if not exists (select 1 from strands where exam_id = v_exam and source = 'book'
                    and regexp_replace(title, '^.*·\s*', '') = r.topic) then
      select coalesce(max(n), 0) + 1 into v_n from strands;
      insert into strands (n, exam_id, title, source, subject, section)
      values (v_n, v_exam, (select name from exams where id = v_exam) || ' · ' || r.topic, 'book', r.subj, r.sec);
    end if;
  end loop;
end $$;

-- the topics that were already there: which part they belong to
update strands s set subject = 'reasoning', section = 'General ability'
  from exams x where x.id = s.exam_id and x.key = 'aas' and s.source = 'book' and s.title ~* 'verbal' and s.section is null;
update strands s set section = 'Mathematics'
  from exams x where x.id = s.exam_id and x.key = 'aas' and s.source = 'book' and s.subject = 'maths' and s.section is null;
update strands s set section = case when s.title ~* 'series|grid|matri|pattern|puzzle|reasoning' then 'Numerical reasoning' else 'Mathematics' end
  from exams x where x.id = s.exam_id and x.key = 'edutest' and s.source = 'book' and s.subject = 'maths' and s.section is null;

-- every part is practised now; where the board publishes no size, a planning size is given and marked as ours
update exam_profiles p set sections = (
  select jsonb_agg(
    case
      when e->>'part' in ('General ability', 'Verbal reasoning', 'Reading comprehension', 'Written expression')
      then e || jsonb_build_object('practised', true)
           || case when e->>'minutes' is null then jsonb_build_object('minutes',
                case e->>'part' when 'Written expression' then 25 else 30 end, 'from', 'estimate') else '{}'::jsonb end
           || case when e->>'questions' is null then jsonb_build_object('questions',
                case e->>'part' when 'Written expression' then 1 when 'Reading comprehension' then 25 else 30 end,
                'count_from', 'estimate') else '{}'::jsonb end
      else e end order by o)
  from jsonb_array_elements(p.sections) with ordinality as x(e, o))
 where p.family in ('aas', 'edutest');

-- the parts of a paper, in order, each with its size and its topics (for "the whole paper, part by part")
create or replace function public.exam_parts(p_family text) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object(
           'part', e->>'part', 'minutes', (e->>'minutes')::int, 'questions', (e->>'questions')::int,
           'answers', e->>'answers',
           'estimate', coalesce(e->>'from', 'official') <> 'official' or e->>'count_from' is not null,
           'writing', e->>'part' = 'Written expression',
           'chapters', coalesce((select json_agg(s.n order by s.n) from strands s join exams x on x.id = s.exam_id
                                   where x.key = p.family and s.source = 'book'
                                     and coalesce(s.section, 'Mathematics') = e->>'part'), '[]'::json))
         order by o), '[]'::json)
  from exam_profiles p, jsonb_array_elements(p.sections) with ordinality as x(e, o)
  where p.family = p_family and coalesce((e->>'practised')::boolean, true);
$$;
grant execute on function public.exam_parts(text) to authenticated;

-- a test: only questions that passed the check and have an answer to mark against, with options and drawing
create or replace function public.start_exam(
  p_kind text default 'mock', p_chapters int[] default null, p_count int default 10,
  p_minutes int default 40, p_pass int default 70
) returns json
language plpgsql security definer set search_path = public as $$
declare v_student uuid := auth.uid(); v_id uuid; v_items json;
begin
  if v_student is null then raise exception 'not signed in' using errcode = '28000'; end if;
  insert into exam_mocks (student_id, kind, scope, total, pass_bar, started_at)
  values (v_student, coalesce(p_kind, 'mock'),
          case when p_chapters is null then 'all' else array_to_string(p_chapters, ',') end,
          coalesce(p_count, 10), coalesce(p_pass, 70), now())
  returning id into v_id;

  select coalesce(json_agg(row_to_json(t) order by t.ord), '[]'::json) into v_items
  from (
    select p.chapter, p.idx, p.prompt, p.options, p.diagram_svg, p.difficulty, row_number() over () as ord
      from problems p
      join problem_answers a on a.chapter = p.chapter and a.idx = p.idx and coalesce(btrim(a.answer), '') <> ''
      join strands s on s.n = p.chapter and s.subject <> 'writing'
     where p.status in ('cleared', 'provisional')
       and (p_chapters is null or p.chapter = any(p_chapters))
     order by random()
     limit greatest(1, coalesce(p_count, 10))
  ) t;

  update exam_mocks set total = json_array_length(v_items) where id = v_id;
  return json_build_object('exam_id', v_id, 'minutes', coalesce(p_minutes, 40),
                           'pass_bar', coalesce(p_pass, 70), 'items', v_items);
end $$;
grant execute on function public.start_exam(text, int[], int, int, int) to authenticated;

-- his writing, and what Ananya said about it
create table if not exists public.writing_pieces (
  id          bigserial primary key,
  student_id  uuid not null references auth.users(id) on delete cascade,
  family      text,
  chapter     int,
  idx         int,
  prompt      text not null,
  body        text not null,
  words       int not null default 0,
  seconds     int,
  minutes     int,
  feedback    jsonb,
  created_at  timestamptz not null default now()
);
alter table public.writing_pieces enable row level security;

create or replace function public.save_writing(p_family text, p_chapter int, p_idx int, p_prompt text, p_body text,
                                               p_seconds int, p_minutes int) returns bigint
language plpgsql security definer set search_path = public as $$
declare v uuid := auth.uid(); v_id bigint;
begin
  if v is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if is_parent() then raise exception 'only he can hand in a piece' using errcode = '42501'; end if;
  insert into writing_pieces (student_id, family, chapter, idx, prompt, body, words, seconds, minutes)
  values (v, p_family, p_chapter, p_idx, p_prompt, p_body,
          coalesce(array_length(regexp_split_to_array(btrim(p_body), '\s+'), 1), 0), p_seconds, p_minutes)
  returning id into v_id;
  return v_id;
end $$;
grant execute on function public.save_writing(text, int, int, text, text, int, int) to authenticated;

create or replace function public.set_writing_feedback(p_id bigint, p_feedback jsonb) returns void
language sql security definer set search_path = public as $$
  update writing_pieces set feedback = p_feedback where id = p_id and student_id = auth.uid();
$$;
grant execute on function public.set_writing_feedback(bigint, jsonb) to authenticated;

create or replace function public.writing_list(p_limit int default 20) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(w order by w.created_at desc), '[]'::json) from (
    select id, family, prompt, body, words, seconds, minutes, feedback, created_at
      from writing_pieces where student_id = coalesce(viewing_student(), auth.uid())
     order by created_at desc limit greatest(1, least(p_limit, 100))) w;
$$;
grant execute on function public.writing_list(int) to authenticated;

-- a writing prompt he has not written to yet, from the writing topics given (any writing topic when none given)
create or replace function public.writing_prompt(p_chapters int[] default null) returns json
language sql stable security definer set search_path = public as $$
  select row_to_json(t) from (
    select p.chapter, p.idx, p.prompt, a.answer_key as notes, regexp_replace(s.title, '^.*·\s*', '') as topic
      from problems p
      join strands s on s.n = p.chapter and s.subject = 'writing'
      left join problem_answers a on a.chapter = p.chapter and a.idx = p.idx
     where p.status in ('cleared', 'provisional')
       and (p_chapters is null or p.chapter = any(p_chapters))
       and not exists (select 1 from writing_pieces w where w.student_id = auth.uid() and w.prompt = p.prompt)
     order by random() limit 1) t;
$$;
grant execute on function public.writing_prompt(int[]) to authenticated;
