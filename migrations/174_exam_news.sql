-- ============================================================================
-- 174_exam_news.sql
-- "What changed since you last looked", per exam, for a parent.
--   exam_seen          when each parent last opened each exam's card
--   exam_news()        per exam, the changes since then: format updates from the official site, a site change
--                      waiting for a decision, each upload (with what came of it), and questions Ananya wrote.
--                      A parent who has never opened a card sees the last 7 days.
--   mark_exam_seen()   called when a parent opens an exam's card
-- problems gains created_at (empty for questions that already exist, so they never show as new).
-- Run once. Safe to re-run.
-- ============================================================================

alter table public.problems add column if not exists created_at timestamptz;
alter table public.problems alter column created_at set default now();

create table if not exists public.exam_seen (
  user_id  uuid not null references auth.users(id) on delete cascade,
  family   text not null,
  seen_at  timestamptz not null default now(),
  primary key (user_id, family)
);
alter table public.exam_seen enable row level security;

create or replace function public.mark_exam_seen(p_family text) returns json
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return json_build_object('ok', false); end if;
  insert into exam_seen (user_id, family, seen_at) values (auth.uid(), p_family, now())
  on conflict (user_id, family) do update set seen_at = now();
  return json_build_object('ok', true);
end $$;
grant execute on function public.mark_exam_seen(text) to authenticated;

create or replace function public.exam_news() returns json
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if not is_parent() then return '{}'::json; end if;
  return coalesce((
    select json_object_agg(n.family, json_build_object('since', n.since, 'items', n.items))
    from (
      select ep.family, s.since,
        (select coalesce(json_agg(i order by i.at desc), '[]'::json) from (
           -- the exam's format, from its official site
           select ep.changed_at as at, 'format' as kind,
                  'Exam format updated from the official site' as text
            where ep.changed_at > s.since and ep.last_note = 'updated from the official site'
           union all
           select ep.pending_at, 'format_waiting',
                  'The official site says something new — waiting for your decision'
            where ep.pending is not null and ep.pending_at > s.since
           union all
           -- each upload: what it was and what came of it
           select pa.created_at, 'upload',
                  regexp_replace(pa.title, '\.[A-Za-z0-9]+$', '') || ' uploaded — ' ||
                  case when q.total = 0 then 'still being read' else q.ready || ' ready' end ||
                  case when q.review > 0 then ', ' || q.review || ' for your review' else '' end ||
                  case when q.checking > 0 then ', ' || q.checking || ' still being checked' else '' end
             from papers pa
             cross join lateral (
               select count(*) filter (where pr.status in ('cleared', 'provisional')) as ready,
                      count(*) filter (where pr.status = 'failed') as review,
                      count(*) filter (where pr.status = 'draft') as checking, count(*) as total,
                      mode() within group (order by x.key) as fam
                 from problems pr join strands st on st.n = pr.chapter left join exams x on x.id = st.exam_id
                where pr.paper_id = pa.id) q
            where pa.created_at > s.since and coalesce(pa.role, 'paper') <> 'answers'
              and coalesce(q.fam, case when pa.exam ~* coalesce(ep.cal_match, '^$') or lower(pa.exam) like ep.family || '%'
                                       then ep.family end) = ep.family
           union all
           -- questions Ananya wrote and that passed the check, as one line
           select max(pr.created_at), 'written',
                  'Ananya wrote ' || count(*) || ' new question' || case when count(*) = 1 then '' else 's' end
             from problems pr join strands st on st.n = pr.chapter join exams x on x.id = st.exam_id
            where x.key = ep.family and pr.paper_id is null and pr.created_at > s.since
              and pr.status in ('cleared', 'provisional')
           having count(*) > 0
        ) i) as items
      from exam_profiles ep
      cross join lateral (
        select coalesce((select seen_at from exam_seen where user_id = me and family = ep.family),
                        now() - interval '7 days') as since) s
    ) n
    where json_array_length(n.items) > 0
  ), '{}'::json);
end $$;
grant execute on function public.exam_news() to authenticated;
