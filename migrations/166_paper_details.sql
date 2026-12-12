-- 166: an upload's details (paper or answer key, which paper a key belongs to, its tab, official or not) are saved
-- by the server. The app used to write them straight into the papers table, but the row belongs to the child's
-- account, so the database quietly changed nothing — a key never knew its paper, and was listed as a question
-- paper of its own. Safe to re-run.
create or replace function public.set_paper_details(p_id bigint, p_role text, p_strand text default null,
                                                    p_authority text default null, p_answers_for bigint default null)
returns json language plpgsql security definer set search_path = public as $$
declare v uuid := coalesce(viewing_student(), auth.uid()); n int;
begin
  if not (is_parent() or exists (select 1 from papers where id = p_id and student_id = auth.uid())) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_role not in ('questions', 'answers') then raise exception 'role must be questions or answers' using errcode = '22023'; end if;
  if p_answers_for is not null and not exists (select 1 from papers where id = p_answers_for and student_id = v) then
    raise exception 'that question paper is not this child''s' using errcode = '22023';
  end if;
  update papers set role = p_role,
         strand_hint = coalesce(nullif(btrim(p_strand), ''), strand_hint),
         authority = coalesce(p_authority, authority),
         answers_for = p_answers_for
   where id = p_id and student_id = v;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'no such paper for this child' using errcode = '22023'; end if;
  return json_build_object('ok', true, 'id', p_id, 'role', p_role, 'answers_for', p_answers_for);
end $$;
grant execute on function public.set_paper_details(bigint, text, text, text, bigint) to authenticated;
