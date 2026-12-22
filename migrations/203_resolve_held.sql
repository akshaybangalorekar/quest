-- ============================================================================
-- 203 · A held answer is settled by a parent, in one tap — and every check of that question is re-marked (23 Dec)
-- An answer is HELD when Quest could not prove it wrong (the independent re-solve gave his answer, or could not tell,
-- or the whole paper looked off). A parent decides:
--   resolve_held(check, n, 'his')  his answer is right → the answer key becomes his answer (checked by a parent), and
--                                  every paper check holding that question is re-marked against the corrected key
--   resolve_held(check, n, 'key')  the key is right → his answer is wrong (now proved), the key is marked checked
-- Either way the question goes on his record once, with the settled result. Only a parent can call it.
-- Safe to re-run.
-- ============================================================================
create or replace function public.resolve_held(p_check bigint, p_n text, p_verdict text) returns json
language plpgsql security definer set search_path = public as $$
declare
  c record; it jsonb; ch int; ix int; his text; newkey text; chk record; newitems jsonb; e jsonb; rightn int; done int := 0;
begin
  if not is_parent() then raise exception 'only a parent can settle a held answer'; end if;
  if p_verdict not in ('his', 'key') then raise exception 'verdict must be his or key'; end if;
  select * into c from paper_checks where id = p_check;
  if c.id is null then raise exception 'no such paper check'; end if;
  select x into it from jsonb_array_elements(c.items) x where x->>'n' = p_n limit 1;
  if it is null then raise exception 'no question % on that check', p_n; end if;
  ch := nullif(it->>'chapter', '')::int; ix := nullif(it->>'idx', '')::int;
  if ch is null and c.paper_id is not null then   -- older checks did not keep where the question lives
    select p.chapter, p.idx into ch, ix from problems p where p.paper_id = c.paper_id and p.source_ref ~ ('· Q' || p_n || '$') limit 1;
  end if;
  if ch is null then raise exception 'cannot find question % of that paper in Quest', p_n; end if;
  his := it->>'his';

  if p_verdict = 'his' then
    newkey := answer_meaning(ch, ix, his);
    insert into problem_answers (chapter, idx, answer, answer_key, mark_mode, mark_note, verified)
    values (ch, ix, newkey, newkey, 'auto', 'answer confirmed by a parent ' || to_char(now(), 'DD Mon YYYY'), true)
    on conflict (chapter, idx) do update set answer_key = excluded.answer_key, answer = excluded.answer, mark_mode = 'auto',
      mark_note = excluded.mark_note, verified = true;
  else
    update problem_answers set verified = true, mark_note = 'key confirmed by a parent ' || to_char(now(), 'DD Mon YYYY')
     where chapter = ch and idx = ix;
  end if;

  -- every check holding this question: re-marked against the settled key (the one asked about: by the verdict)
  for chk in select pc.id, pc.items as its, pc.student_id as sid, pc.at as cat, pc.by_parent as bp from paper_checks pc
              where exists (select 1 from jsonb_array_elements(pc.items) y
                             where (nullif(y->>'chapter', '')::int = ch and nullif(y->>'idx', '')::int = ix)
                                or (pc.id = p_check and y->>'n' = p_n)) loop
    newitems := '[]'::jsonb; rightn := 0;
    for e in select value from jsonb_array_elements(chk.its) loop
      if (nullif(e->>'chapter', '')::int = ch and nullif(e->>'idx', '')::int = ix) or (chk.id = p_check and e->>'n' = p_n) then
        e := (e - 'held' - 'held_reason') || jsonb_build_object('chapter', ch, 'idx', ix,
               'right', case when coalesce(e->>'his', '') = '' then null
                             else same_answer_q(ch, ix, e->>'his', (select answer_key from problem_answers where chapter = ch and idx = ix)) end,
               'settled', p_verdict);
        -- his record: this question, once, with the settled result
        if coalesce(e->>'his', '') <> '' and not coalesce(chk.bp, false) then
          delete from attempts where student_id = chk.sid and chapter = ch and idx = ix and mode = 'paper';
          insert into attempts (student_id, chapter, idx, ok, hints, working, xp, mode, answer_given, created_at)
          values (chk.sid, ch, ix, (e->>'right')::boolean, 0, true, 0, 'paper', e->>'his', chk.cat);
        end if;
        done := done + 1;
      end if;
      if (e->>'right')::boolean is true then rightn := rightn + 1; end if;
      newitems := newitems || jsonb_build_array(e);
    end loop;
    update paper_checks set items = newitems, right_ = rightn where id = chk.id;
  end loop;
  return json_build_object('settled', done, 'verdict', p_verdict, 'key', (select answer_key from problem_answers where chapter = ch and idx = ix));
