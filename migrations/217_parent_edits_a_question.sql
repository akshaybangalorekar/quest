-- ============================================================================
-- 217 · A parent can correct a question herself (24 Dec). "Waiting for your review" offered use it / ask Ananya /
-- drop it, but no way to correct the words, the options, the answer or add a picture. Now parent_edit_question()
-- saves her corrected question: the words, the options (one correct choice, which must be the answer), the answer,
-- and optionally a picture she uploaded. Her answer is trusted like an answer key (marked automatically), the
-- question becomes ready, and the change is kept in content_changes. Safe to re-run.
-- ============================================================================
create or replace function public.parent_edit_question(p_chapter int, p_idx int, p_prompt text, p_options jsonb,
                                                      p_answer text, p_picture text default null) returns json
language plpgsql security definer set search_path = public as $$
declare v_before text; v_opts jsonb := case when jsonb_typeof(p_options) = 'array' and jsonb_array_length(p_options) >= 2 then p_options end;
        v_hits int;
begin
  if not is_parent() then raise exception 'only a parent can do this' using errcode = '42501'; end if;
  if coalesce(btrim(p_prompt), '') = '' then raise exception 'the question is empty' using errcode = '22023'; end if;
  if coalesce(btrim(p_answer), '') = '' then raise exception 'give the answer, so it can be marked' using errcode = '22023'; end if;
  if v_opts is not null then
    select count(*) into v_hits from jsonb_array_elements_text(v_opts) o
     where lower(regexp_replace(o, '\s+', '', 'g')) = lower(regexp_replace(p_answer, '\s+', '', 'g'))
        or lower(regexp_replace(regexp_replace(o, '^\s*\(?[A-Ea-e][).:]?\s+', ''), '\s+', '', 'g')) = lower(regexp_replace(p_answer, '\s+', '', 'g'));
    if v_hits <> 1 then raise exception 'the answer must be exactly one of the options' using errcode = '22023'; end if;
  end if;
  select answer into v_before from problem_answers where chapter = p_chapter and idx = p_idx;
  update problems set prompt = btrim(p_prompt), options = v_opts,
         diagram_url = coalesce(nullif(btrim(p_picture), ''), diagram_url),
         status = 'provisional', status_note = 'corrected by a parent', status_at = now()
   where chapter = p_chapter and idx = p_idx;
  if not found then raise exception 'that question was not found' using errcode = 'P0002'; end if;
  insert into problem_answers (chapter, idx, answer, answer_key, method, mark_mode)
  values (p_chapter, p_idx, btrim(p_answer), btrim(p_answer), 'answer given by a parent', 'auto')
  on conflict (chapter, idx) do update set answer = excluded.answer, answer_key = excluded.answer_key,
         method = excluded.method, mark_mode = 'auto';
  insert into content_changes (chapter, idx, before_answer, after_answer, reason, source, changed_at)
  values (p_chapter, p_idx, v_before, btrim(p_answer), 'corrected by a parent in the review list', 'parent', now());
  return json_build_object('saved', true);
end $$;
revoke execute on function public.parent_edit_question(int, int, text, jsonb, text, text) from anon;
grant execute on function public.parent_edit_question(int, int, text, jsonb, text, text) to authenticated;
