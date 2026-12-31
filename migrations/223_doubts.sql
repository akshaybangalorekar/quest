-- ============================================================================
-- 223 · His doubts are kept (31 Dec). He often comes to Quest only to ask a doubt; Ananya now helps with it and says
-- nothing about the warm-up or the plan. Each doubt is noted — what it was about and, when she can tell, the official
-- topic — so a parent sees them in This week's summary and Ananya can offer that topic when he next chooses practice.
-- Safe to re-run.
-- ============================================================================
create table if not exists public.chat_doubts (
  id         bigserial primary key,
  student_id uuid not null references auth.users(id) on delete cascade,
  about      text not null,
  chapter    int,
  at         timestamptz not null default now()
);
create index if not exists chat_doubts_student_at on public.chat_doubts (student_id, at desc);
alter table public.chat_doubts enable row level security;
drop policy if exists "read own or child" on public.chat_doubts;
create policy "read own or child" on public.chat_doubts for select to authenticated
  using (student_id = auth.uid() or is_guardian(student_id));

-- his doubts between two dates (default: the last 7 days), with the topic's name where it is known
create or replace function public.doubts_between(p_days int default 7) returns json
language sql stable security definer set search_path = public as $$
  with who as (select coalesce(viewing_student(), auth.uid()) as v)
  select json_build_object(
    'n', (select count(*) from chat_doubts d, who where d.student_id = who.v and d.at > now() - make_interval(days => p_days)),
    'items', (select coalesce(json_agg(json_build_object('about', d.about, 'topic', s.title,
                 'at', to_char(d.at at time zone 'Australia/Melbourne', 'Dy DD Mon')) order by d.at desc), '[]'::json)
                from chat_doubts d join who on d.student_id = who.v left join strands s on s.n = d.chapter
               where d.at > now() - make_interval(days => p_days)),
    'topics', (select coalesce(json_agg(json_build_object('topic', t, 'n', n) order by n desc), '[]'::json) from (
                 select coalesce(s.title, 'not linked to a topic') as t, count(*) as n
                   from chat_doubts d join who on d.student_id = who.v left join strands s on s.n = d.chapter
                  where d.at > now() - make_interval(days => p_days) group by 1) x));
$$;
grant execute on function public.doubts_between(int) to authenticated;

-- the days he did the warm-up, in the last p_days — so This week's summary can say how often it was skipped, and
-- Ananya never has to nag him about it in a doubt visit
create or replace function public.warmup_days_between(p_days int default 7) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from warmup_days
   where student_id = coalesce(viewing_student(), auth.uid())
     and day > (now() at time zone 'Australia/Melbourne')::date - p_days;
$$;
grant execute on function public.warmup_days_between(int) to authenticated;
