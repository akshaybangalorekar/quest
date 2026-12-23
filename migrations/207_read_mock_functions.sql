-- ============================================================================
-- 207 · READ ONLY — changes nothing. Prints how the practice papers (mocks) work today, so the 4th pillar
-- (timed papers like the real exam, marked, assessed, then harder or more practice) is built on the real thing:
-- the functions behind a paper and the columns they use. The output is in this run's log.
-- ============================================================================
do $$
declare r record; t text;
begin
  for r in select p.proname, pg_get_function_identity_arguments(p.oid) as args, pg_get_functiondef(p.oid) as def
             from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname in ('finish_exam', 'submit_answer', 'open_paper', 'abandon_paper',
                  'exam_parts', 'chapters_for_exam', 'exam_counts', 'save_chat', 'exam_profiles_view')
            order by p.proname loop
    raise notice E'\n===== FUNCTION %(%) =====\n%', r.proname, r.args, r.def;
  end loop;
  for t in select unnest(array['exam_mocks', 'attempts', 'mock_items', 'exam_profiles', 'exam_calendar', 'chat_messages']) loop
    raise notice E'\n===== TABLE % =====\n%', t, coalesce((select string_agg(column_name || ' ' || data_type, ', ' order by ordinal_position)
                                     from information_schema.columns where table_schema = 'public' and table_name = t), '(no such table)');
  end loop;
end $$;
