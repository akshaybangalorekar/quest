-- 152_after_move.sql — run once in the NEW project after tools/move_project.sh (and after 149–151).
-- 1. No background jobs: question checking now runs in GitHub Actions, so remove every scheduled job
--    (any that came across would also still point at the old project's address).
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job;
  end if;
end $$;
-- 2. Clear the old "stopped" flags so the new project starts clean.
delete from app_config where key in ('credits_empty_at', 'ai_stop_reason');
