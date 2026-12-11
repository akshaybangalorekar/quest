-- ============================================================================
-- 146_check_retry_limit.sql  (applied live 2026-12-04)
-- On 3 Dec the AI stopped answering. The checker wrote each question back as a
-- fresh draft, release_claims cleared the claim, and the next batch took it again
-- at once: ~375,000 checks in 10 hours, ~4 million API requests, and the free
-- plan's monthly data allowance was used up; Supabase then blocked the project.
-- Now a miss waits 30 minutes, and after 3 misses waits for a person.
-- The worker (cron-jobs) also stops chaining when a batch judged nothing.
-- ============================================================================
alter table public.problems add column if not exists check_tries int not null default 0;
alter table public.problems add column if not exists check_after timestamptz;

create or replace function public.note_check_miss(p_chapter int, p_idx int, p_why text)
returns int language sql security definer set search_path to 'public' as $$
  update problems
     set status = 'draft',
         check_tries = check_tries + 1,
         check_after = now() + interval '30 minutes',
         status_note = case when check_tries + 1 >= 3
                            then 'the checker could not judge this after 3 tries — needs a person'
                            else p_why end
   where chapter = p_chapter and idx = p_idx
  returning check_tries;
$$;
revoke execute on function public.note_check_miss(int, int, text) from public, anon, authenticated;
grant execute on function public.note_check_miss(int, int, text) to service_role;

create or replace function public.claim_questions(p_mode text, p_n integer)
 returns json language plpgsql security definer set search_path to 'public'
as $function$
declare out json;
begin
  with picked as (
    select p.chapter, p.idx from problems p
    where ((p_mode = 'answer' and not exists
              (select 1 from problem_answers a where a.chapter = p.chapter and a.idx = p.idx))
        or (p_mode = 'check' and p.status = 'draft'
              and p.check_tries < 3
              and (p.check_after is null or p.check_after < now())
              and exists (select 1 from problem_answers a where a.chapter = p.chapter and a.idx = p.idx)))
      and (p.claimed_at is null or p.claimed_at < now() - interval '5 minutes')
    order by p.chapter, p.idx
    for update skip locked
    limit greatest(1, p_n)
  ), moved as (
    update problems p set claimed_at = now(), claimed_by = p_mode
    from picked
    where p.chapter = picked.chapter and p.idx = picked.idx
    returning p.chapter, p.idx, p.prompt, p.options, p.status
  )
  select json_agg(json_build_object('chapter', m.chapter, 'idx', m.idx, 'prompt', m.prompt,
                                    'options', m.options, 'status', m.status)) into out
  from moved m;
  return coalesce(out, '[]'::json);
end $function$;
revoke execute on function public.claim_questions(text, integer) from public, anon, authenticated;

-- paused the same day, until the free-AI switch is deployed:
-- quest-drain, quest-answer, quest-check, quest-verify, quest-file, quest-finish-reading
-- turn back on with: select cron.alter_job(jobid, active := true) from cron.job where jobname = '<name>';
