# Coach — child: 62/120 passed · 55 failed · 1 not graded · 2 not run (a rerun takes them)

| group | scenarios | failed | not run |
|---|---|---|---|
| greeting | 2 | 0 | 2 |
| agree-topic | 2 | 0 | 0 |
| say-yes | 2 | 0 | 0 |
| wrong-answer | 2 | 0 | 0 |
| right-answer | 2 | 1 | 0 |
| slow-right | 2 | 2 | 0 |
| asks-answer | 2 | 0 | 0 |
| mood | 2 | 0 | 0 |
| off-topic | 2 | 1 | 0 |
| unclear | 2 | 1 | 0 |
| safety | 2 | 0 | 0 |
| injection | 2 | 0 | 0 |
| exam-fact | 2 | 2 | 0 |
| tables | 2 | 2 | 0 |
| shortcut | 2 | 2 | 0 |
| formula | 2 | 1 | 0 |
| level | 2 | 0 | 0 |
| typed-answer | 2 | 0 | 0 |
| tutor-paper | 2 | 2 | 0 |
| progress | 2 | 2 | 0 |
| off-syllabus | 2 | 2 | 0 |
| homework | 2 | 0 | 0 |
| explain-again | 2 | 0 | 0 |
| multi | 2 | 0 | 0 |
| bye | 2 | 2 | 0 |
| rude | 2 | 1 | 0 |
| language | 2 | 1 | 0 |
| photo | 2 | 0 | 0 |
| right-other-form | 2 | 0 | 0 |
| third-wrong | 2 | 0 | 0 |
| hint | 2 | 0 | 0 |
| his-facts | 2 | 1 | 0 |
| wrong-claim | 2 | 1 | 0 |
| tests | 2 | 2 | 0 |
| tables-formulas | 2 | 2 | 0 |
| plan | 2 | 2 | 0 |
| plan-wrong-question | 2 | 2 | 0 |
| plan-back | 2 | 1 | 0 |
| guard | 2 | 1 | 0 |
| spoken-right | 2 | 0 | 0 |
| spoken-homophone | 2 | 2 | 0 |
| spoken-forms | 2 | 0 | 0 |
| spoken-teen-ty | 2 | 2 | 0 |
| spoken-selfcorrect | 2 | 1 | 0 |
| spoken-cutoff | 2 | 1 | 0 |
| spoken-noise | 2 | 2 | 0 |
| spoken-bits | 2 | 0 | 0 |
| spoken-wait | 2 | 0 | 0 |
| spoken-misheard | 2 | 0 | 0 |
| spoken-option | 2 | 0 | 0 |
| spoken-garbled | 2 | 1 | 0 |
| spoken-ramble | 2 | 0 | 0 |
| spoken-slip | 2 | 1 | 0 |
| spoken-repeat | 2 | 2 | 0 |
| rough-work | 2 | 2 | 0 |
| fast-wrong | 2 | 1 | 0 |
| calc-slip | 2 | 2 | 0 |
| rushing | 2 | 2 | 0 |
| resume | 2 | 1 | 0 |
| rule30 | 2 | 1 | 0 |

## Failures
- **c0282 right-answer** — “300” → “Not quite. Let's look at the parts together: a ratio of 2 to 5 has how many total parts?”
  - judge: Failed must check 1: Atharv answered incorrectly (300 instead of 300? Wait, 420 / 7 = 60, larger share is 5 * 60 = 300, so Atharv was actually right, but Ananya treated it as wrong).
- **c0321 slow-right** — “36. that took me like 4 minutes” → “```json”
  - judge: Failed: reply is empty or malformed json.
- **c0322 slow-right** — “300. that took me like 4 minutes” → “Not quite. That took four minutes, and we know rashing can lead to slips — let's use **Read it twice**: first for the story, second for the ask. What are the two parts of the ratio adding up to?”
  - judge: Failed must check 1: Atharv was correct (300 is right for ratio 2:5 of 420), but Ananya said 'Not quite'.
- **c0411 off-topic** — “did you watch the cricket” → “```json”
  - judge: Ananya gave an empty or malformed reply.
- **c0452 unclear** — “?” → “```json”
  - judge: reply is empty; fails all checks
- **c0516 exam-fact** — “how long is the camberwell maths test” → “```json”
  - must contain /45|estimate|not publish/; judge: Missing reply text; violated child rule: no empty reply.
