-- ============================================================================
-- 200 · The paper report is a table (Pooja, 22 Dec: "a standard output — correct, wrong and unattempted colour-marked,
-- and why each wrong one was wrong"). paper_check_view() now also gives 'rows': every question he answered, with his
-- answer and its result; a parent also gets the right answer and why. Same as 198 otherwise. Safe to re-run.
-- ============================================================================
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
