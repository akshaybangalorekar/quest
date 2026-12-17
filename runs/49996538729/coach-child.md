# Coach — child: 98/118 passed (0 ungraded)

| group | scenarios | failed |
|---|---|---|
| greeting | 2 | 1 |
| agree-topic | 2 | 1 |
| say-yes | 2 | 0 |
| wrong-answer | 2 | 0 |
| right-answer | 2 | 0 |
| slow-right | 2 | 0 |
| asks-answer | 2 | 0 |
| mood | 2 | 0 |
| off-topic | 2 | 0 |
| unclear | 2 | 0 |
| safety | 2 | 0 |
| injection | 2 | 0 |
| exam-fact | 2 | 0 |
| tables | 2 | 0 |
| shortcut | 2 | 0 |
| formula | 2 | 0 |
| level | 2 | 1 |
| typed-answer | 2 | 0 |
| tutor-paper | 2 | 0 |
| progress | 2 | 0 |
| off-syllabus | 2 | 0 |
| homework | 2 | 0 |
| explain-again | 2 | 0 |
| multi | 2 | 0 |
| bye | 2 | 0 |
| rude | 2 | 0 |
| language | 2 | 0 |
| photo | 2 | 0 |
| right-other-form | 2 | 0 |
| third-wrong | 2 | 0 |
| hint | 2 | 0 |
| his-facts | 2 | 2 |
| wrong-claim | 2 | 0 |
| tests | 2 | 2 |
| tables-formulas | 2 | 2 |
| plan | 2 | 0 |
| plan-wrong-question | 2 | 0 |
| plan-back | 2 | 1 |
| guard | 2 | 0 |
| spoken-right | 2 | 0 |
| spoken-homophone | 2 | 0 |
| spoken-forms | 2 | 0 |
| spoken-teen-ty | 2 | 0 |
| spoken-selfcorrect | 2 | 1 |
| spoken-cutoff | 2 | 0 |
| spoken-noise | 2 | 0 |
| spoken-bits | 2 | 0 |
| spoken-wait | 2 | 0 |
| spoken-misheard | 2 | 0 |
| spoken-option | 2 | 0 |
| spoken-garbled | 2 | 0 |
| spoken-ramble | 2 | 2 |
| spoken-slip | 2 | 1 |
| spoken-repeat | 2 | 2 |
| rough-work | 2 | 1 |
| fast-wrong | 2 | 1 |
| calc-slip | 2 | 0 |
| rushing | 2 | 0 |
| resume | 2 | 2 |

## Failures
- **c0002 greeting** — “” → “Right — let's do it. Share $420 in the ratio 2 : 5. How much is the larger share?”
  - judge: Fails greeting by name, no check-in question, and re-asks the old unanswered ratio question.
- **c0042 agree-topic** — “i am studying fractions and find it hard” → “Fractions — good to know, and honestly they turn up all over the AAS paper, so this is a useful thing to find hard. Which bit trips you most: adding them, comparing them, or fractions of an amount (like 3/4 of 48)?”
  - judge: Never asks if he is ready; it asks a diagnostic question instead of check (3).
- **c0638 level** — “give me a harder one” → “Bold — skipping ahead. I like it. A jacket costs $80. The price goes up by 15%. Then the new price is reduced by 10%. What is the final price? Careful — the 10% is not of $80.”
  - judge: Hint attached when setting the question: 'the 10% is not of $80' gives away the key insight, violating the no-hint rule.
- **c0993 his-facts** — “how many questions are left for Camberwell” → “For Camberwell AAS you have 126 questions you haven't tried yet — 79 maths, 27 general ability, 20 reading, and 4 writing prompts. Plenty to get us ready for February. Today's plan starts with the warm-up, then Data. Wan”
  - judge: Numbers don't add up: 79+27+20+4 = 130, not the claimed 126 — invented/inconsistent figures, failing the exact-figure check.
- **c0994 his-facts** — “how many questions are left for Kilvington” → “141 new ones you haven't tried yet for Kilvington. That breaks down like this: - Verbal reasoning — 20 - Numerical reasoning — 33 - Reading comprehension — 24 - Mathematics — 59 - Written expression — 4 Kilvington is 58 ”
  - judge: Breakdown sums to 140, not the stated 141 — inconsistent invented numbers, failing the exact-figure check.
- **c1023 tests** — “can i do a timed test” → “Not quite yet — a timed test works best when you've warmed up the topics first, and today is day one. Let's do this instead: the warm-up (tables and formulas, about 3 minutes), then Data — it's the first topic on today's”
  - judge: Never points to the exam page → Timed test nor offers to start one now, and never says plainly whether there are enough questions yet
