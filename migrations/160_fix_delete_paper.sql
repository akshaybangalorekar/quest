-- 160: deleting a file works again.
-- Supabase refuses a DELETE or UPDATE with no WHERE clause ("safe update"). delete_paper had two:
-- "delete from _gone" and the chapter count refresh. Both now say which rows they mean.
-- Deleting a question paper also deletes its answer key, so no orphan key is left on the list.

create or replace function public.delete_paper(p_id bigint)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_child uuid := coalesce(viewing_student(), auth.uid());
  v_ids bigint[];
  v_paths text[];
  v_q int := 0; v_a int := 0; v_att int := 0; v_weak int := 0; v_items int := 0;
begin
  if not exists (select 1 from papers where id = p_id and student_id = v_child) then
    raise exception 'no such paper' using errcode = '22023';
  end if;

  -- this file, plus any answer key that belongs to it
  select array_agg(id) into v_ids from papers
   where student_id = v_child and (id = p_id or answers_for = p_id);

  select coalesce(array_agg(path), '{}') into v_paths from paper_pages where paper_id = any(v_ids);

  create temp table if not exists _gone (chapter int, idx int) on commit drop;
  delete from _gone where true;
  insert into _gone (chapter, idx)
  select chapter, idx from problems where paper_id = any(v_ids);
  select count(*) into v_q from _gone;

  delete from attempts a using _gone g where a.chapter = g.chapter and a.idx = g.idx;
  get diagnostics v_att = row_count;
  delete from weak_queue w using _gone g where w.chapter = g.chapter and w.idx = g.idx;
  get diagnostics v_weak = row_count;
  delete from exam_items e using _gone g where e.chapter = g.chapter and e.idx = g.idx;
  get diagnostics v_items = row_count;
  delete from problem_answers a using _gone g where a.chapter = g.chapter and a.idx = g.idx;
  get diagnostics v_a = row_count;

  delete from problems where paper_id = any(v_ids);
  if to_regclass('public.parse_jobs') is not null then
    execute 'delete from parse_jobs where paper_id = any($1)' using v_ids;
  end if;
  delete from paper_pages where paper_id = any(v_ids);
  delete from papers where id = any(v_ids);

  update chapters set practice = (select count(*) from problems p where p.chapter = chapters.n)
   where n in (select distinct chapter from _gone);

  return json_build_object('ok', true,
    'files_removed', coalesce(array_length(v_ids, 1), 0),
    'questions_removed', v_q, 'answers_removed', v_a,
    'attempts_removed', v_att, 'weak_entries_removed', v_weak, 'test_items_removed', v_items,
    'paths', v_paths);
end $$;

grant execute on function public.delete_paper(bigint) to authenticated;
