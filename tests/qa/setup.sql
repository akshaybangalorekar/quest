-- tests/qa/setup.sql — run with psql -v child=… -v parent=… -v run=…
-- the test child gets its own profile and a copy of Atharv's exam dates; the test parent can see Atharv (read-only use)
insert into profiles (student_id, name, username) values (:'child', 'QA Child', 'qa-child-' || :'run') on conflict do nothing;
insert into exam_calendar (student_id, exam, sits_on, date_status, target, note)
  select :'child', exam, sits_on, date_status, target, note from exam_calendar
   where student_id = (select student_id from guardians g join profiles p using (student_id) where p.name not like 'QA%' limit 1);
-- the test child has already done his check-in, so the scenarios meet the everyday coach (not the first-day placement)
insert into exam_mocks (student_id, kind, scope, total, pass_bar, started_at, submitted_at)
values (:'child', 'placement', 'all', 10, 0, now() - interval '1 day', now() - interval '1 day');
insert into guardians (parent_id, student_id)
  select :'parent', p.student_id from profiles p where p.name not like 'QA%' and p.student_id in (select student_id from guardians) limit 1;
-- the AI limits are lifted for the run; the old values are kept to put back
create table if not exists public.qa_saved_limits (key text primary key, value text);
alter table public.qa_saved_limits enable row level security;
delete from public.qa_saved_limits where true;
insert into public.qa_saved_limits select key, value from app_config where key in ('daily_call_cap', 'daily_spend_cap_inr', 'monthly_spend_cap_inr');
insert into public.qa_saved_limits values ('__month_spend_before', coalesce((usage_limits()->'spend_month'->>'inr'), '0')) on conflict (key) do update set value = excluded.value;
insert into app_config (key, value) values ('daily_call_cap', '100000'), ('daily_spend_cap_inr', '100000'), ('monthly_spend_cap_inr', '100000')
  on conflict (key) do update set value = excluded.value;
-- remember where each topic's questions end, so questions written during the run can be removed afterwards
create table if not exists public.qa_snapshot (chapter int primary key, max_idx int);
alter table public.qa_snapshot enable row level security;
delete from public.qa_snapshot where true;
insert into public.qa_snapshot select chapter, max(idx) from problems group by chapter;
select 'set up' as qa;

-- while the quality run is going, no new questions are written (they would compete with the tests for the database);
-- teardown lifts the pause, and it runs out by itself after 7 hours if teardown never runs
insert into app_config (key, value) values ('topup_paused_until', (now() + interval '7 hours')::text)
  on conflict (key) do update set value = excluded.value;
