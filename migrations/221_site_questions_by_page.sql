-- ============================================================================
-- 221 · Questions per website, by page (24 Dec). 220 grouped them by host, so two sites on one host (the AMC page and
-- the AMC past-papers page) both showed the same 17 questions. Now each group is the page the question came from; the
-- app gives it to the site whose address it starts with (the longest match), and lists any other site separately.
-- Safe to re-run.
-- ============================================================================
create or replace function public.site_questions() returns json
language sql stable security definer set search_path = public as $$
  with q as (
    select rtrim(lower(regexp_replace(regexp_replace(coalesce(p.source_url, ''), '^https?://(www\.)?', ''), '[?#].*$', '')), '/') as page,
           coalesce(e.key, '') as exam, p.status
      from problems p
      left join strands s on s.n = p.chapter
      left join exams e on e.id = s.exam_id
     where p.paper_id is null and coalesce(p.source_url, '') ~ '^https?://'
  )
  select coalesce(json_agg(json_build_object('page', page, 'host', split_part(page, '/', 1), 'exams', exams,
                                             'in_use', in_use, 'waiting', waiting, 'dropped', dropped) order by page), '[]'::json)
    from (select page, array_remove(array_agg(distinct nullif(exam, '')), null) as exams,
                 count(*) filter (where status in ('cleared', 'provisional'))::int as in_use,
                 count(*) filter (where status in ('failed', 'retired'))::int as dropped,
                 count(*) filter (where status not in ('cleared', 'provisional', 'failed', 'retired'))::int as waiting
            from q where page <> '' group by page) t;
$$;
grant execute on function public.site_questions() to authenticated;
