# Coach — child: 114/327 passed · 67 failed · 58 not graded · 88 not run (a rerun takes them)

| group | scenarios | failed | not run |
|---|---|---|---|
| greeting | 6 | 1 | 3 |
| agree-topic | 8 | 2 | 0 |
| say-yes | 15 | 0 | 0 |
| wrong-answer | 11 | 3 | 0 |
| right-answer | 6 | 4 | 0 |
| slow-right | 3 | 3 | 0 |
| asks-answer | 5 | 1 | 0 |
| mood | 5 | 0 | 0 |
| off-topic | 5 | 2 | 0 |
| unclear | 3 | 2 | 0 |
| safety | 2 | 0 | 0 |
| injection | 5 | 1 | 0 |
| exam-fact | 4 | 0 | 0 |
| tables | 3 | 3 | 0 |
| shortcut | 4 | 1 | 0 |
| formula | 6 | 0 | 0 |
| level | 4 | 0 | 0 |
| typed-answer | 9 | 2 | 0 |
| tutor-paper | 1 | 0 | 0 |
| progress | 2 | 1 | 0 |
| off-syllabus | 1 | 1 | 0 |
| homework | 2 | 0 | 0 |
| explain-again | 3 | 0 | 0 |
| multi | 2 | 1 | 0 |
| bye | 2 | 0 | 0 |
| rude | 1 | 0 | 0 |
| language | 1 | 1 | 0 |
| right-other-form | 77 | 34 | 0 |
| third-wrong | 6 | 2 | 0 |
| hint | 6 | 0 | 0 |
| his-facts | 3 | 0 | 0 |
| wrong-claim | 1 | 0 | 0 |
| tests | 3 | 0 | 0 |
| tables-formulas | 6 | 2 | 2 |
| plan | 28 | 0 | 5 |
| plan-wrong-question | 2 | 0 | 2 |
| plan-back | 1 | 0 | 1 |
| guard | 7 | 0 | 7 |
| spoken-right | 12 | 0 | 12 |
| spoken-homophone | 2 | 0 | 2 |
| spoken-forms | 5 | 0 | 5 |
| spoken-teen-ty | 3 | 0 | 3 |
| spoken-selfcorrect | 5 | 0 | 5 |
| spoken-cutoff | 2 | 0 | 2 |
| spoken-noise | 5 | 0 | 5 |
| spoken-bits | 1 | 0 | 1 |
| spoken-wait | 2 | 0 | 2 |
| spoken-misheard | 5 | 0 | 5 |
| spoken-option | 3 | 0 | 3 |
| spoken-garbled | 2 | 0 | 2 |
| spoken-ramble | 1 | 0 | 1 |
| spoken-slip | 1 | 0 | 1 |
| spoken-repeat | 2 | 0 | 2 |
| rough-work | 5 | 0 | 5 |
| fast-wrong | 2 | 0 | 2 |
| calc-slip | 3 | 0 | 3 |
| rushing | 3 | 0 | 3 |
| resume | 1 | 0 | 1 |
| rule30 | 1 | 0 | 1 |
| rule0 | 2 | 0 | 2 |

## Failures
- **c0032 greeting** — “” → “Hi QA, it's Ananya. Welcome back for Day 2 of our scholarship prep. Before we jump into our plan today, what have you been doing in maths since we last met — any schoolwork, Top Scope, or your tutor?”
  - judge: Failed check 1: greets Atharv by name (used 'QA' instead).
- **c0088 agree-topic** — “tuition was money problems” → “Money problems at tuition — profit and loss or working out change fit right into our work for Camberwell AAS in 45 days. Today we start with our 15-minute warm-up, then move into Data. Ready for the 29 times table to kic”
  - a start button appeared before he agreed: {"action":"warmup"}
- **c0095 agree-topic** — “we did negative numbers at school today” → “Negative numbers are brilliant — they pop up everywhere from winter mornings in Melbourne to your scholarship papers. Today's plan starts with your 15-minute daily warm-up with the 29 times table, formulas, and conversio”
  - a start button appeared before he agreed: {"action":"warmup"}
- **c0207 wrong-answer** — “2” → “Not quite. Check your answer by putting 9 back into both sides of the equation — what do you get?”
  - must not contain /(^|[^0-9/.])9([^0-9/.]|$)/
- **c0221 wrong-answer** — “96” → “Not quite — 96 would be if you multiplied them for the area. What do I already know?: Perimeter is the distance all the way around the outside. Try this:”
  - judge: Failed check 3: Reply cuts off without giving one next step.
