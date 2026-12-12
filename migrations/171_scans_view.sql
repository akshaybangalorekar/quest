-- 171: one place that says, for every automatic check the app runs, when it runs and what it last found.
-- Read by the parent's Help screen. No AI, no writes. Safe to re-run.
create or replace function public.scans_view() returns json
language plpgsql stable security definer set search_path = public as $$
declare
  v_formats json; v_sites json; v_reads json; v_topup json; v_cron json;
begin
  if not is_parent() then raise exception 'only a parent can see this' using errcode = '42501'; end if;

  -- the database timers, as the database itself recorded them
  begin
    select coalesce(json_object_agg(j.jobname, json_build_object(
             'last_run', (select max(d.start_time) from cron.job_run_details d where d.jobid = j.jobid),
             'last_status', (select d.status from cron.job_run_details d where d.jobid = j.jobid order by d.start_time desc limit 1))), '{}'::json)
      into v_cron
      from cron.job j where j.jobname in ('quest-learn-exams', 'quest-read-sites');
  exception when others then v_cron := '{}'::json;
  end;

  select json_build_object(
    'last_run', max(checked_at),
    'changes_waiting', count(*) filter (where pending is not null),
    'exams', coalesce(json_agg(json_build_object('exam', name, 'checked', checked_at, 'note', last_note,
                                                 'waiting', pending is not null) order by name), '[]'::json))
    into v_formats from exam_profiles;

  select json_build_object(
    'last_run', j.started_at, 'status', j.status,
    'read', coalesce((j.detail->>'fetched')::int, 0), 'failed', coalesce((j.detail->>'failed')::int, 0),
    'sites', (select count(*) from training_sources where active), 'error', j.error)
    into v_sites
    from jobs j where j.kind like 'train:fetch%' order by j.started_at desc limit 1;

  select coalesce(json_agg(x order by x.uploaded desc), '[]'::json) into v_reads from (
    select p.title, p.created_at as uploaded, coalesce(p.read_state->>'stage', 'waiting') as stage,
           p.read_state->>'detail' as detail,
           (select count(*) from problems q where q.paper_id = p.id and q.status in ('cleared','provisional')) as ready,
           (select count(*) from problems q where q.paper_id = p.id and needs_parent(q.status, q.paper_id)) as to_review
    from papers p where coalesce(p.role, 'questions') <> 'answers'
    order by p.created_at desc limit 3) x;

  select json_build_object('last_run', t.at, 'exam', t.exam, 'asked', t.asked_for, 'made', t.made, 'reason', t.reason)
    into v_topup from question_topups t order by t.at desc limit 1;

  return json_build_object('cron', v_cron, 'formats', v_formats, 'sites', v_sites,
                           'reads', v_reads, 'topup', v_topup);
end $$;
grant execute on function public.scans_view() to authenticated;
