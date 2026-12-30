-- ============================================================================
-- 222 · An upload is saved to storage, not sent through the database (30 Dec). save_upload() took the whole file as
-- base64 in one database call; a bigger PDF ("Mixed_Word_Problems_Algebra_and_Rates_Printable.pdf") ran past the
-- 8-second limit — "canceling statement due to statement timeout" — and nothing was kept. (Its own
-- set_config('statement_timeout') could not help: the limit is fixed when the call starts.) Now the app puts the
-- original straight into the papers bucket, where the page pictures already go, and register_upload() records it:
-- a small, fast insert whatever the file's size. Readers already prefer the storage copy. Safe to re-run.
-- ============================================================================
create or replace function public.register_upload(p_exam text, p_name text, p_mime text, p_path text, p_size bigint)
returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_child uuid := coalesce(viewing_student(), auth.uid());
  v_id bigint;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if coalesce(p_path, '') = '' then raise exception 'nothing was stored' using errcode = '22023'; end if;
  -- only a file in this child's own folder of the bucket
  if split_part(p_path, '/', 1) <> v_child::text then raise exception 'that file is not in this child''s folder' using errcode = '42501'; end if;
  insert into papers (student_id, uploaded_by, exam, title, path, pages, questions, mime, size_bytes, data, sha)
  values (v_child, auth.uid(), coalesce(nullif(p_exam, ''), 'Unfiled'), coalesce(nullif(p_name, ''), 'upload'),
          p_path, 0, 0, p_mime, p_size, null, substr(md5(p_path || coalesce(p_size, 0)::text), 1, 16))
  returning id into v_id;
  return v_id;
end $$;
grant execute on function public.register_upload(text, text, text, text, bigint) to authenticated;