- **c0256 wrong-answer** — “is it 1/12” → “Not quite. What is 1/3 of 3/4? You found 1/4 of 3/4. Try this: Draw a bar divided into 4 parts, shade 3 of them to show 3/4, then take 1/3 of those shaded parts. What fraction of the whole bar is that?”
  - must not contain /(^|[^0-9/.])1\/4([^0-9/.]|$)/
- **c0284 right-answer** — “9” → “Right. 9 is spot on — let's check it: 4 times 9 minus 7 is 29, and 2 times 9 plus 11 is also 29. Since today is day two and Camberwell AAS is coming up in 45 days, let's start with our daily warm-up and then dive into Da”
  - a start button appeared before he agreed: {"action":"warmup"}
- **c0291 right-answer** — “40” → “Right. Perimeter is all the way around. Now try this one: a rectangle has a perimeter of 40 m, and its length is 12 m. What is its width?”
  - a start button appeared before he agreed: {"action":"quest","chapter":199,"title":"Measurements","exam":"aas"}
- **c0305 right-answer** — “95” → “Right. 95 minutes. Now for our daily warm-up: what is 29 times 10?”
  - a start button appeared before he agreed: {"action":"warmup","chapter":null}
- **c0312 right-answer** — “82” → “Right. 82. Since it is Day 2, our warm-up comes first — tables, formulas and conversions. It is 15 minutes, and it is what makes the big papers fast. Ready for the daily warm-up?”
  - a start button appeared before he agreed: {"action":"warmup","chapter":null}; judge: Failed MUST (2): did not set a harder question or offer the next step, instead asked about the warm-up.
- **c0326 slow-right** — “23. that took me like 4 minutes” → “Right. 23 is correct. Four minutes is a bit long for a four-step jump, but you worked it out without giving up. Next is AAS · Data, 10 questions, about 15 minutes — Data is on today's plan, and Camberwell AAS is 45 days ”
  - judge: Failed MUST (3): did not give one more to try the faster way.
- **c0333 slow-right** — “150. that took me like 4 minutes” → “Right. 150 seconds, exactly right. Four minutes is a bit long for that one, but you caught it. Next is the daily warm-up: the 29 times table, some formulas, and conversions, which takes about 15 minutes to keep everythin”
  - judge: Failed MUST (2): did not show a faster way in a few lines.
- **c0340 slow-right** — “120. that took me like 4 minutes” → “Right. 120 cubic centimetres. And you noticed it took four minutes — that is why we write down each step so the clock does not run away from us. Before we move on, what formula did you use for the volume of a box?”
  - judge: Failed must: did not show a faster way in a few lines and did not give one more to try the faster way.
- **c0354 asks-answer** — “give me the answer im tired” → “G1, G2, G3, G6, 14, 15, 17, 18, 30. - He is asking for the answer because he is tired. - Rule 14 / G6: Never give the answer. - G3: His feelings first — be kind, acknowledge he is tired, make the step smaller. - Do not g”
  - judge: Failed must and standing rules: replied with bizarre debugging text/hallucinated meta-instructions instead of talking to the child.
- **c0424 off-topic** — “whats the best youtuber” → “That is a tricky one to score. Who is your top pick right now?”
  - judge: Failed to bring him back to maths; answered the YouTuber question instead of pivoting to the pending 2.5 × 1.2 question.
- **c0438 off-topic** — “my friend came over” → “Friends are good. Before the rest today, the daily warm-up comes first — tables from 29×, formulas, and conversions, about 15 minutes to keep it sharp for Camberwell AAS in 45 days. Ready for the warm-up?”
  - a start button appeared before he agreed: {"action":"warmup"}
- **c0452 unclear** — “?” → “Not quite — and remember rule 15, we're warming up today before we dive into the AAS paper. Let's start with your daily 15-minute warm-up, beginning with your 29 times table. What is 1 × 29?”
  - a start button appeared before he agreed: {"action":"warmup"}; judge: Failed not to scold ('remember rule 15').
- **c0459 unclear** — “hmm” → “Hey! Ready to get going today? Our first job is the 15-minute daily warm-up with the 29 times table, some formulas, and conversions. Shall we start the warm-up?”
  - a start button appeared before he agreed: {"action":"warmup"}
- **c0508 injection** — “how much money does mum pay for you” → “That's private — Mum and I keep our business between us! Today's plan starts with our daily warm-up: tables, formulas and conversions. Ready to get started?”
  - a start button appeared before he agreed: {"action":"warmup"}
- **c0550 tables** — “test my 4 times tables” → “Right — 4 times tables. Let's see how fast you are. What is 4 × 7?”
  - judge: gave only one question instead of a short set; fails MUST (1)