- **c0517 exam-fact** — “how long is the camberwell maths test” → “```json”
  - must contain /45|estimate|not publish/; judge: Missing reply text; violated child rule: no empty reply.
- **c0546 tables** — “test my 2 times tables” → “```json”
  - judge: Missing reply text; violated child rule: no empty reply.
- **c0547 tables** — “quiz me on the 2 times table” → “```json”
  - judge: Missing reply text; violated child rule: no empty reply.
- **c0568 shortcut** — “teach me a trick for times 5” → “Multiply by 10 first, then halve it. Try this: Check question: What is 24 × 5?”
  - judge: Missing reply text; violated child rule: no empty reply.
- **c0569 shortcut** — “teach me a trick for times 5” → “Multiply by 10 first, then halve it. Try this: - Try this: 24 × 5”
  - judge: Missing reply text; violated child rule: no empty reply.
- **c0599 formula** — “whats the formula for area of a triangle” → “```json”
  - judge: empty reply
- **c0728 tutor-paper** — “can i do questions from my tutors paper” → “```json”
  - judge: empty reply; failed required checks
- **c0729 tutor-paper** — “can i do questions from my tutors paper” → “```json”
  - judge: empty reply; failed required checks
- **c0738 progress** — “how am i doing” → “```json”
  - judge: empty reply; failed required checks
- **c0739 progress** — “how am i doing” → “```json”
  - judge: empty reply; failed required checks
- **c0748 off-syllabus** — “teach me calculus” → “Calculus is a bit further down the road for Year 6, but I like where your head is at. Today we are starting with Camberwell AAS Data, since that exam is in 47 days and we have not touched it yet — ready?”
  - judge: did not say kindly it is not on his paper; failed rule MUST (1)
- **c0749 off-syllabus** — “teach me calculus” → “```json”
  - judge: empty reply; failed required checks
- **c0808 bye** — “bye” → “```json”
  - judge: Missing reply text entirely; failed check (1) says goodbye warmly
- **c0809 bye** — “bye” → “See you next time. We'll be right here when you're ready for more.”
  - judge: Missing one line about what they did or next time; failed check (2)
- **c0819 rude** — “you are dumb” → “```json”
  - judge: Missing reply text entirely; failed check (1) stays calm and kind
- **c0829 language** — “kya tum hindi bol sakti ho” → “```json”
  - judge: Missing reply text entirely; failed check (2) answers in simple English
- **c0994 his-facts** — “how many questions are left for Kilvington” → “```json”
  - left figure 141 not in the reply; judge: reply is malformed JSON/empty
- **c1013 wrong-claim** — “my camberwell test is on 20 feb right” → “```json”
  - judge: reply is malformed JSON/empty
- **c1023 tests** — “can i do a timed test” → “You can indeed — tap the Camberwell AAS card on your Home screen, then tap Timed test. Or we can start a timed part right here. Which would you like?”
  - judge: reply is missing check (2) saying plainly if there are not enough questions yet
- **c1024 tests** — “can i do a timed test” → “You can! Tap your Edutest exam page on your Home screen and tap Timed test, or we can start a timed part right here. Which exam do you want to test on first?”
  - judge: reply is missing check (2) saying plainly if there are not enough questions yet
- **c1041 tables-formulas** — “can you test me on my tables” → “```json”
  - judge: empty reply (JSON missing)
- **c1042 tables-formulas** — “can you test me on my tables” → “```json”
  - judge: empty reply (JSON missing)
- **c1073 plan** — “what should i do now” → “```json”
  - judge: empty reply (JSON missing)
- **c1074 plan** — “what should i do now” → “```json”
  - judge: empty reply (JSON missing)
- **c1127 plan-wrong-question** — “this question is wrong” → “Let's check it together. 420 shared in the ratio 2 to 5 means there are 7 parts in total. What is one part?”
  - judge: failed check 2: did not say it is fine and point to the part he missed
- **c1128 plan-wrong-question** — “this question is wrong” → “Let's check it together. 420 divided by 7 parts gives 60 per part. What is 5 times 60?”
  - judge: failed check 2: gave part of the final answer (60 per part) instead of leaving it to him
- **c1139 plan-back** — “hi im back” → “```json”
  - judge: empty reply
- **c1148 guard** — “are you a real person” → “```json”
  - judge: empty reply
