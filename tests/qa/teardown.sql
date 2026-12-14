-- tests/qa/teardown.sql — removes everything the run made and puts the AI limits back.
-- What the run spent is added to this month's limit, so the test never eats into the family's own allowance.
select set_config('qa.child', :'child', false), set_config('qa.parent', :'parent', false);
do $$
declare t record; ids uuid[] := array[current_setting('qa.child'), current_setting('qa.parent')]::uuid[]; p bigint;
begin
  for p in select id from papers where title like 'QA-%' or path like '%/QA-%' loop
    delete from attempts a using problems q where q.paper_id = p and a.chapter = q.chapter and a.idx = q.idx;
    delete from problem_answers a using problems q where q.paper_id = p and a.chapter = q.chapter and a.idx = q.idx;
    delete from problems where paper_id = p;
    delete from paper_pages where paper_id = p;
    update papers set answers_for = null where answers_for = p;
    delete from papers where id = p;
  end loop;
  for t in select c.table_name from information_schema.columns c join information_schema.tables x
             on x.table_schema = c.table_schema and x.table_name = c.table_name and x.table_type = 'BASE TABLE'
           where c.table_schema = 'public' and c.column_name = 'student_id' and c.table_name <> 'profiles' loop
    execute format('delete from public.%I where student_id = any($1)', t.table_name) using ids;
  end loop;
  -- questions written during the run (not from a file): everything past the snapshot
  delete from attempts a using problems q where q.paper_id is null and a.chapter = q.chapter and a.idx = q.idx
     and q.idx > coalesce((select max_idx from qa_snapshot s where s.chapter = q.chapter), 0);
  delete from problem_answers a using problems q where q.paper_id is null and a.chapter = q.chapter and a.idx = q.idx
     and q.idx > coalesce((select max_idx from qa_snapshot s where s.chapter = q.chapter), 0);
  delete from problems q where q.paper_id is null
     and q.idx > coalesce((select max_idx from qa_snapshot s where s.chapter = q.chapter), 0);
  delete from guardians where parent_id = any(ids) or student_id = any(ids);
  delete from profiles where student_id = any(ids);
end $$;
do $$
declare spent numeric;
begin
  spent := greatest(0, coalesce((usage_limits()->'spend_month'->>'inr')::numeric, 0)
                     - coalesce((select value::numeric from qa_saved_limits where key = '__month_spend_before'), 0));
  delete from app_config where key in ('daily_call_cap', 'daily_spend_cap_inr', 'monthly_spend_cap_inr');
  insert into app_config (key, value) select key, value from qa_saved_limits where key not like '\_\_%';
  -- the month's limit grows by what the test spent (the default 1000 when none was set)
  insert into app_config (key, value)
    values ('monthly_spend_cap_inr', (coalesce((select value::numeric from qa_saved_limits where key = 'monthly_spend_cap_inr'), 1000) + spent)::text)
    on conflict (key) do update set value = excluded.value;
  raise notice 'QA run spent about % rupees; added to this month''s limit', round(spent);
end $$;
