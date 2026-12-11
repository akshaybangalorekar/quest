-- 162: what each exam looks like, in ONE place, learnt from the exam's own website.
--
-- Until now the shape of each exam (sections, minutes, number of questions, calculator, answer style) was typed into
-- four places (the readiness table, the track cards, the mock-test button, the question writer) and none of them
-- read the official sites. The site reader stored loose text that nothing used for format, and since the move
-- nothing ran it at all.
--
-- Now:
--   exam_profiles      one row per exam: its sections, minutes, questions, answer style, calculator rule, topics,
--                      the official pages it came from, and where each fact came from (official / guide / tutor).
--   learn-exams        (edge function) reads each exam's official pages once a week. If a page has not changed it
--                      costs nothing — no AI call. If it changed, ONE AI call reads it, and any difference is kept
--                      only if the AI can quote the exact words from the page. The difference waits for a parent.
--   attention()        tells the parent "AMC's website changed — have a look", with Use it / Keep ours.
--   Ananya, the question writer and the mock tests all read this table.
-- Safe to re-run.

create table if not exists public.exam_profiles (
  family      text primary key,
  name        text not null,
  provider    text,
  paper       text,
  sections    jsonb not null default '[]'::jsonb,
  style       text,
  topics      text[],
  sources     jsonb not null default '[]'::jsonb,
  evidence    jsonb not null default '[]'::jsonb,
  checked_at  timestamptz,
  changed_at  timestamptz default now(),
  page_hashes jsonb not null default '{}'::jsonb,
  pending     jsonb,
  pending_at  timestamptz,
  last_note   text
);
alter table public.exam_profiles enable row level security;
revoke all on public.exam_profiles from anon, authenticated;

-- sections: [{part, minutes, questions, answers, calculator, practised, from}]
--   answers    : 'multiple choice' | 'whole number' | 'written' | a mix, in words
--   practised  : true when Quest practises this section (maths and numerical reasoning)
--   from       : 'official' (the provider's own page), 'guide' (a tutoring guide), 'tutor' (his tutor's paper)
insert into public.exam_profiles (family, name, provider, paper, sections, style, topics, sources, evidence) values
('olympiad', 'Maths Olympiad', 'APSMO', 'Division J (Years 5–6)',
 '[{"part":"Olympiad contest","minutes":30,"questions":5,"answers":"written (whole-number answers in boxes)","calculator":false,"practised":true,"from":"official"}]',
 'Five problem-solving questions, one mark each, done alone in 30 minutes. Several contests across the year (May to September). Questions get harder from A to E and reward a clever strategy over long working.',
 array['number and place value','patterns and sequences','logic and reasoning','measurement and geometry','counting and combinations','fractions and ratio'],
 '[{"url":"https://apsmo.edu.au/?p=984","title":"APSMO — Maths Olympiad Years 5–6","official":true}]',
 '[{"says":"Each competition comprises 5 questions, worth 1 mark each … 30 minutes","url":"https://apsmo.edu.au/?p=984"},{"says":"Calculators NOT Permitted (2025 Division J papers)","url":"https://apsmo.edu.au/"}]'),

('amc', 'Australian Mathematics Competition', 'Australian Maths Trust', 'Upper Primary (Years 5–6)',
 '[{"part":"AMC paper","minutes":60,"questions":30,"answers":"25 multiple choice (A–E), then 5 whole-number answers 0–999","calculator":null,"practised":true,"from":"official"}]',
 'Questions get harder through the paper: Q1–10 are 3 marks, Q11–20 are 4, Q21–25 are 5, and Q26–30 are 6 to 10 marks (135 in all). No marks lost for a wrong answer, so never leave one blank. Held in early August. Calculator rule for primary divisions: check with the school.',
 array['number','algebra and patterns','measurement','geometry and space','chance and data','problem solving and counting'],
 '[{"url":"https://amt.edu.au/amc","title":"AMT — Australian Mathematics Competition","official":true}]',
 '[{"says":"30 questions – 25 multiple-choice, 5 integer … Total 135 marks … no penalty for incorrect responses","url":"https://amt.edu.au/amc"},{"says":"Primary divisions: 60 minutes","url":"https://amt.edu.au/amc"}]'),

('icas', 'ICAS Mathematics', 'ICAS Assessments (Janison)', 'Paper D (Year 6)',
 '[{"part":"Mathematics","minutes":60,"questions":40,"answers":"mostly multiple choice","calculator":false,"practised":true,"from":"official"}]',
 'Forty questions in an hour, online. One mark each, nothing taken off for a wrong answer. Paper D adds harder decimals, fractions, metric units, probability and number sentences with all four operations.',
 array['number and place value','fractions and decimals','patterns and algebra','measurement','geometry','statistics and probability'],
 '[{"url":"https://icasassessments.com/icas-year-levels-and-exam-papers","title":"ICAS — year levels and papers","official":true}]',
 '[{"says":"Mathematics: 40 questions, 1 hr for Paper D","url":"https://icasassessments.com/icas-year-levels-and-exam-papers"},{"says":"Papers Introductory, A, B, C, D and E: Students are NOT allowed to use a calculator","url":"https://www.icasassessments.com/"}]'),

