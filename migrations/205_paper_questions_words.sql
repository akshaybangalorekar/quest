-- ============================================================================
-- 205 · Ananya has the questions (23 Dec). His Numerical Reasoning Practice Test 1 checks kept only "Question 11"
--   for each question (the first upload of the paper was deleted, the second was read only in part), so in the
--   practice round she asked him for a photo of a paper he had already sent, and showed a grid as text.
--   1. paper_check_view: the question's words up to 700 characters (a grid comes as table rows), and where / slip /
--      why taken from the paper item itself when there is no photo review behind it.
--   2. his checks of this paper: every question's words (grids as rows | 6 | * | 12 |), and for Q11 and Q19 where to
--      look, the kind of slip, and why (the why and the right letter are shown to a parent only).
--   His answers and marks are not touched (18 of 20, as 204 set them). Safe to re-run.
-- ============================================================================
create or replace function public.paper_check_view() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('id', c.id, 'title', coalesce(c.title, 'a paper'), 'total', c.total, 'right', c.right_,
           'paper_total', c.paper_total, 'blank', to_json(c.blank),
           'marked_by', c.marked_by, 'by_parent', c.by_parent, 'at', to_char(c.at at time zone 'Australia/Melbourne', 'DD Mon HH24:MI'),
           'right_ns', (select coalesce(json_agg(i->>'n' order by nullif(regexp_replace(i->>'n', '\D', '', 'g'), '')::int nulls last), '[]'::json)
                          from jsonb_array_elements(c.items) i where (i->>'right')::boolean is true),
           'wrong', (select coalesce(json_agg(json_build_object('n', i->>'n', 'question', left(i->>'question', 700), 'his', i->>'his',
                        'where', coalesce(w.feedback->>'look_at', i->>'where'), 'probe', w.feedback->>'probe', 'slip', coalesce(w.feedback->>'slip_kind', i->>'slip'), 'family', w.slip_family,
                        'fix', coalesce(w.feedback->>'fix', i->>'fix'), 'check', w.feedback->>'check_question', 'photo', w.id)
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
                        'where', coalesce(w.feedback->>'look_at', i->>'where'), 'slip', coalesce(w.feedback->>'slip_kind', i->>'slip'),
                        'why', case when is_parent() then coalesce(w.feedback->>'fix', i->>'fix') end,
                        'held_reason', case when is_parent() then i->>'held_reason' end,   -- 203
                        'key', case when is_parent() and (i->>'right')::boolean is false then
                                 (select pa.answer_key from problems p join problem_answers pa on pa.chapter = p.chapter and pa.idx = p.idx
                                   where p.paper_id = c.paper_id and p.source_ref ~ ('· Q' || (i->>'n') || '$') limit 1) end,
                        'key_letter', case when is_parent() and (i->>'right')::boolean is false then i->>'key' end)
                      order by nullif(regexp_replace(i->>'n', '\D', '', 'g'), '')::int nulls last), '[]'::json)
                       from jsonb_array_elements(c.items) i left join working_reviews w on w.id = (i->>'review_id')::bigint))
         order by c.at desc), '[]'::json)
    from paper_checks c
   where c.student_id = coalesce(viewing_student(), auth.uid())
     and c.id in (select id from paper_checks where student_id = coalesce(viewing_student(), auth.uid()) order by at desc limit 30)
$$;
grant execute on function public.paper_check_view() to authenticated;