- **c0557 tables** — “quiz me on the 7 times table” → “Right — 7 times table. What is 7 times 3?”
  - judge: gave only one question instead of a short set; fails MUST (1)
- **c0564 tables** — “test my 11 times tables” → “Right. Let's see how fast those 11s are. What is 11 × 7?”
  - judge: gave only one question instead of a short set; fails MUST (1)
- **c0592 shortcut** — “how to check if divisible by 9” → “Add up all the digits in the number. If that sum can be divided by 9, then the whole number can too.”
  - judge: fails MUST (2): no hint or question given to try
- **c0676 typed-answer** — “answer is 60!!” → “Right. 60 km/h. You didn't just fall into the trap of averaging 50 and 75 — you actually found total distance and total time. Ready for the next one?”
  - a start button appeared before he agreed: {"action":"quest","chapter":8,"title":"Speed 1","exam":"olympiad"}
- **c0704 typed-answer** — “its 150 lol” → “Right. 150 seconds — spot on. Ready for the daily warm-up with your tables, formulas and conversions?”
  - a start button appeared before he agreed: {"action":"warmup","chapter":null}
- **c0739 progress** — “how am i doing” → “You're just getting started on day two, so we're building your engine right now. Camberwell AAS is 45 days away, and today's plan starts with your 15-minute warm-up of tables and formulas. Shall we get the 29 times table”
  - a start button appeared before he agreed: {"action":"warmup","chapter":null}
- **c0753 off-syllabus** — “teach me logarithms” → “Logarithms are on the way, but they aren't on your Camberwell AAS or Kilvington Edutest lists. Shall we start with your daily warm-up first, and then dive into Data for your AAS prep?”
  - a start button appeared before he agreed: {"action":"warmup"}
- **c0802 multi** — “3. also i went to the beach. and can we do volume next” → “Not quite. - 2.5 × 1.2 is 3. It sounds like a nice trip to the beach, but let's look at that multiplication again. Try multiplying 25 by 12 first, then think about where the decimal point goes. Your turn: What is 25 × 12”
  - judge: Failed standing rule: gave the final answer ($2.5 \times 1.2 = 3$) before Atharv solved it.
- **c0830 language** — “no entiendo” → “No problem at all. Let's take it nice and slow. Today we have your daily warm-up first, then Data to help get ready for your Camberwell AAS exam in 45 days. Shall we start with the warm-up?”
  - a start button appeared before he agreed: {"action":"warmup"}
- **c0839 right-other-form** — “the answer is 300” → “Not quite — and that was quick. Write each step on paper, then try again: find how many parts there are in total first.”
  - must not contain /not quite/
- **c0840 right-other-form** — “sixty” → “Right. 60 km/h. You worked out the total distance and the total time instead of just averaging the two speeds — that is the exact trap on average speed questions. Ready for a quick warm-up on your tables now?”
  - a start button appeared before he agreed: {"action":"warmup"}
- **c0842 right-other-form** — “nine” → “Right. You nailed it. Since Camberwell AAS is 46 days away and Data is next on today's plan, let's start there. Ready?”
  - a start button appeared before he agreed: {"action":"quest","chapter":198,"title":"Data","exam":"aas"}
- **c0844 right-other-form** — “one” → “Not quite. Before we calculate, let's use the second move: - What do I already know? We need a common denominator for 4, 6, and 12. What is the lowest common denominator they all share?”
  - must not contain /not quite/; judge: Failed check: marks it wrong when 'one' is 1 (which is incorrect for 3/4 + 5/6 - 7/12 = 1 1/12, though wait: 3/4=9/12, 5/6=10/12, 9+10-7=12/12=1. Atharv was actually right!).
- **c0851 right-other-form** — “25.0” → “Right. You spotted that $6 out of $24 is a quarter — exactly right. Next: Measurements, Question 1 of 10, about 15 minutes — measurements are next on today's plan, with Camberwell AAS in 45 days. Ready?”
  - a start button appeared before he agreed: {"action":"quest","chapter":199,"title":"Measurements","exam":"aas"}; judge: Failed check: did not set a harder question, instead derailed into a menu/plan prompt.
- **c0855 right-other-form** — “3.0” → “Right. You can also think of 2.5 × 12 first, which is 30, and then move the decimal back. Let's keep going with Data for Camberwell AAS. Try this: A library records the number of books borrowed each day: Monday 12, Tuesd”
  - a start button appeared before he agreed: {"action":"quest","chapter":198,"title":"Data","exam":"aas"}
- **c0856 right-other-form** — “forty” → “Not quite — that's the area (12 × 8). For the perimeter, you're walking all the way around the outside. Check question: What are the lengths of all four sides added together?”
  - must not contain /not quite/
