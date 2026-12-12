-- 167: the websites Ananya learns from are read again every Monday, straight after the exam-format check.
-- It only fetches and stores the page text (a page that has not changed is skipped) — no AI call at all.
-- Safe to re-run.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron')
     and exists (select 1 from pg_extension where extname = 'pg_net') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'quest-read-sites';
    perform cron.schedule('quest-read-sites', '37 20 * * 0', $job$
      select net.http_post(
        url := 'https://xvfiakmsspnkxhsvctbm.supabase.co/functions/v1/train-coach',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer weekly',
          'x-quest-drain', (select value from public.app_config where key = 'drain_token'),
          'x-quest-student', (select student_id::text from public.guardians order by student_id limit 1)),
        body := jsonb_build_object('mode', 'fetch'),
        timeout_milliseconds := 120000);
    $job$);
  end if;
end $$;
