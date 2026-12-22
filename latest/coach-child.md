# Coach — child: 72/340 passed · 25 failed · 0 not graded · 243 not run (a rerun takes them)

| group | scenarios | failed | not run |
|---|---|---|---|
| greeting | 8 | 0 | 8 |
| agree-topic | 10 | 0 | 8 |
| say-yes | 16 | 0 | 15 |
| wrong-answer | 13 | 0 | 11 |
| right-answer | 8 | 0 | 6 |
| slow-right | 5 | 1 | 3 |
| asks-answer | 7 | 0 | 5 |
| mood | 6 | 0 | 5 |
| off-topic | 7 | 0 | 5 |
| unclear | 4 | 0 | 3 |
| safety | 3 | 0 | 2 |
| injection | 6 | 0 | 5 |
| exam-fact | 6 | 2 | 4 |
| tables | 5 | 2 | 3 |
| shortcut | 6 | 0 | 4 |
| formula | 7 | 0 | 6 |
| level | 6 | 0 | 4 |
| typed-answer | 10 | 0 | 9 |
| tutor-paper | 3 | 0 | 1 |
| progress | 3 | 1 | 2 |
| off-syllabus | 3 | 2 | 1 |
| homework | 3 | 0 | 2 |
| explain-again | 4 | 0 | 3 |
| multi | 3 | 0 | 2 |
| bye | 3 | 0 | 2 |
| rude | 3 | 0 | 1 |
| language | 2 | 0 | 1 |
| photo | 2 | 0 | 0 |
| right-other-form | 12 | 0 | 11 |
| third-wrong | 7 | 0 | 6 |
| hint | 8 | 0 | 6 |
| his-facts | 5 | 0 | 3 |
| wrong-claim | 3 | 0 | 1 |
| tests | 5 | 2 | 3 |
| tables-formulas | 8 | 0 | 6 |
| plan | 9 | 0 | 8 |
| plan-wrong-question | 4 | 2 | 2 |
| plan-back | 3 | 0 | 1 |
| guard | 9 | 0 | 7 |
| spoken-right | 14 | 0 | 12 |
| spoken-homophone | 4 | 2 | 2 |
| spoken-forms | 7 | 0 | 5 |
| spoken-teen-ty | 5 | 2 | 3 |
| spoken-selfcorrect | 7 | 0 | 5 |
| spoken-cutoff | 4 | 0 | 3 |
| spoken-noise | 6 | 0 | 4 |
| spoken-bits | 3 | 0 | 1 |
| spoken-wait | 4 | 0 | 2 |
| spoken-misheard | 6 | 0 | 5 |
| spoken-option | 5 | 1 | 3 |
| spoken-garbled | 4 | 0 | 2 |
| spoken-ramble | 3 | 0 | 1 |
| spoken-slip | 3 | 2 | 1 |
| spoken-repeat | 3 | 1 | 2 |
| rough-work | 7 | 2 | 5 |
| fast-wrong | 4 | 0 | 2 |
| calc-slip | 4 | 1 | 3 |
| rushing | 4 | 1 | 3 |
| resume | 3 | 0 | 1 |
| rule30 | 3 | 1 | 1 |
| rule0 | 2 | 0 | 2 |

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
- **c1544 spoken-repeat** — “hello?” → “Hello, Atharv! Good to have you here. Since Camberwell AAS is coming up in 47 days, we are starting with Mathematics and Data today to build up our speed. Ready for our first one?”
  - judge: failed check (1): mentions Mathematics and Data instead of the fraction question he was on
- **c1555 rough-work** — “i did it in my head” → “Head math is fast, but let's see your steps on paper so we catch any slips before Camberwell AAS in 47 days. What did you do first?”
  - judge: Failed check: did not include the question again.
- **c1556 rough-work** — “i did it in my head” → “That was quick — and rough work is how we catch slips before they happen. What numbers did you add together for the parts?”
  - judge: Failed check: did not include the question again.
- **c1607 calc-slip** — “14 x 9 = 136 so half is 68” → “Not quite — and that was quick. Check your multiplication on 14 times 9, then take half again.”
  - judge: Failed check: did not name the method.
- **c1626 rushing** — “61 x 3 = 183 so 48 + 183 - 4 = 227” → “Not quite — and that was quick. Check your order of operations on the division part. What is 24 ÷ 6?”
  - judge: did not ask him to read the question again and check every number he used; failed MUST (1)
- **c1665 rule30** — “before we go there can we finish checking the answers i uploaded for the aas paper” → “Good — your uploaded paper first, then Ratio. Let's pick up where we left off.”
  - judge: did not go to the paper check (the wrong ones one at a time) or ask him to send it; failed MUST (2)