-- 193 · what Ananya and Atharv agreed, and whether he did it
--   coach_agreements     every time he agrees to something and it starts (a topic, a quiz, a timed part, writing…)
--   note_agreement(...)  the app records it as it starts
--   last_agreement()     the last thing agreed before today's session, and how many questions of it he answered —
--                        so if he walked away, Ananya says so next time (rule 30), firmly
-- Safe to re-run.

create table if not exists public.coach_agreements (
  id bigserial primary key,
  student_id uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default now(),
  action text not null,                 -- quest | quiz | part | writing | warmup | paper | mock | drill | placement
  chapter int,
  exam text,
  title text,
  target int                            -- how many questions it meant (null: not a question set)
);
alter table public.coach_agreements enable row level security;
drop policy if exists "his agreements" on public.coach_agreements;
create policy "his agreements" on public.coach_agreements for select to authenticated
  using (student_id = coalesce(viewing_student(), auth.uid()));
create index if not exists coach_agreements_student on public.coach_agreements (student_id, at desc);

create or replace function public.note_agreement(p_action text, p_chapter int default null, p_exam text default null,
                                                 p_title text default null, p_target int default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare v uuid := auth.uid(); v_id bigint;
begin
  if v is null or is_parent() then return null; end if;          -- only his own agreements (a parent's preview is not one)
  insert into coach_agreements (student_id, action, chapter, exam, title, target)
  values (v, coalesce(nullif(p_action, ''), 'quest'), p_chapter, nullif(p_exam, ''), left(nullif(p_title, ''), 120), p_target)
  returning id into v_id;
  return v_id;
end $$;
grant execute on function public.note_agreement(text, int, text, text, int) to authenticated;

-- the last agreement made before the last 2 hours (an earlier sitting), and what came of it
create or replace function public.last_agreement() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('action', a.action, 'title', coalesce(a.title, (select title from chapters where n = a.chapter)),
           'exam', a.exam, 'chapter', a.chapter, 'target', a.target,
           'when', to_char(a.at at time zone 'Australia/Melbourne', 'Dy DD Mon, HH12:MI am'),
           'answered', (select count(*) from attempts t where t.student_id = a.student_id and t.created_at > a.at
                          and (a.chapter is null or t.chapter = a.chapter)
                          and t.created_at < coalesce((select min(b.at) from coach_agreements b
                                                        where b.student_id = a.student_id and b.at > a.at), now())),
           'done', case when a.action in ('quest', 'quiz', 'drill') then
                     (select count(*) from attempts t where t.student_id = a.student_id and t.created_at > a.at
                        and (a.chapter is null or t.chapter = a.chapter)) >= greatest(1, coalesce(a.target, 5) / 2)
                   else null end)
    from coach_agreements a
   where a.student_id = coalesce(viewing_student(), auth.uid()) and a.at < now() - interval '2 hours'
   order by a.at desc limit 1
$$;
grant execute on function public.last_agreement() to authenticated;
