-- 156: the only two scheduled jobs the app keeps. Neither calls an AI model.
--   quest-weekly-review : Sunday 6:05 pm Melbourne (07:05 UTC in summer) — emails if questions wait for review
--   quest-budget-watch  : every evening 7:35 pm Melbourne — emails once at 80% of the monthly AI budget, once at 100%
create extension if not exists pg_cron;
create extension if not exists pg_net;

do $$ begin
  perform cron.unschedule(jobid) from cron.job where jobname in ('quest-weekly-review', 'quest-budget-watch');
end $$;

select cron.schedule('quest-weekly-review', '5 7 * * 0', $c$
  select net.http_post(
    url := 'https://xvfiakmsspnkxhsvctbm.supabase.co/functions/v1/notify',
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body := jsonb_build_object('mode', 'weekly', 'token', (select value from public.app_config where key = 'drain_token')),
    timeout_milliseconds := 30000);
$c$);

select cron.schedule('quest-budget-watch', '35 8 * * *', $c$
  select net.http_post(
    url := 'https://xvfiakmsspnkxhsvctbm.supabase.co/functions/v1/notify',
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body := jsonb_build_object('mode', 'budget', 'token', (select value from public.app_config where key = 'drain_token')),
    timeout_milliseconds := 30000);
$c$);

-- who receives them: the addresses under "Exam updates by email" in the app (alert_recipients)
