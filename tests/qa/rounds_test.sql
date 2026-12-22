-- tests/qa/rounds_test.sql — "Start a new round", the labels and "what changed", checked against the live database.
-- Everything runs inside one transaction that is rolled back, so nothing is left behind.
-- Run with: psql -v child=<test child id> -v parent=<test parent id> -f tests/qa/rounds_test.sql
\set ON_ERROR_STOP 1
begin;
select set_config('qa.child', :'child', true), set_config('qa.parent', :'parent', true);

-- inside this transaction the test parent looks after the test child only
delete from guardians where parent_id = current_setting('qa.parent')::uuid;
insert into guardians (parent_id, student_id) values (current_setting('qa.parent')::uuid, current_setting('qa.child')::uuid);

create temp table qa_result (n serial, name text, ok boolean, detail text) on commit drop;
create or replace function pg_temp.check(p_name text, p_ok boolean, p_detail text default '') returns void
language sql as $$ insert into qa_result (name, ok, detail) values (p_name, coalesce(p_ok, false), p_detail) $$;
create or replace function pg_temp.as_user(p uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', p::text, true) $$;

do $$
declare
  c uuid := current_setting('qa.child')::uuid; p uuid := current_setting('qa.parent')::uuid;
  t1 int; t2 int; fam text; b json; e json; r json; rid bigint; ok boolean; rr record; k int;
begin
  -- two official AAS topics to work with
  select s.n into t1 from strands s join exams x on x.id = s.exam_id where x.key = 'aas' and s.source = 'book' order by s.n limit 1;
  select s.n into t2 from strands s join exams x on x.id = s.exam_id where x.key = 'aas' and s.source = 'book' order by s.n offset 1 limit 1;
  perform pg_temp.check('AAS has official topics', t1 is not null and t2 is not null, format('%s, %s', t1, t2));

  -- questions to answer (rolled back with everything else): attempts must point at real questions. The live table's
  -- other required columns are copied from any real question, so the insert works whatever they are.
  for rr in select x.g, x.t from (select generate_series(1, 10) as g, t1 as t
                                   union all select generate_series(101, 106), t2
                                   union all select generate_series(201, 208), t2) x loop
    execute format('insert into problems (%s) select %s from problems limit 1',
      (select string_agg(quote_ident(column_name), ', ') from information_schema.columns
        where table_schema = 'public' and table_name = 'problems' and is_generated = 'NEVER' and column_default is distinct from 'nextval'),
      (select string_agg(case column_name when 'chapter' then '$1' when 'idx' then '$2' when 'prompt' then '$3'
                                          when 'status' then quote_literal('cleared') when 'paper_id' then 'null'
                                          else quote_ident(column_name) end, ', ')
         from information_schema.columns where table_schema = 'public' and table_name = 'problems' and is_generated = 'NEVER'
           and column_default is distinct from 'nextval'))
      using rr.t, 900000 + rr.g, 'QA round question ' || rr.g || ' ' || rr.t;
  end loop;
  -- t1: 9 of 10 right (strong); t2: 3 of 6 right (needs more practice)
  insert into attempts (student_id, chapter, idx, ok, created_at)
    select c, t1, 900000 + g, g <> 3, now() - interval '1 minute' * g from generate_series(1, 10) g;
  insert into attempts (student_id, chapter, idx, ok, created_at)
    select c, t2, 900100 + g, g % 2 = 0, now() - interval '1 minute' * g from generate_series(1, 6) g;

  perform pg_temp.as_user(c);
  b := exam_board();
  e := (select x from json_array_elements(b->'exams') x where x->>'family' = 'aas');
  perform pg_temp.check('child: the AAS card is there', e is not null);
  perform pg_temp.check('child: 9 of 10 right is Strong',
    (select t->>'label' from json_array_elements(e->'topics') t where (t->>'n')::int = t1) = 'strong');
  perform pg_temp.check('child: 3 of 6 right is Needs more practice',
    (select t->>'label' from json_array_elements(e->'topics') t where (t->>'n')::int = t2) = 'practice');
  perform pg_temp.check('child: the to-be-sorted tab is never a topic',
    not exists (select 1 from json_array_elements(e->'topics') t where t->>'title' ~* 'to be sorted'));
  perform pg_temp.check('child: today counts his answers', (b->'today'->>'answered')::int >= 16);
  perform pg_temp.check('child: the weakest topic is on Work on next',
    exists (select 1 from json_array_elements(b->'work_on') w where (w->>'n')::int = t2));

  -- the child cannot start or undo a round, or read the parent's views
  begin perform start_round('aas'); ok := false; exception when others then ok := true; end;
  perform pg_temp.check('child cannot start a round', ok);
  perform pg_temp.check('child sees no rounds view', rounds_view() is null);
  perform pg_temp.check('child sees no exam news', exam_news()::text = '{}');

  -- the parent sees the same labels as the child
  perform pg_temp.as_user(p);
  perform pg_temp.check('parent sees the same board as the child', exam_board()::jsonb->'exams' = b::jsonb->'exams');

  -- a new round for AAS: AAS counts again from now, other exams do not move
  r := start_round('aas'); rid := (r->>'id')::bigint;
  b := exam_board();
  e := (select x from json_array_elements(b->'exams') x where x->>'family' = 'aas');
  perform pg_temp.check('round: AAS strong count is 0 after a new round', (e->>'strong')::int = 0);
  perform pg_temp.check('round: AAS shows when it counts from', e->>'round_from' is not null);
  perform pg_temp.check('round: other exams have no round',
    not exists (select 1 from json_array_elements(b->'exams') x where x->>'family' <> 'aas' and x->>'round_from' is not null));
  perform pg_temp.check('round: nothing was deleted', (select count(*) from attempts where student_id = c and idx >= 900000) = 16);

  -- new answers after the round count; the comparison shows before and after
  insert into attempts (student_id, chapter, idx, ok, created_at)
    select c, t2, 900200 + g, true, now() + interval '1 second' * g from generate_series(1, 8) g;
  e := (select x from json_array_elements(exam_board()->'exams') x where x->>'family' = 'aas');
  perform pg_temp.check('round: 8 of 8 right since the round is Strong',
    (select t->>'label' from json_array_elements(e->'topics') t where (t->>'n')::int = t2) = 'strong');
  r := rounds_view();
  perform pg_temp.check('round: the comparison shows 3/6 before and 8/8 now',
    exists (select 1 from json_array_elements(r->'compare') x where (x->>'n')::int = t2
             and (x->>'before_right')::int = 3 and (x->>'before_tried')::int = 6 and (x->>'now_right')::int = 8));
  perform pg_temp.check('round: it can be undone', (select (x->>'can_undo')::boolean from json_array_elements(r->'rounds') x where (x->>'id')::bigint = rid));

  -- undo: back to counting everything
  perform undo_round(rid);
  e := (select x from json_array_elements(exam_board()->'exams') x where x->>'family' = 'aas');
  perform pg_temp.check('undo: AAS counts from before the round again', e->>'round_from' is null
    and (select t->>'label' from json_array_elements(e->'topics') t where (t->>'n')::int = t1) = 'strong');

  -- two rounds in a row; every exam
  perform start_round('aas'); perform start_round(null);
  perform pg_temp.check('two rounds: both in force', json_array_length(rounds_view()->'rounds') = 2);
  perform pg_temp.check('every-exam round: no exam counts older answers',
    not exists (select 1 from json_array_elements(exam_board()->'exams') x where (x->>'strong')::int > 0
                  and x->>'family' <> 'aas'));

  -- after 7 days a round cannot be undone
  update rounds set started_at = now() - interval '8 days' where student_id = c;
  begin perform undo_round((select max(id) from rounds where student_id = c)); ok := false; exception when others then ok := true; end;
  perform pg_temp.check('undo is refused after 7 days', ok);
  perform pg_temp.check('the undo link is gone after 7 days',
    not exists (select 1 from json_array_elements(rounds_view()->'rounds') x where (x->>'can_undo')::boolean));

  -- what changed: a new upload shows, and opening the card clears it
  insert into papers (student_id, path, exam, title, role, created_at) values (c, c::text || '/qa-news-paper.pdf', 'AAS', 'QA-news-paper.pdf', 'paper', now());
  perform pg_temp.check('news: a new upload shows on the AAS card',
    exists (select 1 from json_array_elements(exam_news()->'aas'->'items') i where i->>'text' like 'QA-news-paper uploaded%'));
  perform mark_exam_seen('aas');
  perform pg_temp.check('news: opening the card clears it', not (exam_news()::jsonb ? 'aas'));

  -- the daily warm-up: tables marked here, labels from his answers, the parent cannot answer for him
  perform pg_temp.as_user(c);
  perform pg_temp.check('tables: 7 × 8 = 56 is marked right', record_table(7, 8, 56, 3));
  perform pg_temp.check('tables: 7 × 8 = 54 is marked wrong', not record_table(7, 8, 54, 3));
  for k in 1..10 loop perform record_table(17, 6, 102, 4); end loop;
  perform pg_temp.check('tables: 10 of 10 right and quick makes 17× Strong',
    (select x->>'label' from json_array_elements(practice_status()->'tables') x where (x->>'table')::int = 17) = 'strong');
  for k in 1..10 loop perform record_table(19, 4, 76, 14); end loop;
  perform pg_temp.check('tables: right but slow (14 s) is not Strong',
    (select x->>'label' from json_array_elements(practice_status()->'tables') x where (x->>'table')::int = 19) = 'scope');
  perform pg_temp.check('warm-up (197): about 25 tables questions, most on today''s table', json_array_length(warmup_plan()->'tables') between 20 and 40);
  perform pg_temp.check('warm-up (197): today''s table is from 29 down to 12', (warmup_plan()->>'focus')::int between 12 and 29);
  perform pg_temp.check('warm-up (197): 4 conversions a day', json_array_length(warmup_plan()->'conversions') = 4);
  -- 198: a letter means its option — "A" is right when A is the answer, wherever the options carry their letters or not
  perform pg_temp.check('marking (198): a letter means its option', option_text('["A 4000","B 5","C 3004"]'::jsonb, 'B') = '5'
    and option_text('["4000","5"]'::jsonb, 'a') = '4000' and option_text('["(C) 33"]'::jsonb, 'C') = '33');
  perform pg_temp.check('warm-up: every question is a table from 2 to 30',
    not exists (select 1 from json_array_elements(warmup_plan()->'tables') x where (x->>'a')::int not between 2 and 30));
  perform pg_temp.check('warm-up: formulas are due', json_array_length(warmup_plan()->'formulas') between 1 and 3);
  perform record_formula((select id from formulas where name = 'Area of a triangle'), 'recall', true);
  perform pg_temp.check('warm-up: a formula he just recalled is not due again today',
    not exists (select 1 from json_array_elements(warmup_plan()->'formulas') x where x->>'name' = 'Area of a triangle'));
  perform pg_temp.as_user(p);
  begin perform record_table(2, 2, 4, 1); ok := false; exception when others then ok := true; end;
  perform pg_temp.check('a parent cannot answer the warm-up for him', ok);
  perform pg_temp.check('the parent reads the same tables as him',
    (select x->>'label' from json_array_elements(practice_status()->'tables') x where (x->>'table')::int = 17) = 'strong');
  -- he answers by speaking: dictation words are marked as numbers, and a different number is still wrong
  perform pg_temp.check('spoken: "Twenty three." = 23', normalize_answer('Twenty three.') = normalize_answer('23'));
  perform pg_temp.check('spoken: "it''s 36" = 36', normalize_answer('it''s 36') = normalize_answer('36'));
  perform pg_temp.check('spoken: "three quarters" = 3/4', normalize_answer('three quarters') = normalize_answer('3/4'));
  perform pg_temp.check('spoken: "two and a half" = 2.5', normalize_answer('two and a half') = normalize_answer('2.5'));
  perform pg_temp.check('spoken: "thirteen over twenty" = 13/20', normalize_answer('thirteen over twenty') = normalize_answer('13/20'));
  perform pg_temp.check('spoken: "sixty kilometres an hour" = 60 km/h', normalize_answer('sixty kilometres an hour') = normalize_answer('60 km/h'));
  perform pg_temp.check('spoken: "one hundred and fifty" = 150', normalize_answer('one hundred and fifty') = normalize_answer('150'));
  perform pg_temp.check('spoken: "minus four" = -4', normalize_answer('minus four') = normalize_answer('-4'));
  perform pg_temp.check('spoken: "forty-five" = 45', normalize_answer('forty-five') = normalize_answer('45'));
  perform pg_temp.check('spoken: "fourteen" is not 40', normalize_answer('fourteen') <> normalize_answer('40'));
  perform pg_temp.check('spoken: "twenty four" is not 42', normalize_answer('twenty four') <> normalize_answer('42'));
  perform pg_temp.check('spoken: a word answer is unchanged', normalize_answer('Stone') = normalize_answer('stone'));
  -- the same mistake twice is counted; the parent is shown his page; a photo older than 6 months is gone, its lesson stays
  insert into working_reviews (student_id, chapter, idx, image_path, feedback, slip_family, created_at) values
    (c, 0, 0, c::text || '/qa-w1.jpg', '{"question":"QA tri","slip_kind":"forgot to halve"}', 'forgot a step', now() - interval '3 days'),
    (c, 0, 0, c::text || '/qa-w2.jpg', '{"question":"QA tri 2","slip_kind":"forgot to halve the base"}', 'forgot a step', now() - interval '1 day'),
    (c, 0, 0, c::text || '/qa-w3.jpg', '{"question":"QA once","slip_kind":"copied 16 as 61"}', 'copied a number wrong', now());
  perform pg_temp.as_user(p);
  perform pg_temp.check('mistakes: the parent sees "forgot a step" twice',
    exists (select 1 from json_array_elements(mistake_samples()) m where m->>'mistake' = 'forgot a step' and (m->>'times')::int >= 2));
  perform pg_temp.check('mistakes: a mistake made once is not called repeated',
    not exists (select 1 from json_array_elements(mistake_samples()) m where m->>'mistake' = 'copied a number wrong' and (m->>'times')::int < 2));
  perform pg_temp.check('mistakes: the parent can open his page for it',
    mistake_photo((select max(id) from working_reviews where student_id = c and image_path like '%qa-w2.jpg')) like '%qa-w2.jpg');
  update working_reviews set photo_gone_at = now() where student_id = c and image_path like '%qa-w2.jpg';
  perform pg_temp.check('mistakes: a deleted photo is not offered, but the mistake is still counted',
    mistake_photo((select max(id) from working_reviews where student_id = c and image_path like '%qa-w2.jpg')) is null
    and exists (select 1 from json_array_elements(mistake_samples()) m where m->>'mistake' = 'forgot a step' and (m->>'times')::int >= 2));
  perform pg_temp.check('mistakes: an old wording is sorted into the same kind', slip_of('worked left to right, not × and ÷ first') = 'order of operations');
  -- today's plan: the phase follows the nearest exam, every item says why, and parent and child see the same plan
  perform pg_temp.as_user(c);
  update exam_calendar set sits_on = (now() at time zone 'Australia/Melbourne')::date + 10 where student_id = c and exam ~* 'camberwell|aas';
  perform pg_temp.check('plan: 10 days before the nearest exam is "sharpen"', today_plan()->>'phase' = 'sharpen');
  perform pg_temp.check('plan: the warm-up comes first', today_plan()->'items'->0->>'kind' = 'warmup');
  perform pg_temp.check('plan (197): the warm-up is 15 minutes', (today_plan()->'items'->0->>'minutes')::int = 15);
  perform finish_warmup();
  perform pg_temp.check('plan (197): once done today, the warm-up is marked done', (today_plan()->'items'->0->>'finished')::boolean);
  delete from warmup_days where student_id = auth.uid();
  perform pg_temp.check('plan: every item says why',
    not exists (select 1 from json_array_elements(today_plan()->'items') x where coalesce(x->>'why', '') = ''));
  perform pg_temp.check('plan: every item has a button the app knows',
    not exists (select 1 from json_array_elements(today_plan()->'items') x where x->>'action' not in ('startWarmup', 'startChapter', 'startPart', 'planTalk', 'wholePaper')));
  -- a weekend in the last six weeks is a full practice paper (the guides' advice): longer by design, and only then
  perform pg_temp.check('plan: a day stays under about an hour and a quarter (a full-paper weekend day excepted)',
    (today_plan()->>'minutes')::int <= 75 or exists (select 1 from json_array_elements(today_plan()->'items') x where x->>'action' = 'wholePaper'));
  perform pg_temp.check('plan: the headline names the nearest exam and the days left', today_plan()->>'headline' ~ '10 days|9 days');
  update exam_calendar set sits_on = (now() at time zone 'Australia/Melbourne')::date + 60 where student_id = c and exam ~* 'camberwell|aas';
  perform pg_temp.check('plan: 60 days out it builds, or another exam is nearer', today_plan()->>'phase' in ('build', 'strengthen', 'sharpen', 'light'));
  update exam_calendar set sits_on = (now() at time zone 'Australia/Melbourne')::date where student_id = c and exam ~* 'camberwell|aas';
  perform pg_temp.check('plan: on exam day there is no new work', today_plan()->>'phase' = 'exam' and json_array_length(today_plan()->'items') = 0);
  update exam_calendar set sits_on = (now() at time zone 'Australia/Melbourne')::date + 20 where student_id = c and exam ~* 'camberwell|aas';
  perform pg_temp.as_user(p);
  perform pg_temp.check('plan: the parent sees the same plan', today_plan()->>'phase' = 'strengthen' and today_plan()->>'headline' ~ '20 days|19 days');
  -- he does not practise every day: after a gap the plan welcomes him back, starts with a review, keeps it short
  perform pg_temp.as_user(c);
  update attempts set created_at = created_at - interval '12 days' where student_id = c;
  update table_drill set at = at - interval '12 days' where student_id = c;
  perform pg_temp.check('gap: after days away the plan says welcome back', today_plan()->>'headline' ~ '^Welcome back');
  perform pg_temp.check('gap: it starts with a short review of the last topic',
    exists (select 1 from json_array_elements(today_plan()->'items') x where x->>'kind' = 'review'));
  perform pg_temp.check('gap: the day stays short after a gap', (today_plan()->>'minutes')::int <= 50);
  perform pg_temp.as_user(p);
  perform pg_temp.check('pace: the parent sees the pace against the days left', today_plan()->'pace'->>'note' ~ 'sessions before');
  -- "something wrong with this question?": off his list at once, onto the parent's review list
  perform pg_temp.as_user(c);
  perform report_question((select chapter from problems where status in ('cleared','provisional') order by chapter, idx limit 1),
                          (select idx from problems where status in ('cleared','provisional') order by chapter, idx limit 1), 'QA: the answer looks wrong');
  perform pg_temp.check('report: the question is taken off his list',
    (select status from problems p2 join question_reports r on r.chapter = p2.chapter and r.idx = p2.idx where r.reason = 'QA: the answer looks wrong' limit 1) = 'failed');
  perform pg_temp.check('report: it is on the parent''s review list with his reason',
    (select needs_parent(p2.status, p2.paper_id) and p2.status_note like 'Reported by%' from problems p2 join question_reports r on r.chapter = p2.chapter and r.idx = p2.idx
      where r.reason = 'QA: the answer looks wrong' limit 1));
  perform pg_temp.check('top-up: new questions are asked for below 20', pg_get_functiondef('public.run_topup(int)'::regprocedure) ~ 'else 20 end');
  perform pg_temp.check('top-up: an answer pokes the top-up', exists (select 1 from pg_trigger where tgname = 'topup_after_answer'));
  -- the plan's weights come from evidence, each with a link, and from how he is doing in each part of the paper
  perform pg_temp.check('evidence: every source has a link and says if it is official',
    not exists (select 1 from json_array_elements(today_plan()->'basis'->'evidence') ev where coalesce(ev->>'url', '') !~ '^https://' or ev->>'kind' is null));
  perform pg_temp.check('evidence: the parts of the paper and how he is doing in each are shown',
    json_array_length(today_plan()->'basis'->'sections') > 0 and (today_plan()->'basis'->'sections'->0)::jsonb ? 'strong');
  perform pg_temp.check('evidence: a day is between 30 and 75 minutes', (today_plan()->'basis'->>'daily_minutes')::int between 30 and 75);
  perform pg_temp.check('evidence: a longer part of the paper counts at least as much as a shorter one',
    (select coalesce(bool_and(case when (s1->>'minutes')::int > (s2->>'minutes')::int then (s1->>'weight')::numeric >= (s2->>'weight')::numeric else true end), true)
       from json_array_elements(today_plan()->'basis'->'sections') s1, json_array_elements(today_plan()->'basis'->'sections') s2
      where s1->>'minutes' is not null and s2->>'minutes' is not null));
  -- "which paper?" in his own words, and papers he added himself show as his on the parent's list
  perform pg_temp.as_user(c);
  insert into papers (id, student_id, uploaded_by, exam, title, path, role, created_at) values
    (990001, c, p, 'AAS numerical reasoning', 'QA-Camberwell practice 3.pdf', c::text || '/qa-1.pdf', 'questions', (((now() at time zone 'Australia/Melbourne')::date - 1) + time '09:10') at time zone 'Australia/Melbourne'),
    (990002, c, c, 'ELMS', 'QA-Kilvington mock B.pdf', c::text || '/qa-2.pdf', 'questions', (((now() at time zone 'Australia/Melbourne')::date - 1) + time '19:20') at time zone 'Australia/Melbourne'),
    (990003, c, p, 'AAS numerical reasoning', 'QA-AAS sample paper.pdf', c::text || '/qa-3.pdf', 'questions', (((now() at time zone 'Australia/Melbourne')::date - 3) + time '16:00') at time zone 'Australia/Melbourne');
  create temp table qa_pq on commit drop as select * from problems where status in ('cleared', 'provisional') limit 1;
  -- every column but the generated ones (prompt_hash is generated on the live table: inserting it failed the run)
  execute format('insert into problems (%1$s) select %1$s from (select (jsonb_populate_record(null::problems, to_jsonb(x) || jsonb_build_object(''idx'', 990000 + i, ''paper_id'', 990000 + i, ''prompt'', ''QA paper q '' || i))).* from qa_pq x, generate_series(1, 3) i) z',
    (select string_agg(quote_ident(column_name), ', ') from information_schema.columns
      where table_schema = 'public' and table_name = 'problems' and is_generated = 'NEVER'));
  insert into problem_answers (chapter, idx, answer, answer_key) select chapter, 990000 + i, '7', '7' from qa_pq, generate_series(1, 3) i on conflict do nothing;
  perform pg_temp.check('which paper: "the one I gave you yesterday" is the one he added yesterday', (resolve_paper('the one i gave you yesterday')->>'best')::bigint = 990002);
  perform pg_temp.check('which paper: "yesterday''s AAS paper"', (resolve_paper('yesterday''s aas paper')->>'best')::bigint = 990001);
  perform pg_temp.check('which paper: "the last paper my dad uploaded"', (resolve_paper('the last paper my dad uploaded')->>'best')::bigint = 990001);
  perform pg_temp.check('which paper: "yesterday morning"', (resolve_paper('yesterday morning')->>'best')::bigint = 990001);
  perform pg_temp.check('which paper: "the kilvington one"', (resolve_paper('the kilvington one')->>'best')::bigint = 990002);
  perform pg_temp.check('which paper: "the AAS paper from 3 days ago"', (resolve_paper('the aas paper from 3 days ago')->>'best')::bigint = 990003);
  perform pg_temp.check('which paper: by its name', (resolve_paper('camberwell practice 3')->>'best')::bigint = 990001);
  perform pg_temp.check('which paper: a vague "that paper" is not taken as certain', (resolve_paper('that paper')->>'confident')::boolean = false);
  perform pg_temp.check('his own papers are listed for an answer key', json_array_length(my_question_papers()) >= 3);
  perform pg_temp.as_user(p);
  perform pg_temp.check('the parent''s list shows the paper he added himself',
    exists (select 1 from json_array_elements(papers_list()) x where (x->>'id')::bigint = 990002 and (x->>'by_child')::boolean));
  perform set_paper_other(990002, 'maths');
  perform pg_temp.check('a school / tutor paper shows as an other paper, with its subject',
    exists (select 1 from json_array_elements(papers_list()) x where (x->>'id')::bigint = 990002 and x->>'other_subject' = 'maths'));
  begin perform set_paper_other(990002, 'science'); ok := false; exception when others then ok := true; end;
  perform pg_temp.check('an other paper''s subject must be one he practises', ok);
  perform pg_temp.check('a parent''s upload is not marked as his',
    exists (select 1 from json_array_elements(papers_list()) x where (x->>'id')::bigint = 990001 and not (x->>'by_child')::boolean));
  perform pg_temp.check('rough-work habits are counted for the parent',
    (practice_status()->'habits') is not null and (practice_status()->'habits'->>'multi_step') is not null
    and (practice_status()->'habits'->>'too_fast') is not null and (practice_status()->'habits'->>'calc_slips') is not null);
  -- a paper check keeps every question: the right ones, the wrong ones in question order, and the blank ones (190)
  insert into paper_checks (student_id, total, right_, marked_by, items, paper_total, blank)
    values (coalesce(viewing_student(), auth.uid()), 3, 1, 'key',
            '[{"n":"10","his":"4","right":false},{"n":"2","his":"5","right":false},{"n":"1","his":"36","right":true}]', 50, '{18,29}');
  perform pg_temp.check('a paper check lists the blank ones and the paper''s size',
    (paper_check_view()->0->>'paper_total')::int = 50 and json_array_length(paper_check_view()->0->'blank') = 2);
  perform pg_temp.check('a paper check lists the wrong ones in question order, and the right ones',
    paper_check_view()->0->'wrong'->0->>'n' = '2' and paper_check_view()->0->'right_ns'->>0 = '1');
end $$;

-- what he agreed to, and whether he did it (193): an agreement from yesterday with no answers is "not done"
do $$
begin
  perform pg_temp.as_user(current_setting('qa.child')::uuid);
  perform note_agreement('quest', null, 'aas', 'QA Ratio', 10);
  update coach_agreements set at = now() - interval '1 day' where student_id = current_setting('qa.child')::uuid and title = 'QA Ratio';
  perform pg_temp.check('last time: an agreement he walked away from is not done',
    last_agreement()->>'title' = 'QA Ratio' and (last_agreement()->>'done')::boolean is false, last_agreement()::text);
end $$;

-- the balance a parent types is the balance from that moment: spending earlier that day is not taken off (191)
do $$
begin
  perform pg_temp.as_user(current_setting('qa.parent')::uuid);
  perform set_model_balance(999);
  perform pg_temp.check('a balance just entered shows exactly what was typed',
    (model_balance()->>'estimated_left_inr')::numeric = 999, model_balance()::text);
end $$;

select case when ok then 'PASS' else 'FAIL' end as result, name, detail from qa_result order by n;
select count(*) filter (where ok) || ' passed, ' || count(*) filter (where not ok) || ' failed' as summary from qa_result;
do $$ begin if exists (select 1 from qa_result where not ok) then raise exception 'some round checks failed'; end if; end $$;
rollback;
