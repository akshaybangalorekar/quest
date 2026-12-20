-- tests/qa/setup.sql — run with psql -v child=… -v parent=… -v run=…
-- the test child gets its own profile and a copy of Atharv's exam dates; the test parent can see Atharv (read-only use)
insert into profiles (student_id, name, username) values (:'child', 'QA Child', 'qa-child-' || :'run') on conflict do nothing;
insert into exam_calendar (student_id, exam, sits_on, date_status, target, note)
  select :'child', exam, sits_on, date_status, target, note from exam_calendar
   where student_id = (select student_id from guardians g join profiles p using (student_id) where p.name not like 'QA%' limit 1);
-- the test child has already done his check-in, so the scenarios meet the everyday coach (not the first-day placement)
insert into exam_mocks (student_id, kind, scope, total, pass_bar, started_at, submitted_at)
values (:'child', 'placement', 'all', 10, 0, now() - interval '1 day', now() - interval '1 day');
-- the test parent looks after the TEST child (made-up data only): tests use the free AI (Gemini), and Atharv's own
-- data never goes there (Pooja's rule, 20 Dec)
insert into guardians (parent_id, student_id) values (:'parent', :'child') on conflict do nothing;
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

-- a Quest paper for the answer-sheet test (photo run): 12 questions, numbered in source_ref the way read-paper writes them
-- ("<title> · Q7" — a title holding "(12 Questions)" once made every question number 12). Draft, so nobody is served
-- them; teardown removes it with its questions (title QA-%).
select set_config('qa.child', :'child', false), set_config('qa.run', :'run', false);
do $$
declare v_paper bigint; v_ch int; v_idx int; i int;
  qs text[] := array['What is 15% of 240?', 'What is the lowest common multiple of 6 and 16?', 'A rectangle is 12 m by 8 m. What is its area in m²?',
                     'What is 200 − 12?', 'What is 3 cubed?', 'What is 45 ÷ 3?', 'What is 2 cubed?', 'What is 5 cubed?',
                     'A car goes 300 km in 5 hours. What is its average speed in km/h?', 'What is 63 ÷ 9?', 'What is 9 × 5?', 'What is the square root of 144?'];
  ks text[] := array['36', '48', '96', '188', '27', '15', '8', '125', '60', '7', '45', '12'];
begin
  select s.n into v_ch from strands s join exams e on e.id = s.exam_id where e.key = 'aas' and s.source = 'book' order by s.n limit 1;
  if v_ch is null then raise notice 'no AAS topic: answer-sheet paper not made'; return; end if;
  insert into papers (student_id, uploaded_by, exam, title, path, pages, questions)
    values (current_setting('qa.child')::uuid, current_setting('qa.child')::uuid, 'aas', 'QA-Answer sheet paper (12 Questions)', '', 1, 12)
    returning id into v_paper;
  for i in 1 .. 12 loop
    select coalesce(max(idx), 0) + 1 into v_idx from problems where chapter = v_ch;
    insert into problems (chapter, idx, prompt, difficulty, technique_tags, source, status, source_ref, paper_id, paper_page)
      values (v_ch, v_idx, format('%s [QA %s · %s]', qs[i], current_setting('qa.run'), i), 2, array['qa'], 'aas', 'draft',
              format('QA-Answer sheet paper (12 Questions) · Q%s', i), v_paper, 1);
    insert into problem_answers (chapter, idx, answer, answer_key) values (v_ch, v_idx, ks[i], ks[i]);
  end loop;
end $$;