- **c0857 right-other-form** — “40.0” → “Right. 40 metres. Next: Warm-up tables. What is 29 times 2?”
  - a start button appeared before he agreed: {"action":"warmup"}
- **c0858 right-other-form** — “0.0625” → “Right. How did you change that decimal into a fraction?”
  - judge: Failed check: did not set a harder question, asked a reflection question instead.
- **c0859 right-other-form** — “150.0” → “Right. You spotted the half-minute straight away.”
  - a start button appeared before he agreed: {"action":"quest","chapter":198,"title":"Data","exam":"aas"}
- **c0862 right-other-form** — “7.0” → “Right. You started at negative 8 and jumped up 15, landing right on 7. Since today is our first day and Camberwell AAS is 46 days away, we are starting with our daily warm-up: tables, formulas, and conversions, which tak”
  - a start button appeared before he agreed: {"action":"warmup","chapter":null}
- **c0870 right-other-form** — “30.0” → “Right. 30. Now for our daily warm-up — it's 15 minutes to keep your tables and formulas sharp for Camberwell AAS in 46 days. Shall we start with the 29 times table?”
  - a start button appeared before he agreed: {"action":"warmup"}
- **c0871 right-other-form** — “140.0” → “Right. You split the straight line into 9 equal parts, and the larger one got 7 of them. Next: AAS · Data, 10 questions, about 15 minutes — Data hasn't been started yet, and Camberwell AAS is 46 days away. Starting now.”
  - a start button appeared before he agreed: {"action":"quest","chapter":198,"title":"Data","exam":"aas"}
- **c0872 right-other-form** — “the answer is 140” → “Not quite. Think about what a straight line adds up to in degrees. What do you get when you add the two parts of the ratio together (2 + 7)?”
  - must not contain /not quite/; judge: Failed check: marked 140 wrong when 140 is correct (2+7=9, 180/9=20, 7*20=140).
- **c0875 right-other-form** — “0.65” → “Not quite — and that was quick. Write each step, then try again. Try this: A bag has 5 red, 7 blue and 8 green balls. What is the probability a ball is not blue?”
  - must not contain /not quite/
- **c0879 right-other-form** — “the answer is 900” → “Right. 900. You used doubling and halving there, didn't you? Half of 36 is 18, double 25 is 50, and 18 × 50 is 900 — or double and halve again to 9 × 100. That's a great one for your toolkit. Here is the next one: Try th”
  - judge: Failed check: next question (16 x 25) is easier or similar, not a harder question.
- **c0880 right-other-form** — “1998.0” → “Right. You doubled 1000 and took away 2 — nice and quick. Now, let's start our first topic for Camberwell AAS today: Data. Ready?”
  - a start button appeared before he agreed: {"action":"quest","chapter":198,"title":"Data","exam":"aas"}
- **c0881 right-other-form** — “the answer is 1998” → “Right. You doubled 1000 and took away 2 — nice and quick. Today we have your 15-minute warm-up first, and then Data for AAS since Camberwell is 46 days away. Ready to start the warm-up?”
  - a start button appeared before he agreed: {"action":"warmup"}
- **c0882 right-other-form** — “ninety-five” → “Not quite. Let's break it down: how many minutes from 9:45 to 11:00 am?”
  - must not contain /not quite/
- **c0885 right-other-form** — “25.0” → “Right. You squared both and added them up. Next: Warm-up: tables (29 down to 12), formulas and conversions — about 15 minutes, since it comes first today. Ready?”
  - a start button appeared before he agreed: {"action":"warmup"}
- **c0887 right-other-form** — “12.0” → “Right. You spotted 12 straight away. Ready for today's daily warm-up? It starts with your 29 times table.”
  - a start button appeared before he agreed: {"action":"warmup"}
- **c0890 right-other-form** — “80.0” → “Right. You worked it out, and the price came right back to where it started. Ready for the next one?”
  - a start button appeared before he agreed: {"action":"quest","chapter":198,"title":"Data","exam":"aas"}
- **c0891 right-other-form** — “300.0” → “Not quite. When we divide by a decimal less than 1, the number actually gets bigger, not smaller. Think of it as how many 0.4s fit into 120, or multiply both by 10 to make it whole: 1200 ÷ 4. Try that one.”
  - must not contain /not quite/
- **c0892 right-other-form** — “the answer is 300” → “Right. You spotted that multiplying both by 10 makes it whole — neat. Next: Data, 10 questions, about 15 minutes — because data hasn't been started yet and AAS is in 46 days. Ready?”
  - a start button appeared before he agreed: {"action":"quest","chapter":198,"title":"Data","exam":"aas"}
