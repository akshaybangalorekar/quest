-- 182: photos of his working are kept for 6 months, then deleted. What she learnt from each one stays for good:
-- the question, where he went wrong, the kind of slip (working_reviews.feedback). When the same kind of mistake keeps
-- coming back, a parent who asks "what mistakes is he making?" is shown his own page as the example.
--   slip_family        one of a fixed list, so "the same mistake" can be counted (coach-work sets it from now on;
--                      older reviews are sorted by slip_of() below)
--   photo_gone_at      when the photo was deleted (the review stays)
--   mistake_samples()  repeated mistakes in the last 6 months, with the latest examples that still have a photo
--   mistake_photo(id)  the stored path of one example, only for him or his parent, only while it is kept
--   old_working_photos() / photos_gone()  the purge, run daily by cron-jobs (mode purge_working): the Storage API
--                      deletes the files, the database only lists them and records what went
-- Safe to re-run.

alter table working_reviews add column if not exists slip_family text;
alter table working_reviews add column if not exists photo_gone_at timestamptz;
create index if not exists working_reviews_student_time on working_reviews (student_id, created_at desc);

-- the fixed list (keep in step with coach-work's prompt)
create or replace function public.slip_of(t text) returns text
language sql immutable as $$
  select case
    when t is null or btrim(t) = '' or t ~* '^\s*none\s*$' then null
    when t ~* 'copied|copy|wrote .* as|misc?opied' then 'copied a number wrong'
    when t ~* 'misread|did ?n.t read|not read|read .* wrong|missed the word|ignored the' then 'misread the question'
    when t ~* 'order of op|bodmas|bidmas|left to right|brackets' then 'order of operations'
    when t ~* 'carr(y|ied|ying)|borrow|regroup' then 'carrying or borrowing'
    when t ~* 'unit|convert|cm.*m\b|metre|minute.*hour|grams?.*kilo' then 'units not converted'
    when t ~* 'percent|%|of the new|original' then 'percentage of the wrong amount'
    when t ~* 'fraction|denominator|numerator|tops? and (the )?bottoms?|common denom' then 'fractions'
    when t ~* 'halve|half|forgot|missed a step|skipped a step|left out|did not finish|stopped' then 'forgot a step'
    when t ~* 'wrong operation|multipl\w* instead|add\w* instead|divid\w* instead|subtract\w* instead|averag\w* the speeds' then 'wrong operation'
    when t ~* 'no working|only the answer|answer only|no steps' then 'no working shown'
    when t ~* 'calculat|arithmetic|times table|added wrong|subtract|multipl|divid|sum|careless' then 'calculation slip'
    else 'other'
  end
$$;

update working_reviews set slip_family = slip_of(feedback->>'slip_kind')
 where slip_family is null and feedback ? 'slip_kind';

create or replace function public.mistake_samples(p_days int default 180) returns json
language sql stable security definer set search_path = public as $$
  with who as (select coalesce(viewing_student(), auth.uid()) as v),
  r as (
    select w.id, w.created_at, w.slip_family, w.feedback, w.image_path is not null and w.photo_gone_at is null as has_photo
      from working_reviews w, who
     where w.student_id = who.v and w.slip_family is not null and w.slip_family not in ('other')
       and w.created_at > now() - make_interval(days => greatest(1, least(p_days, 365)))
  ),
  f as (
    select slip_family, count(*)::int as times, max(created_at) as last_at, min(created_at) as first_at
      from r group by slip_family having count(*) >= 2
  )
  select coalesce(json_agg(json_build_object(
           'mistake', f.slip_family, 'times', f.times,
           'first', to_char(f.first_at at time zone 'Australia/Melbourne', 'DD Mon'),
           'last', to_char(f.last_at at time zone 'Australia/Melbourne', 'DD Mon'),
           'examples', (select coalesce(json_agg(e order by e->>'at' desc), '[]'::json) from (
               select json_build_object('id', r.id, 'at', to_char(r.created_at at time zone 'Australia/Melbourne', 'DD Mon'),
                        'question', left(coalesce(r.feedback->>'question', ''), 160),
                        'slip', left(coalesce(r.feedback->>'slip_kind', ''), 80),
                        'where', left(coalesce(r.feedback->>'look_at', ''), 120)) as e
                 from r where r.slip_family = f.slip_family and r.has_photo
                order by r.created_at desc limit 2) z))
         order by f.times desc), '[]'::json)
    from f
$$;
grant execute on function public.mistake_samples(int) to authenticated;

create or replace function public.mistake_photo(p_review bigint) returns text
language sql stable security definer set search_path = public as $$
  select w.image_path from working_reviews w
   where w.id = p_review and w.photo_gone_at is null and w.image_path is not null
     and w.student_id = coalesce(viewing_student(), auth.uid())
$$;
grant execute on function public.mistake_photo(bigint) to authenticated;

-- the purge: photos in the "working" bucket older than 6 months (his working, and photos of questions he was stuck on)
create or replace function public.old_working_photos(p_limit int default 500) returns setof text
language sql stable security definer set search_path = public, storage as $$
  select o.name from storage.objects o
   where o.bucket_id = 'working' and o.created_at < now() - interval '6 months'
   order by o.created_at limit greatest(1, least(p_limit, 1000))
$$;
revoke execute on function public.old_working_photos(int) from public, anon, authenticated;

create or replace function public.photos_gone(p_paths text[]) returns int
language sql security definer set search_path = public as $$
  with u as (update working_reviews set photo_gone_at = now()
              where image_path = any(p_paths) and photo_gone_at is null returning 1)
  select count(*)::int from u
$$;
revoke execute on function public.photos_gone(text[]) from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron')
     and exists (select 1 from pg_extension where extname = 'pg_net') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'quest-purge-working';
    perform cron.schedule('quest-purge-working', '17 16 * * *', $job$
      select net.http_post(
        url := 'https://xvfiakmsspnkxhsvctbm.supabase.co/functions/v1/cron-jobs',
        headers := jsonb_build_object('Content-Type', 'application/json'),
        body := jsonb_build_object('token', (select value from app_config where key = 'drain_token'), 'mode', 'purge_working'),
        timeout_milliseconds := 120000);
    $job$);
  end if;
end $$;
