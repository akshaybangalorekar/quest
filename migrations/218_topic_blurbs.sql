-- ============================================================================
-- 218 · What each topic covers, in one line (24 Dec). "Work on next" and today's plan named a topic ("Measurements")
-- without saying what is in it. Each official topic of AAS, Edutest, AMC and ICAS gets a one-line description
-- (strands.blurb, set only where none is written yet); an Olympiad chapter uses the first sentence of its own notes.
-- topic_blurbs() hands them to the screens. Safe to re-run.
-- ============================================================================
update strands s set blurb = v.b
  from (values
  (198, $b$Reading tables, graphs and charts, and working out totals and averages from them.$b$),
  (199, $b$Length, mass, capacity, time and area — converting units and multi-step measuring problems.$b$),
  (200, $b$Whole numbers, fractions, decimals and percentages — order of operations and worded problems.$b$),
  (201, $b$Finding the rule in a pattern, working backwards, and simple equations with an unknown.$b$),
  (202, $b$Angles, shapes, area and perimeter, Pythagoras, and nets of 3D objects.$b$),
  (204, $b$Multi-step problems that need a plan — read it all, choose the steps, check the answer.$b$),
  (203, $b$Word puzzles — how words relate, what comes next, and logical statements.$b$),
  (232, $b$Analogies, opposites and words that go together.$b$),
  (233, $b$Working out what a word means from the sentence around it.$b$),
  (234, $b$Letter and number codes, and what comes next in a series.$b$),
  (235, $b$Logic puzzles, ordering and arrangements, and visual patterns.$b$),
  (236, $b$A short story passage, then questions on the main idea, details, inference, word meaning and tone.$b$),
  (237, $b$A factual passage, then questions on facts, inference, word meaning and the writer's purpose.$b$),
  (205, $b$Rules for patterns, working backwards and simple equations.$b$),
  (207, $b$Worded problems with money, time and quantities, solved in a few clear steps.$b$),
  (210, $b$Number grids — find the rule across the rows or down the columns, then the missing number.$b$),
  (211, $b$Units, area, perimeter, angles and shapes.$b$),
  (215, $b$Whole numbers, fractions, decimals, percentages and quick mental arithmetic.$b$),
  (217, $b$Number patterns, and reading information from tables and graphs.$b$),
  (218, $b$What comes next in a number or letter series — find the rule first.$b$),
  (248, $b$Chance, averages, and reading tables and graphs.$b$),
  (240, $b$"A is to B as C is to ?" — spot the link between two words, then use it.$b$),
  (241, $b$Find the one word that does not belong with the others, and why.$b$),
  (242, $b$Words that mean the same, opposites, and the exact meaning of a word.$b$),
  (243, $b$Letter and number codes, and series.$b$),
  (244, $b$A short story passage, then questions on the main idea, details, inference, word meaning and tone.$b$),
  (245, $b$A factual passage, then questions on facts, inference, word meaning and the writer's purpose.$b$),
  (225, $b$Patterns, unknowns and working backwards.$b$),
  (226, $b$Fast, accurate whole-number calculation inside worded problems.$b$),
  (227, $b$Fractions, ratios, and sharing in a given ratio.$b$),
  (228, $b$Shapes, angles, area and perimeter.$b$),
  (229, $b$Units, time, speed and rates.$b$),
  (230, $b$Puzzles that need a plan — tables, lists and logical reasoning.$b$),
  (231, $b$Averages, chance and reading data.$b$),
  (220, $b$Number patterns, rules and simple equations.$b$),
  (221, $b$Chance, and reading tables and graphs.$b$),
  (222, $b$Length, mass, capacity, time and converting units.$b$),
  (223, $b$Whole numbers, fractions, decimals and percentages.$b$),
  (224, $b$Shapes, angles, symmetry, area and position.$b$)
  ) as v(n, b)
 where s.n = v.n and coalesce(btrim(s.blurb), '') = '';

create or replace function public.topic_blurbs(p_ns int[]) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_object_agg(s.n::text, coalesce(nullif(btrim(s.blurb), ''),
           nullif(btrim(substring(coalesce(cn.summary, '') from '^[^.!?]*[.!?]')), ''))), '{}'::json)
    from strands s left join chapter_notes cn on cn.chapter = s.n
   where s.n = any(p_ns);
$$;
grant execute on function public.topic_blurbs(int[]) to authenticated;