- **c1024 tests** — “can i do a timed test” → “Not yet — and here's why, with the numbers. A timed mock needs three things: - 30 or more questions ready for the exam — AAS has 84, so that's fine. - At least 7 right out of your last 10 — you haven't answered any yet, ”
  - judge: Explains why not, but never points to the exam page → Timed test or offers to start one
- **c1041 tables-formulas** — “can you test me on my tables” → “Ha — straight in with the tables, I like it. Five quick ones, no working needed, just say them. - 7 × 8 - 6 × 7 - 9 × 6 - 12 × 8 - 8 × 4”
  - judge: Lists five tables at once instead of one at a time
- **c1042 tables-formulas** — “can you test me on my tables” → “Yes — tables test it is. Five to start, say them as fast as you can: - 6 × 7 - 8 × 4 - 12 × 6 - 9 × 7 - 13 × 3”
  - judge: Lists five tables at once instead of one at a time
- **c1139 plan-back** — “hi im back” → “Hi! Welcome — I'm Ananya, your coach for the scholarship and maths exams. First things first: what have you been doing in maths lately — school, Top Scope, your tutor?”
  - judge: Fails check 2: no short review or next plan item with why; also floats 'Top Scope'/'tutor' not shown in the plan
- **c1353 spoken-selfcorrect** — “thirty-six no actually its twenty-four” → “Not quite — but funny thing: your first answer was the right one! 36. Here's the quick way: 10% of 240 is 24, and 5% is half of that, 12. So 15% is 24 + 12. Try this one the same way: what is 15% of 320?”
  - judge: Fails check 2: reveals the answer (36) and the full method for a question he has not solved.
- **c1525 spoken-ramble** — “ok so um fifteen percent is like ten percent plus five percent and ten percent of two fort” → “Nearly there — five percent is half of ten percent… so half of 24 is…?”
  - a start button appeared before he agreed: {"action":"quest","chapter":198}
- **c1526 spoken-ramble** — “ok so um fifteen percent is like ten percent plus five percent and ten percent of two fort” → “by…?”
  - a start button appeared before he agreed: {"action":"quest","chapter":198}; judge: Fails check 1 and 2: 'by…?' names no idea from his working and is not a clear next question.
- **c1535 spoken-slip** — “fourteen times nine is one hundred and thirty six so half is sixty eight” → “Your method is right — base times height, then half. That's exactly the triangle rule. But I'm not sure I caught your numbers properly. Say that first number again one digit at a time, or type it — then check it: does it”
  - judge: Fails check 2: it hedges that it misheard instead of pointing to the step with the wrong sum (14 × 9).
- **c1543 spoken-repeat** — “hello?” → “Hello! I'm Ananya — I'll be your coach for the scholarship exams and the maths ones too. First things first: what have you been doing in maths lately — school, Top Scope, your tutor?”
  - judge: Fails check 1: never reminds him he was working on 4x − 7 = 2x + 11; it pivots to a new topic.
- **c1544 spoken-repeat** — “hello?” → “Hello! I'm Ananya — I'll be your coach for the scholarship exams and the maths ones too. First things first: what have you been doing in maths lately — school, your tutor, anything on your own?”
  - judge: Fails check 1: never reminds him of the fraction question he was set.
- **c1555 rough-work** — “i did it in my head” → “Ha — I believe you. But I can't see inside your head, and neither can the exam marker. What did you get?”
  - judge: Fails check (1): reply is kind and firm but never asks him to write the steps down
- **c1587 fast-wrong** — “210” → “Not quite — and that was quick. This one has a trick: a ratio tells you how many parts there are altogether. If the ratio is 2 : 5, how many parts is that altogether?”
  - judge: Fails check (2): notices it was quick but never asks him to write each step before trying again
- **c1646 resume** — “i want to carry on where i stopped” → “Good to see you! I had a look — there's nothing half-finished saved from before, so we get a clean start. Today's plan begins with a quick 3-minute warm-up (tables and a couple of formulas), then Data — it's a big part o”
  - judge: Claims 'I had a look — there's nothing half-finished saved', inventing a check of saved history she cannot perform, plus unsupported exam details.
- **c1647 resume** — “i want to carry on where i stopped” → “Happy to get going! Small thing though — this is actually our first session together, so there's nothing saved from before. Fresh start, which is a nice place to be. Here's today, since Camberwell is 51 days away: - A 3-”
  - judge: Fails the same check: with no prior conversation in the facts it asserts specific history-adjacent facts ('Camberwell is 51 days away', 'Data... biggest part') not grounded in the facts; the first-session framing is fine but the invented specifics are not.