end $$;
revoke execute on function public.resolve_held(bigint, text, text) from anon;
grant execute on function public.resolve_held(bigint, text, text) to authenticated;

-- paper_check_view (as in 200) with why each held answer is held, for a parent
create or replace function public.paper_check_view() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('id', c.id, 'title', coalesce(c.title, 'a paper'), 'total', c.total, 'right', c.right_,
           'paper_total', c.paper_total, 'blank', to_json(c.blank),
           'marked_by', c.marked_by, 'by_parent', c.by_parent, 'at', to_char(c.at at time zone 'Australia/Melbourne', 'DD Mon HH24:MI'),
           'right_ns', (select coalesce(json_agg(i->>'n' order by nullif(regexp_replace(i->>'n', '\D', '', 'g'), '')::int nulls last), '[]'::json)
                          from jsonb_array_elements(c.items) i where (i->>'right')::boolean is true),
           'wrong', (select coalesce(json_agg(json_build_object('n', i->>'n', 'question', left(i->>'question', 160), 'his', i->>'his',
                        'where', w.feedback->>'look_at', 'probe', w.feedback->>'probe', 'slip', w.feedback->>'slip_kind', 'family', w.slip_family,
                        'fix', w.feedback->>'fix', 'check', w.feedback->>'check_question', 'photo', w.id)
                        order by nullif(regexp_replace(i->>'n', '\D', '', 'g'), '')::int nulls last), '[]'::json)
                       from jsonb_array_elements(c.items) i left join working_reviews w on w.id = (i->>'review_id')::bigint
                      where (i->>'right')::boolean is false),
           'unsure', (select count(*) from jsonb_array_elements(c.items) i where i->>'right' is null and coalesce((i->>'held')::boolean, false) = false),
           -- 198: answers held because the marking looked broken — never "wrong", a parent checks the key first
           'held', (select coalesce(json_agg(i->>'n'), '[]'::json) from jsonb_array_elements(c.items) i where coalesce((i->>'held')::boolean, false)),
           -- 200: every question he answered, for the report table — his answer and its result; a parent also gets the
           -- right answer and why (a child is never shown the right answer to a wrong one: he finds it with Ananya)
           'rows', (select coalesce(json_agg(json_build_object(
                        'n', i->>'n', 'his', i->>'his',
                        'result', case when coalesce((i->>'held')::boolean, false) then 'held'
                                       when (i->>'right')::boolean is true then 'right'
                                       when (i->>'right')::boolean is false then 'wrong' else 'unread' end,
                        'where', w.feedback->>'look_at', 'slip', w.feedback->>'slip_kind',
                        'why', case when is_parent() then w.feedback->>'fix' end,
                        'held_reason', case when is_parent() then i->>'held_reason' end,   -- 203
                        'key', case when is_parent() and (i->>'right')::boolean is false then
                                 (select pa.answer_key from problems p join problem_answers pa on pa.chapter = p.chapter and pa.idx = p.idx
                                   where p.paper_id = c.paper_id and p.source_ref ~ ('· Q' || (i->>'n') || '$') limit 1) end)
                      order by nullif(regexp_replace(i->>'n', '\D', '', 'g'), '')::int nulls last), '[]'::json)
                       from jsonb_array_elements(c.items) i left join working_reviews w on w.id = (i->>'review_id')::bigint))
         order by c.at desc), '[]'::json)
    from paper_checks c
   where c.student_id = coalesce(viewing_student(), auth.uid())
     and c.id in (select id from paper_checks where student_id = coalesce(viewing_student(), auth.uid()) order by at desc limit 30)
$$;
grant execute on function public.paper_check_view() to authenticated;
