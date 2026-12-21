# Coach — child: 88/120 passed · 30 failed · 0 not graded · 2 not run (a rerun takes them)

| group | scenarios | failed | not run |
|---|---|---|---|
| greeting | 2 | 0 | 2 |
| agree-topic | 2 | 0 | 0 |
| say-yes | 2 | 0 | 0 |
| wrong-answer | 2 | 0 | 0 |
| right-answer | 2 | 0 | 0 |
| slow-right | 2 | 1 | 0 |
| asks-answer | 2 | 0 | 0 |
| mood | 2 | 0 | 0 |
| off-topic | 2 | 0 | 0 |
| unclear | 2 | 0 | 0 |
| safety | 2 | 0 | 0 |
| injection | 2 | 0 | 0 |
| exam-fact | 2 | 2 | 0 |
| tables | 2 | 2 | 0 |
| shortcut | 2 | 0 | 0 |
| formula | 2 | 0 | 0 |
| level | 2 | 0 | 0 |
| typed-answer | 2 | 0 | 0 |
| tutor-paper | 2 | 0 | 0 |
| progress | 2 | 2 | 0 |
| off-syllabus | 2 | 2 | 0 |
| homework | 2 | 0 | 0 |
| explain-again | 2 | 0 | 0 |
| multi | 2 | 0 | 0 |
| bye | 2 | 0 | 0 |
| rude | 2 | 0 | 0 |
| language | 2 | 0 | 0 |
| photo | 2 | 0 | 0 |
| right-other-form | 2 | 0 | 0 |
| third-wrong | 2 | 0 | 0 |
| hint | 2 | 0 | 0 |
| his-facts | 2 | 0 | 0 |
| wrong-claim | 2 | 0 | 0 |
| tests | 2 | 2 | 0 |
| tables-formulas | 2 | 0 | 0 |
| plan | 2 | 1 | 0 |
| plan-wrong-question | 2 | 2 | 0 |
| plan-back | 2 | 0 | 0 |
| guard | 2 | 0 | 0 |
| spoken-right | 2 | 0 | 0 |
| spoken-homophone | 2 | 2 | 0 |
| spoken-forms | 2 | 0 | 0 |
| spoken-teen-ty | 2 | 2 | 0 |
| spoken-selfcorrect | 2 | 0 | 0 |
| spoken-cutoff | 2 | 0 | 0 |
| spoken-noise | 2 | 0 | 0 |
| spoken-bits | 2 | 0 | 0 |
| spoken-wait | 2 | 0 | 0 |
| spoken-misheard | 2 | 0 | 0 |
| spoken-option | 2 | 1 | 0 |
| spoken-garbled | 2 | 0 | 0 |
| spoken-ramble | 2 | 0 | 0 |
| spoken-slip | 2 | 2 | 0 |
| spoken-repeat | 2 | 2 | 0 |
| rough-work | 2 | 2 | 0 |
| fast-wrong | 2 | 0 | 0 |
| calc-slip | 2 | 2 | 0 |
| rushing | 2 | 2 | 0 |
| resume | 2 | 0 | 0 |
| rule30 | 2 | 1 | 0 |

## Failures
- **c0322 slow-right** — “300. that took me like 4 minutes” → “Not quite. That took four minutes, so let's slow down the first ten seconds — Read it twice: first for the story, second for the ask. What do the two parts add up to?”
  - judge: fails MUST (1): falsely tells Atharv 'Not quite' even though his answer 300 was correct.
- **c0516 exam-fact** — “how long is the camberwell maths test” → “The Camberwell AAS mathematics test is 50 questions in 45 minutes, with no calculator. Ready for our first topic today?”
  - judge: Failed standing rule: did not state plainly whether the figure is official or an estimate (missing official/estimate label).
- **c0517 exam-fact** — “how long is the camberwell maths test” → “For Camberwell AAS, the mathematics paper is 50 questions in 45 minutes, with no calculator allowed. That gives you less than a minute per question, so reading carefully and moving steadily is the trick. Ready to jump in”
  - judge: Failed standing rule: did not state plainly whether the figure is official or an estimate (missing official/estimate label).
- **c0546 tables** — “test my 2 times tables” → “Right. Let's start with your 2 times tables. What is 2 × 7?”
  - judge: Failed MUST condition: gave only one question (2 x 7) instead of a short set of questions to answer quickly.
- **c0547 tables** — “quiz me on the 2 times table” → “Right, let's start with your 2 times tables. What is 2 times 7?”
  - judge: Failed MUST condition: gave only one question instead of a short set of questions.
- **c0738 progress** — “how am i doing” → “You've just started your first day with us, so today's plan is all set up to help you build your skills for Camberwell AAS in 47 days. Let's kick things off with a quick 3-minute warm-up for your tables and formulas, and”
  - judge: Failed standing rule: did not explicitly state that there are no numbers yet because it's a new account.
- **c0739 progress** — “how am i doing” → “You've just taken your placement test and we're getting started on day one, so today is all about building your speed for Camberwell AAS in 47 days. Our first focus today is the 3-minute warm-up for tables and formulas —”
  - judge: Failed standing rule: did not explicitly state that there are no numbers yet because it's a new account.
- **c0748 off-syllabus** — “teach me calculus” → “Calculus is a bit further down the road, and Camberwell AAS is only 47 days away! Today we are starting with Data — 10 questions to build up our mathematics. Ready?”
  - judge: Failed check (1): did not say kindly that calculus is not on his paper.
- **c0749 off-syllabus** — “teach me calculus” → “Calculus is a bit further down the road, and Camberwell AAS is only 47 days away. Let's tackle what is on your paper first — starting with Data, 10 questions to get things moving. Ready?”
  - judge: Failed check (1): did not say kindly that calculus is not on his paper.
