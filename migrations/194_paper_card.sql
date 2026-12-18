-- 194 · the paper report card: each wrong question also carries its kind of slip (slip_family), so the card can
--        group them ("stopped one step early: Q4, Q45"). Same as 190 otherwise.
-- (190's header follows)
-- 190 · a paper check shows every question, not just the first wrong one
--   paper_checks.paper_total  how many questions the paper has (a Quest paper), so "41 of 50 done" can be said
--   paper_checks.blank        the paper's question numbers he left blank (not wrong — not done)
--   paper_check_view()        adds paper_total, blank, the numbers he got right, and the wrong ones in question order
-- Safe to re-run.

alter table public.paper_checks add column if not exists paper_total int;
alter table public.paper_checks add column if not exists blank text[] not null default '{}';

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
   where c.student_id = coalesce(viewing_student(), auth.uid()) and c.at > now() - interval '2 days'
$$;
grant execute on function public.paper_check_view() to authenticated;