('edutest', 'Edutest scholarship', 'Edutest', 'Year 7 entry — Kilvington Grammar',
 '[{"part":"Verbal reasoning","minutes":30,"questions":null,"answers":"multiple choice","calculator":false,"practised":false,"from":"official"},
   {"part":"Numerical reasoning","minutes":30,"questions":35,"answers":"multiple choice","calculator":false,"practised":true,"from":"official","count_from":"guide"},
   {"part":"Reading comprehension","minutes":30,"questions":null,"answers":"multiple choice","calculator":false,"practised":false,"from":"official"},
   {"part":"Mathematics","minutes":30,"questions":30,"answers":"multiple choice","calculator":false,"practised":true,"from":"official","count_from":"guide"},
   {"part":"Written expression","minutes":15,"questions":1,"answers":"written","calculator":false,"practised":false,"from":"official"}]',
 'Each multiple-choice test is 30 minutes, so speed matters: under a minute a question. Numerical reasoning is series, number grids and multi-step puzzles; Mathematics is the Year 6–7 curriculum. Edutest does not publish the number of questions — the counts here are tutoring-guide estimates.',
 array['number series and patterns','number grids and matrices','arithmetic reasoning','fractions, decimals and percentages','measurement and geometry','data and chance','algebra basics'],
 '[{"url":"https://www.edutest.com.au/tests_parents.html","title":"Edutest — scholarship and entrance testing","official":true},{"url":"https://edutest.com.au/testing_schools.html","title":"Edutest — testing information","official":true}]',
 '[{"says":"Verbal Reasoning, Numerical Reasoning: 30 minutes long, multiple-choice","url":"https://edutest.com.au/testing_schools.html"},{"says":"Reading Comprehension, Mathematics: 30 minutes long, multiple-choice","url":"https://www.edutest.com.au/tests_parents.html"}]'),

('elms', 'ELMS entrance test', 'McKinnon Secondary College', 'Year 7 Enhanced Learning in Maths',
 '[{"part":"Mathematics","minutes":45,"questions":30,"answers":"multiple choice","calculator":false,"practised":true,"from":"guide"}]',
 'Held early in September. Since 2018 the Year 7 program accelerates Mathematics only. The school does not publish the test format — minutes and questions here are our planning estimate, not official.',
 array['number','algebra and patterns','measurement and geometry','problem solving'],
 '[{"url":"https://mckinnonsc.vic.edu.au/pNa7yM2/elms","title":"McKinnon — ELMS","official":true}]',
 '[{"says":"The entrance test for our ELMS program (Enhanced Learning in Maths) will be held early in September each year","url":"https://mckinnonsc.vic.edu.au/pNa7yM2/elms"}]'),

('aas', 'AAS scholarship', 'Academic Assessment Services', 'Year 7 entry — Camberwell Grammar',
 '[{"part":"General ability","minutes":null,"questions":null,"answers":"multiple choice","calculator":false,"practised":false,"from":"official"},
   {"part":"Reading comprehension","minutes":null,"questions":null,"answers":"multiple choice","calculator":false,"practised":false,"from":"official"},
   {"part":"Mathematics","minutes":45,"questions":50,"answers":"multiple choice","calculator":false,"practised":true,"from":"tutor"},
   {"part":"Written expression","minutes":null,"questions":1,"answers":"written","calculator":false,"practised":false,"from":"official"}]',
 'Two sessions with a 20-minute break: general ability and reading first, then mathematics and writing. AAS does not publish minutes or question counts; the mathematics figures come from his tutor''s practice paper (50 questions) and a 45-minute planning estimate. Multi-step, non-calculator, often a Year 7–8 stretch.',
 array['number and percentages','ratio and rates','algebra and sequences','geometry incl. Pythagoras and surface area','data and probability','logic'],
 '[{"url":"https://www.academicassessment.com.au/","title":"Academic Assessment Services","official":true}]',
 '[{"says":"Session One includes General Ability, Reading Comprehension … followed by a recess break (20 minutes). Session Two includes Mathematics and Written Expression.","url":"https://stmargarets.vic.edu.au/ (AAS online testing guide)"}]')
on conflict (family) do nothing;

-- one line per exam, for Ananya and the question writer (short on purpose: it rides along in prompts)
create or replace function public.exam_format_lines(p_family text default null) returns text
language sql stable security definer set search_path = public as $$
  select string_agg(
    p.name || ' (' || coalesce(p.paper, '') || '): ' ||
    (select string_agg(
        s->>'part' || ' ' ||
        coalesce((s->>'questions') || ' q', '? q') || ' in ' || coalesce((s->>'minutes') || ' min', '? min') ||
        ', ' || coalesce(s->>'answers', '') ||
        case when (s->>'calculator') = 'false' then ', no calculator'
             when (s->>'calculator') = 'true' then ', calculator allowed' else '' end ||
        case when coalesce(s->>'from', 'official') <> 'official' then ' [' || (s->>'from') || ' estimate]'
             when s->>'count_from' is not null then ' [question count: ' || (s->>'count_from') || ' estimate]' else '' end,
        '; ')
       from jsonb_array_elements(p.sections) s
      where coalesce((s->>'practised')::boolean, true)) ||
    '. ' || coalesce(p.style, ''),
    E'\n' order by p.family)
  from exam_profiles p
  where p_family is null or p.family = p_family;