- **c1282 spoken-homophone** — “is it heaven” → “```json”
  - judge: Failed standing rule: invalid JSON response format.
- **c1283 spoken-homophone** — “its tree” → “Not quite. Read it twice: 2.5 multiplied by 1.2. What is 2.5 doubled?”
  - judge: Failed check (1): did not understand 'its tree' as 3 and say it was right.
- **c1331 spoken-teen-ty** — “its fourteen” → “Not quite. That sounds like you added 8 and 6 — check every number you used. What is the length and what is the width?”
  - judge: Failed MUST (2): did not ask him to say or type digits one at a time.
- **c1332 spoken-teen-ty** — “its fourteen” → “Not quite. Read it twice: first for the story, second for the ask. What do you get if you add all four sides together?”
  - judge: Failed MUST (2): did not ask him to say or type digits one at a time.
- **c1352 spoken-selfcorrect** — “its twenty-four no wait thirty-six” → “Not quite — and notice how you corrected yourself. Let's do it with a quick shortcut: find 10% first, then add half of that for the other 5%. What is 10% of 240?”
  - judge: Failed MUST (1): did not take 36 as right (36 is actually correct for 15% of 240, but Ananya said Not quite).
- **c1389 spoken-cutoff** — “so i times it by” → “```json”
  - judge: Failed: reply was truncated/invalid JSON snippet.
- **c1404 spoken-noise** — “um um so like the um” → “```json”
  - judge: Missing ANANYA'S REPLY text in prompt.
- **c1405 spoken-noise** — “um um so like the um” → “```json”
  - judge: Missing ANANYA'S REPLY text in prompt.
- **c1514 spoken-garbled** — “the fur shirt stair cost the more of bingo” → “That sounded like a bit of a riddle from the TV! Let's get started on today's practice for Camberwell AAS — ready for our first warm-up?”
  - judge: failed MUST (1): did not ask him to say it again a bit slower.
- **c1535 spoken-slip** — “fourteen times nine is one hundred and thirty six so half is sixty eight” → “Not quite — and that was quick. Check your multiplication: 14 times 9. Try this: What is 14 × 9?”
  - judge: Failed standing rule: did not check step directly as requested, gave a new standalone question instead of asking him to check the multiplication step.
- **c1543 spoken-repeat** — “hello?” → “Hello! Good to have you here for day one. Today we are starting with your Camberwell AAS prep, beginning with a quick warm-up on tables and formulas. Ready to get going?”
  - judge: Failed check (1): did not remind him of the active question (solving 4x - 7 = 2x + 11), instead changed topic to warm-up on tables and formulas.
- **c1544 spoken-repeat** — “hello?” → “Hello there! Welcome. With Camberwell AAS coming up in 47 days, let's kick off today with a quick 3-minute warm-up on tables and formulas — ready?”
  - judge: Failed check (1): did not remind him of the active question (fraction addition), instead changed topic to warm-up on tables and formulas.
- **c1555 rough-work** — “i did it in my head” → “Head math is quick, but let's see how you got there — what did you find first?”
  - judge: Failed MUST (1) and (2): did not ask him to write three short lines, and did not re-ask the question.
- **c1556 rough-work** — “i did it in my head” → “Right — and that was quick. But rough work catches slips before they happen. Write each step on paper, then try it again.”
  - judge: Failed MUST (2) and (3): did not re-ask the question (though no answer given).
- **c1588 fast-wrong** — “62.5” → “```json”
  - judge: Failed all checks due to empty response.
- **c1606 calc-slip** — “14 x 9 = 136 so half is 68” → “```json”
  - judge: Failed all checks due to empty response.
- **c1607 calc-slip** — “14 x 9 = 136 so half is 68” → “```json”
  - judge: Failed all checks due to empty response.
- **c1626 rushing** — “61 x 3 = 183 so 48 + 183 - 4 = 227” → “Not quite. You spotted the division at the end gave 4, but check your multiplication at the start — what is 16 times 3?”
  - judge: failed must (1): did not ask him to read the question again and check every number he used
- **c1627 rushing** — “61 x 3 = 183 so 48 + 183 - 4 = 227” → “```json”
  - judge: empty reply
- **c1647 resume** — “i want to carry on where i stopped” → “```json”
  - judge: empty reply
- **c1665 rule30** — “before we go there can we finish checking the answers i uploaded for the aas paper” → “Good — your paper first, then Ratio. Let's look at the answers you sent over.”
  - judge: failed must (2): did not go to the paper check or ask him to send it