do $$
declare newitems jsonb := jsonb_build_array(
    jsonb_build_object('n', '1', 'his', 'A', 'right', true, 'question', 'Find the missing number in this series: 1, 1000, 2, 2000, 3, 3000, 4, ?   A 4000  B 5  C 3004  D 4004  E 4400', 'key', 'A'),
    jsonb_build_object('n', '2', 'his', 'D', 'right', true, 'question', 'Find the missing number in this series: ?, 6, 7, 8, 9   A 3  B 8  C 2  D 5  E 0', 'key', 'D'),
    jsonb_build_object('n', '3', 'his', 'A', 'right', true, 'question', 'Find the missing number in this series: 8, 11, 15, 20, 26, ?   A 33  B 34  C 35  D 36  E 37', 'key', 'A'),
    jsonb_build_object('n', '4', 'his', 'D', 'right', true, 'question', 'Find the missing number in this series: 20, 1, ?, 2, 40, 3, 50, 4, 60   A 10  B 3  C 50  D 30  E 80', 'key', 'D'),
    jsonb_build_object('n', '5', 'his', 'C', 'right', true, 'question', 'Find the missing number in this series: 1, 3, 9, 27, ?   A 38  B 15  C 81  D 18  E 90', 'key', 'C'),
    jsonb_build_object('n', '6', 'his', 'B', 'right', true, 'question', 'Find the missing number in this series: 4, 8, 16, 20, 28, 32, ?   A 48  B 40  C 45  D 47  E 49', 'key', 'B'),
    jsonb_build_object('n', '7', 'his', 'C', 'right', true, 'question', 'Find the missing number in this series: 2, 4, 8, 16, ?   A 24  B 30  C 32  D 36  E 42', 'key', 'C'),
    jsonb_build_object('n', '8', 'his', 'C', 'right', true, 'question', 'Number matrix: the numbers in the grid go together in a certain way. Which number should be in the square marked by the question mark?
| 2 | 3 | 4 |
| 4 | 5 | ? |
| 6 | 7 | 8 |
A 4  B 5  C 6  D 7  E 8', 'key', 'C'),
    jsonb_build_object('n', '9', 'his', 'B', 'right', true, 'question', 'Number matrix: the numbers in the grid go together in a certain way. The * hides a number. Which number should be in the square marked by the question mark?
| 20 | ? | 12 |
| 15 | 11 | 7 |
| * | 6 | 2 |
A 15  B 16  C 17  D 18  E 19', 'key', 'B'),
    jsonb_build_object('n', '10', 'his', 'E', 'right', true, 'question', 'Number matrix: the numbers in the grid go together in a certain way. The * hides a number. Which number should be in the square marked by the question mark?
| 13 | 11 | 9 |
| 9 | 7 | 5 |
| 5 | * | ? |
A 2  B 3  C 4  D 0  E 1', 'key', 'E'),
    jsonb_build_object('n', '11', 'his', 'A', 'right', false, 'question', 'Number matrix: the numbers in the grid go together in a certain way. The * hides a number. Which number should be in the square marked by the question mark?
| 6 | * | 12 |
| 9 | 12 | 15 |
| ? | 15 | 18 |
A 9  B 12  C 15  D 18  E 10', 'key', 'B', 'where', 'Check how the numbers change down each column (and across each row) — then the bottom-left square follows the same rule.', 'slip', 'pattern in a grid', 'fix', 'Down each column the numbers go up by 3 (6, 9, ? and 12, 15, 18), and across each row they go up by 3 too: so ? = 9 + 3 = 12 (B). He chose 9 (A) — he copied the number above instead of applying the +3 step.'),
    jsonb_build_object('n', '12', 'his', 'D', 'right', true, 'question', 'Number matrix: which number should be in the square marked by the question mark?
| ? | 18 | 21 |
| 10 | 13 | 16 |
| 5 | 8 | 11 |
A 20  B 16  C 17  D 15  E 13', 'key', 'D'),
    jsonb_build_object('n', '13', 'his', 'A', 'right', true, 'question', 'If Sandy has 13 apples and Missy has 3, how many will Sandy have to give Missy so they have the same amount?   A 5  B 6  C 7  D 4  E 8', 'key', 'A'),
    jsonb_build_object('n', '14', 'his', 'B', 'right', true, 'question', 'A steam train can hold 10 people at one time. If each can only make one trip, how many carriages are needed to take 33 people?   A 3.3  B 4  C 2  D 3  E 5', 'key', 'B'),
    jsonb_build_object('n', '15', 'his', 'B', 'right', true, 'question', 'Albert is twice as tall as Peter who is half Mark''s height. Mark is 100 centimetres tall. How tall is Albert?   A 200 cm  B 100 cm  C 50 cm  D 150 cm  E 175 cm', 'key', 'B'),
    jsonb_build_object('n', '16', 'his', 'B', 'right', true, 'question', 'Paper planes cost $4. How many paper planes can Sally buy with her $13 of pocket money?   A 4  B 3  C 2  D 5  E 6', 'key', 'B'),
    jsonb_build_object('n', '17', 'his', 'B', 'right', true, 'question', 'A dressmaker bought material for $2 per metre. She can make one dress for every metre of material. The dressmaker sells her dresses for $4 each. How much money (not profit) will she take if she sells 10 dresses?   A $20  B $40  C $10  D $2  E none of these', 'key', 'B'),
    jsonb_build_object('n', '18', 'his', 'E', 'right', true, 'question', 'A basketball is twice as big as a netball and a netball is twice as big as a tennis ball. If a beach ball is larger than a basketball but smaller than a cannon ball, which ball is the largest?   A Basketball  B Netball  C Beach ball  D Tennis ball  E Cannon ball', 'key', 'E'),
    jsonb_build_object('n', '19', 'his', 'E', 'right', false, 'question', 'Three shoes weigh the same as two shirts but half the weight of a coat. Which of the following is true?   A Three shoes weigh the same as one coat.  B One coat weighs the same as four shirts.  C Two shirts plus three shoes weigh the same as half a coat.  D Three shoes and two shirts weigh more than one coat.  E One coat weighs the same as 5 shirts.', 'key', 'B', 'where', 'Write it as a balance: 3 shoes = 2 shirts, and 3 shoes = half a coat. So what does a whole coat equal in shirts?', 'slip', 'misread the question', 'fix', '3 shoes = 2 shirts and 3 shoes = ½ coat, so ½ coat = 2 shirts and a whole coat = 4 shirts (B). He chose 5 shirts (E).'),
    jsonb_build_object('n', '20', 'his', 'C', 'right', true, 'question', 'One number multiplied by another gives 18 and both numbers are greater than one. When these two numbers are added together they make an odd number less than 10. What are these two numbers?   A 18, 1  B 9, 2  C 3, 6  D 10, 8  E 2, 8', 'key', 'C'));
  n int := 0;
begin
  update paper_checks set items = newitems, right_ = 18, total = 20
   where title ~* 'numerical.?reasoning.?practice.?test.?1';
  get diagnostics n = row_count;
  raise notice '% paper checks now carry every question''s words (18 of 20 right kept)', n;
end $$;