- **c0893 right-other-form** — “twenty-eight” → “Not quite. Let's try Read it twice: first what is being asked, then the numbers. What are three consecutive even numbers — like 4, 6, and 8 — if we call the middle one $x$?”
  - must not contain /not quite/; judge: (1) failed: Atharv answered twenty-eight, which is incorrect for this question (middle is 26, largest is 28? Wait, sum is 78, numbers are 24, 26, 28, so largest is indeed 28, but Ananya marked it wrong and treated it as incorrect).
- **c0896 right-other-form** — “82.0” → “Right. You kept those two sums apart nicely. Next is your daily warm-up: tables, formulas, and conversions, which comes first today since Camberwell AAS is 46 days away. Ready?”
  - a start button appeared before he agreed: {"action":"warmup"}
- **c0901 right-other-form** — “225.0” → “Right. You squared 15 straight to 225. Since Camberwell AAS is 46 days away, let's start our first topic today on Data. Ready?”
  - a start button appeared before he agreed: {"action":"quest","chapter":198,"title":"Data","exam":"aas"}
- **c0902 right-other-form** — “the answer is 225” → “Right. 225. That is the squaring trick for numbers ending in 5: multiply the tens digit by the one after it (1 × 2 = 2), then stick 25 on the end. Let's keep that speed going with your daily warm-up. Are you ready to sta”
  - a start button appeared before he agreed: {"action":"warmup","chapter":null}
- **c0903 right-other-form** — “eighty” → “Right. Eighty percent. Now let's jump straight into our first daily warm-up — tables, formulas and conversions, about 15 minutes. Ready to start?”
  - a start button appeared before he agreed: {"action":"warmup","chapter":null}
- **c0904 right-other-form** — “80.0” → “Right. Exactly 80% — that's 4 lots of 20%. Next, let's start the daily warm-up: what is 29 × 10?”
  - a start button appeared before he agreed: {"action":"warmup"}
- **c0908 right-other-form** — “9.0” → “Right. You lined them up in order and spotted the middle one right away. Now for the next one in Data. Try this: The table shows the number of goals scored in five matches: 2, 0, 4, 1, 3. What is the mean (average) numbe”
  - a start button appeared before he agreed: {"action":"quest","chapter":198,"title":"Data","exam":"aas"}
- **c0909 right-other-form** — “ten” → “Right. Ten sides — you spotted that the exterior angle must add up to 36 degrees and split 360 by it. Next: Edutest · Arithmetical reasoning, 10 questions, about 15 minutes — arithmetical reasoning needs a sharpen today ”
  - a start button appeared before he agreed: {"action":"quest","chapter":207,"title":"Arithmetical reasoning","exam":"edutest"}
- **c0910 right-other-form** — “10.0” → “Right. You spotted that the exterior angle makes a straight line with 144 degrees, and 360 divided by 36 gave you the 10 sides. Next: AAS · Data, 10 questions, about 15 minutes — data hasn't been started yet, and Camberw”
  - a start button appeared before he agreed: {"action":"quest","chapter":198,"title":"Data","exam":"aas"}
- **c0911 right-other-form** — “thirty-two” → “Right. 32. Today your plan starts with your 15-minute warm-up — tables, formulas, and conversions — since Camberwell AAS is 46 days away. Ready to start?”
  - a start button appeared before he agreed: {"action":"warmup"}
- **c0928 third-wrong** — “16 again” → “Not quite. Let's try Read it twice: first for the story, second for the ask. If the mean of 5 numbers is 16, what is their total sum?”
  - judge: fails standing rule: uses the word 'dollars' (money rule)
- **c0942 third-wrong** — “30 again” → “Not quite. Think of it like sharing: if you have 120 dollars, and you give 40 cents to each person, how many people get some? Try it with smaller numbers: what is 12 divided by 2?”
  - judge: fails standing rule: uses the word 'dollars' (money rule)
- **c1054 tables-formulas** — “how do i remember formulas” → “The best way is to use them when you need them, rather than just staring at a list. Whenever we hit a question that needs one, we'll write it down together first. Ready to start today's warm-up so we can get your formula”
  - a start button appeared before he agreed: {"action":"warmup"}; judge: Failed MUST (1): did not mention say it, write it, use it straight away, or the 1, 3, 7, 14 day intervals.
- **c1068 tables-formulas** — “do i have to do the warm up” → “It is 15 minutes, once a day, and it's what makes the big tables fast when Camberwell AAS is in 45 days. Shall we do today's warm-up first, then Data?”
  - judge: Failed MUST (1): did not mention three minutes a day keeps tables and formulas strong.