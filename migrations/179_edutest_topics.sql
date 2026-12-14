-- ============================================================================
-- 179_edutest_topics.sql
-- Edutest's maths topics had picked up rows named after papers and mixtures ("Mathematics Test 17",
-- "Mixed Mathematics", "mixed arithmetic and probability", "algebra, geometry, probability", "Measurement and
-- Number", "Number and measurement", "Deduction"). They are not topics. Their questions go to Edutest's holding tab
-- and the filing pass places each one into a real topic (the model reads it; nothing is guessed by keyword); the
-- empty rows are then removed. The maths part keeps four topics, named from Edutest's published content:
-- Number, Algebra, Measurement and geometry, Chance and data. Run once. Safe to re-run.
-- ============================================================================
do $$
declare v_exam bigint; v_hold int; v_n int; r record; q record; v_next int;
begin
  select id into v_exam from exams where key = 'edutest';
  if v_exam is null then return; end if;
  if to_regproc('public.move_question') is null then
    raise notice 'move_question is missing: nothing moved'; return;
  end if;

  -- the holding tab (made if it is not there)
  select n into v_hold from strands where exam_id = v_exam and title = 'Edutest · To be sorted';
  if v_hold is null then
    select coalesce(max(n), 0) + 1 into v_hold from strands;
    insert into strands (n, exam_id, title, source, subject) values (v_hold, v_exam, 'Edutest · To be sorted', 'upload', 'maths');
  end if;

  -- the real maths topics
  update strands set title = 'Edutest · Measurement and geometry'
   where exam_id = v_exam and source = 'book' and regexp_replace(title, '^.*·\s*', '') = 'Measurement';
  if not exists (select 1 from strands where exam_id = v_exam and source = 'book'
                  and regexp_replace(title, '^.*·\s*', '') = 'Chance and data') then
    select coalesce(max(n), 0) + 1 into v_n from strands;
    insert into strands (n, exam_id, title, source, subject, section)
    values (v_n, v_exam, 'Edutest · Chance and data', 'book', 'maths', 'Mathematics');
  end if;

  -- the rows that are not topics: their questions to the holding tab, then the row goes
  for r in select n, title from strands
            where exam_id = v_exam and source = 'book'
              and lower(regexp_replace(title, '^.*·\s*', '')) in
                  ('mathematics test 17', 'mixed mathematics', 'mixed arithmetic and probability',
                   'algebra, geometry, probability', 'measurement and number', 'number and measurement', 'deduction') loop
    for q in select idx from problems where chapter = r.n order by idx loop
      select coalesce(max(idx), 0) + 1 into v_next from problems where chapter = v_hold;
      perform move_question(r.n, q.idx, v_hold, v_next);
    end loop;
    if not exists (select 1 from problems where chapter = r.n) then
      delete from strands where n = r.n;
    else
      raise notice 'kept % — some questions could not be moved', r.title;
    end if;
  end loop;
end $$;

-- file them now (the pass then chains itself until the holding tab is empty)
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_net') then
    perform net.http_post(
      url := 'https://xvfiakmsspnkxhsvctbm.supabase.co/functions/v1/cron-jobs',
      headers := jsonb_build_object('Content-Type', 'application/json'),
      body := jsonb_build_object('token', (select value from app_config where key = 'drain_token'),
                                 'mode', 'filetopics', 'exam', 'edutest', 'batch', 12),
      timeout_milliseconds := 150000);
  end if;
end $$;