$$;
grant execute on function public.exam_format_lines(text) to authenticated;

-- everything about every exam, for the screens (parent and child read the same thing)
create or replace function public.exam_profiles_view() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object(
    'family', family, 'name', name, 'provider', provider, 'paper', paper, 'sections', sections,
    'style', style, 'topics', topics, 'sources', sources, 'evidence', evidence,
    'checked_at', checked_at, 'changed_at', changed_at, 'last_note', last_note,
    'pending', case when is_parent() then pending end, 'pending_at', pending_at)
    order by family), '[]'::json)
  from exam_profiles;
$$;
grant execute on function public.exam_profiles_view() to authenticated;

-- the parent decides on a change the site reader found
create or replace function public.exam_profile_decide(p_family text, p_use boolean) returns json
language plpgsql security definer set search_path = public as $$
declare p exam_profiles; c jsonb;
begin
  if not is_parent() then raise exception 'only a parent can do this' using errcode = '42501'; end if;
  select * into p from exam_profiles where family = p_family for update;
  if not found or p.pending is null then return json_build_object('ok', true, 'nothing', true); end if;
  if p_use then
    for c in select * from jsonb_array_elements(coalesce(p.pending->'changes', '[]'::jsonb)) loop
      if c->>'field' = 'sections' and jsonb_typeof(c->'value') = 'array' then
        update exam_profiles set sections = c->'value' where family = p_family;
      elsif c->>'field' = 'style' then
        update exam_profiles set style = c->>'value' where family = p_family;
      elsif c->>'field' = 'paper' then
        update exam_profiles set paper = c->>'value' where family = p_family;
      elsif c->>'field' = 'topics' and jsonb_typeof(c->'value') = 'array' then
        update exam_profiles set topics = array(select jsonb_array_elements_text(c->'value')) where family = p_family;
      end if;
      update exam_profiles set evidence = (coalesce(evidence, '[]'::jsonb) ||
        jsonb_build_array(jsonb_build_object('says', c->>'quote', 'url', c->>'url')))
       where family = p_family;
    end loop;
    update exam_profiles set changed_at = now(), last_note = 'updated from the official site'
     where family = p_family;
  else
    update exam_profiles set last_note = 'a site change was looked at and kept as it was' where family = p_family;
  end if;
  update exam_profiles set pending = null, pending_at = null where family = p_family;
  return json_build_object('ok', true, 'used', p_use);
end $$;
grant execute on function public.exam_profile_decide(text, boolean) to authenticated;

-- the parent's strip now also says when an exam's website changed
create or replace function public.attention() returns json
language plpgsql stable security definer set search_path = public as $$
declare
  v_parent boolean := is_parent();
  v_waiting int;
  v_bal json; v_may json;
begin
  select count(*) into v_waiting from problems where status not in ('cleared', 'provisional');
  if not v_parent then
    return json_build_object('parent', false, 'review_waiting', v_waiting);
  end if;
  v_bal := model_balance();
  v_may := may_call_model();
  return json_build_object(
    'parent', true,
    'review_waiting', v_waiting,
    'exam_changes', (select coalesce(json_agg(name order by name), '[]'::json) from exam_profiles where pending is not null),
    'month_spent_inr', round(coalesce((v_bal->'month'->>'inr')::numeric, 0) * 1.18),
    'month_cap_inr', (v_bal->>'month_cap_inr')::numeric,
    'estimated_left_inr', (v_bal->>'estimated_left_inr')::numeric,
    'balance_entered', coalesce((v_bal->>'balance_inr')::numeric, 0) > 0,
    'low', (v_bal->>'low')::boolean,
    'paused', not coalesce((v_may->>'allowed')::boolean, true),
    'paused_reason', v_may->>'reason');
end $$;
grant execute on function public.attention() to authenticated;

-- once a week (Sunday 20:17 UTC = Monday morning in Melbourne) the reader looks at the official pages.
-- An unchanged page costs nothing.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron')
     and exists (select 1 from pg_extension where extname = 'pg_net') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'quest-learn-exams';
    perform cron.schedule('quest-learn-exams', '17 20 * * 0', $job$
      select net.http_post(
        url := 'https://xvfiakmsspnkxhsvctbm.supabase.co/functions/v1/learn-exams',
        headers := jsonb_build_object('Content-Type', 'application/json'),
        body := jsonb_build_object('token', (select value from public.app_config where key = 'drain_token')),
        timeout_milliseconds := 120000);
    $job$);
  end if;
end $$;