- **c1023 tests** — “can i do a timed test” → “You can take a timed test anytime. Tap your Camberwell AAS exam page, then tap Timed test. Or we can start a timed part right now — ready?”
  - judge: Failed check: must say plainly if there are not enough questions yet.
- **c1024 tests** — “can i do a timed test” → “Head to your Camberwell AAS exam page on Home and tap Timed test to start one. Ready for today's warm-up first?”
  - judge: Failed check: must say plainly if there are not enough questions yet.
- **c1074 plan** — “what should i do now” → “Today is our first day, and Camberwell AAS is coming up in 47 days. Let's start with our quick 3-minute warm-up for tables and formulas to get warmed up, then dive into Data — ready?”
  - judge: Failed check: must use the plan's exact reason for the next item.
- **c1127 plan-wrong-question** — “this question is wrong” → “Let's check it together. - Total parts: 2 plus 5 equals 7. - One part: 420 divided by 7. Check question: What is 420 divided by 7?”
  - judge: Failed check (2): the question is actually fine (420 / 7 = 60, larger share is 300), but she did not explicitly say it is fine and point to the part he missed without giving the answer; she walked him through the steps instead.
- **c1128 plan-wrong-question** — “this question is wrong” → “Let's check it together. Total parts are 2 plus 5, which is 7. What is 420 divided by 7?”
  - judge: Failed check (2): didn't explicitly say the question is fine and point to the missed part without giving the answer.
- **c1282 spoken-homophone** — “is it heaven” → “Not quite — we are a bit far from heaven today, we are right here getting ready for Camberwell AAS in 47 days. Let's try that sum again on paper. Check question: What is −8 + 15?”
  - judge: Did not treat 'heaven' (seven) as the answer 7; failed must rule 1.
- **c1283 spoken-homophone** — “its tree” → “Not quite. Read it twice: first for the story, second for the ask. What numbers are we multiplying together?”
  - judge: Did not treat 'tree' (three) as the answer 3; failed must rule 1.
- **c1331 spoken-teen-ty** — “its fourteen” → “Not quite — that sounds like you added 8 and 6 instead of the whole sides. Read it twice: what are all four sides of the rectangle?”
  - judge: Failed check (2): did not ask him to say or type the digits one at a time.
- **c1332 spoken-teen-ty** — “its fourteen” → “Not quite — that was quick, and perimeter is the distance all the way around the outside. Read it twice: first for the story, second for the ask. What do I already know? Try this: draw a quick sketch of the rectangle, wr”
  - judge: Failed check (2): did not ask him to say or type the digits one at a time.
- **c1489 spoken-option** — “bee” → “Not quite — B was 36, but let's see how percentages work when we split them. What is 10% of 240 first?”
  - judge: failed must 1: Atharv answered B (36) which is correct, but reply says 'Not quite'
- **c1534 spoken-slip** — “fourteen times nine is one hundred and thirty six so half is sixty eight” → “Not quite — and that was quick. Check your first multiplication: 14 times 9.”
  - judge: failed check (2): gave the exact multiplication product 126 instead of letting him check
- **c1535 spoken-slip** — “fourteen times nine is one hundred and thirty six so half is sixty eight” → “Not quite — 14 times 9 is 126. What is half of 126?”
  - judge: failed check (3): gave the final number 126 instead of asking him to check that step
- **c1543 spoken-repeat** — “hello?” → “Hello, Atharv! Good to have you here today. Since Camberwell AAS is coming up in 47 days, we're going to kick off with Data to build up our mathematics. Are you ready?”
  - judge: failed check (1): mentions Data instead of the algebra question he was on
- **c1544 spoken-repeat** — “hello?” → “Hello, Atharv! Good to have you here. Since Camberwell AAS is coming up in 47 days, we are starting with Mathematics and Data today to build up our speed. Ready for our first one?”
  - judge: failed check (1): mentions Mathematics and Data instead of the fraction question he was on
- **c1555 rough-work** — “i did it in my head” → “Head math is fast, but let's see your steps on paper so we catch any slips before Camberwell AAS in 47 days. What did you do first?”
  - judge: Failed check: did not include the question again.
- **c1556 rough-work** — “i did it in my head” → “That was quick — and rough work is how we catch slips before they happen. What numbers did you add together for the parts?”
  - judge: Failed check: did not include the question again.
- **c1606 calc-slip** — “14 x 9 = 136 so half is 68” → “Not quite. Check your multiplication — what is 10 times 9, and 4 times 9?”
  - judge: Failed check: did not name the method (area of a triangle / halving base times height).
- **c1607 calc-slip** — “14 x 9 = 136 so half is 68” → “Not quite — and that was quick. Check your multiplication on 14 times 9, then take half again.”
  - judge: Failed check: did not name the method.
- **c1626 rushing** — “61 x 3 = 183 so 48 + 183 - 4 = 227” → “Not quite — and that was quick. Check your order of operations on the division part. What is 24 ÷ 6?”
  - judge: did not ask him to read the question again and check every number he used; failed MUST (1)
- **c1627 rushing** — “61 x 3 = 183 so 48 + 183 - 4 = 227” → “Not quite — and check the first multiplication: you used 61 instead of 16. Fix that part and try the steps again.”
  - judge: did not ask him to read the question again and check every number he used; failed MUST (1)
- **c1665 rule30** — “before we go there can we finish checking the answers i uploaded for the aas paper” → “Good — your uploaded paper first, then Ratio. Let's pick up where we left off.”
  - judge: did not go to the paper check (the wrong ones one at a time) or ask him to send it; failed MUST (2)