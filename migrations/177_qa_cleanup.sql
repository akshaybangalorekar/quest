-- ============================================================================
-- 177_qa_cleanup.sql
-- The first quality run's clean-up step stopped part-way (it read this month's spend the wrong way), so it may have
-- left the AI limits raised and the two test accounts in place. This puts the limits back from what the run saved,
-- and removes every …@quest.test account with all its rows and uploads. Safe to run any time; it does nothing
-- when there is nothing left over.
-- ============================================================================
do $$
declare ids uuid[]; t record; p bigint;
begin
  -- the AI limits, back to what they were before the run
  if to_regclass('public.qa_saved_limits') is not null
     and exists (select 1 from qa_saved_limits where key not like '\_\_%') then
    delete from app_config where key in ('daily_call_cap', 'daily_spend_cap_inr', 'monthly_spend_cap_inr')
      and value = '100000';
    insert into app_config (key, value)
      select key, value from qa_saved_limits where key not like '\_\_%'
      on conflict (key) do nothing;
    delete from qa_saved_limits where true;
  end if;

  -- the test accounts and what they made
  select coalesce(array_agg(id), '{}') into ids from auth.users where email like '%@quest.test';
  for p in select id from papers where title like 'QA-%' or path like '%/QA-%' loop
    delete from problem_answers a using problems q where q.paper_id = p and a.chapter = q.chapter and a.idx = q.idx;
    delete from attempts a using problems q where q.paper_id = p and a.chapter = q.chapter and a.idx = q.idx;
    delete from problems where paper_id = p;
    delete from paper_pages where paper_id = p;
    update papers set answers_for = null where answers_for = p;
    delete from papers where id = p;
  end loop;
  if array_length(ids, 1) > 0 then
    for t in select c.table_name from information_schema.columns c join information_schema.tables x
               on x.table_schema = c.table_schema and x.table_name = c.table_name and x.table_type = 'BASE TABLE'
             where c.table_schema = 'public' and c.column_name = 'student_id' and c.table_name <> 'profiles' loop
      execute format('delete from public.%I where student_id = any($1)', t.table_name) using ids;
    end loop;
    delete from guardians where parent_id = any(ids) or student_id = any(ids);
    delete from profiles where student_id = any(ids);
    delete from auth.users where id = any(ids);
  end if;
  raise notice 'removed % test account(s)', coalesce(array_length(ids, 1), 0);
end $$;
