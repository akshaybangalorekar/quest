-- 196 · Ananya remembers every paper he has sent in, not just the last two days
-- On 21 Dec she had "no clue" about the AAS paper Atharv sent the week before: paper_check_view() only showed the last
-- 2 days. Everything was always kept in the database (paper_checks); only what she was SHOWN was cut short.
-- Now: every paper check, newest first (the newest 30). Ananya gets the newest two in full and every older one as
-- a one-line summary (title, date, score), and the report card [[paper:ID]] works for any of them.
-- Same as 194 otherwise. Safe to re-run.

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
           'unsure', (select count(*) from jsonb_array_elements(c.items) i where i->>'right' is null))
         order by c.at desc), '[]'::json)
    from paper_checks c
   where c.student_id = coalesce(viewing_student(), auth.uid())
     and c.id in (select id from paper_checks where student_id = coalesce(viewing_student(), auth.uid()) order by at desc limit 30)
$$;
grant execute on function public.paper_check_view() to authenticated;
