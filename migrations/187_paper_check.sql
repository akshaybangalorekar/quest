-- 187: he (or a parent) can send a PDF or photos of a whole paper he has just done; Ananya marks it and goes through
-- the wrong ones with him, one at a time.
--   paper_choices(exam)  the papers in Quest he could have done (so his answers are marked against the answer key)
--   same_answer(a, b)    the one marking rule (normalize_answer), callable from the checking function
--   paper_checks         one row per paper sent: who sent it, which paper (if known), score, the pages
--                        (each question's detail is a working_reviews row with stage 'paper', so repeated slips are
--                        counted and shown to the parent exactly like photos of his working)
--   paper_check_view()   the latest checks for him, with the questions still to go through — read by Ananya
-- Safe to re-run.

create or replace function public.same_answer(a text, b text) returns boolean
language sql immutable as $$ select normalize_answer(a) = normalize_answer(b) and coalesce(btrim(a), '') <> '' $$;

create or replace function public.paper_choices(p_exam text default null) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('id', x.id, 'title', x.title, 'exam', x.exam, 'questions', x.n) order by x.created_at desc), '[]'::json)
    from (select p.id, regexp_replace(p.title, '\.[a-z0-9]+$', '', 'i') as title, p.exam, p.created_at,
                 (select count(*) from problems q join problem_answers a on a.chapter = q.chapter and a.idx = q.idx
                   where q.paper_id = p.id and coalesce(nullif(btrim(a.answer_key), ''), nullif(btrim(a.answer), '')) is not null) as n
            from papers p
           where coalesce(p.role, 'paper') <> 'answers'
             and (p_exam is null or p.exam ilike '%' || p_exam || '%'
                  or exists (select 1 from problems q join strands s on s.n = q.chapter join exams e on e.id = s.exam_id
                              where q.paper_id = p.id and e.key = p_exam))) x
   where x.n > 0 and coalesce(viewing_student(), auth.uid()) is not null
$$;
grant execute on function public.paper_choices(text) to authenticated;

create table if not exists public.paper_checks (
  id bigserial primary key,
  student_id uuid not null references auth.users(id) on delete cascade,
  sent_by uuid references auth.users(id) on delete set null,
  by_parent boolean not null default false,
  paper_id bigint,
  title text,
  pages text[] not null default '{}',
  total int not null default 0,
  right_ int not null default 0,
  marked_by text not null default 'coach' check (marked_by in ('key', 'coach')),
  items jsonb not null default '[]',       -- [{n, question, his, right, review_id}] — no correct answers for wrong ones
  at timestamptz not null default now()
);
alter table public.paper_checks enable row level security;
drop policy if exists "his checks" on public.paper_checks;
create policy "his checks" on public.paper_checks for select to authenticated
  using (student_id = coalesce(viewing_student(), auth.uid()));
create index if not exists paper_checks_student on public.paper_checks (student_id, at desc);

-- the latest checks (last 2 days) and what is still to go through, for Ananya's facts and the parent's chat
create or replace function public.paper_check_view() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('id', c.id, 'title', coalesce(c.title, 'a paper'), 'total', c.total, 'right', c.right_,
           'marked_by', c.marked_by, 'by_parent', c.by_parent, 'at', to_char(c.at at time zone 'Australia/Melbourne', 'DD Mon HH24:MI'),
           'wrong', (select coalesce(json_agg(json_build_object('n', i->>'n', 'question', left(i->>'question', 160), 'his', i->>'his',
                        'where', w.feedback->>'look_at', 'probe', w.feedback->>'probe', 'slip', w.feedback->>'slip_kind',
                        'fix', w.feedback->>'fix', 'check', w.feedback->>'check_question', 'photo', w.id)), '[]'::json)
                       from jsonb_array_elements(c.items) i left join working_reviews w on w.id = (i->>'review_id')::bigint
                      where (i->>'right')::boolean is false),
           'unsure', (select count(*) from jsonb_array_elements(c.items) i where i->>'right' is null))
         order by c.at desc), '[]'::json)
    from paper_checks c
   where c.student_id = coalesce(viewing_student(), auth.uid()) and c.at > now() - interval '2 days'
$$;
grant execute on function public.paper_check_view() to authenticated;
