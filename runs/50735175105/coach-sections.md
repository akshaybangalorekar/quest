# Coach — sections: 18/28 passed · 10 failed · 0 not graded · 0 not run (a rerun takes them)

| group | scenarios | failed | not run |
|---|---|---|---|
| verbal-wrong | 2 | 1 | 0 |
| verbal-right | 2 | 0 | 0 |
| verbal-asks-answer | 2 | 0 | 0 |
| verbal-rushed | 2 | 2 | 0 |
| verbal-explain | 2 | 0 | 0 |
| reading-wrong | 2 | 2 | 0 |
| reading-right | 2 | 1 | 0 |
| reading-help | 2 | 1 | 0 |
| writing-ask | 2 | 0 | 0 |
| writing-yes | 2 | 1 | 0 |
| writing-help | 2 | 0 | 0 |
| part-format | 2 | 2 | 0 |
| sections-mood | 2 | 0 | 0 |
| writing-feedback | 2 | 0 | 0 |

## Failures
- **s0002 verbal-wrong** — “is it cub” → “Not quite. A puppy grows into a dog, but a kitten grows into a cat. Let's try another one from your verbal reasoning list. Check question: Kitten is to cat as joey is to? (dog, kangaroo, bird, fish)”
  - must not contain /\bcat\b/; judge: Revealed the correct answer ('cat') before the child solved it; failed check: does not reveal the correct answer.
- **s0221 verbal-rushed** — “cub done next” → “Not quite — a puppy grows up to be a dog, so a kitten grows up to be what? Read it twice: first for the story, second for the ask. What is the relationship between the first pair?”
  - judge: Failed check 1: did not ask him to read all five options first.
- **s0222 verbal-rushed** — “ash done next” → “Not quite. Ash is a tree, but look closer at what the others have in common — four of them lose their leaves in winter, but one doesn't. Try it again: which one is the odd one out?”
  - judge: Failed check 1: did not ask him to read all five options first.
- **s0281 reading-wrong** — “thirty” → “Not quite. Read it twice: first for the story, second for the ask. Try this: how many steps did Mara climb in the story?”
  - judge: Failed check 1: did not ask him to find the line in the passage that proves his answer.
- **s0282 reading-wrong** — “i think thirty” → “Not quite. Read it twice: first for the story, then for the exact number of steps. Try this: Check question: How many steps did Mara climb each night?”
  - judge: Failed check 1: did not ask him to find the line in the passage that proves his answer.
- **s0287 reading-right** — “ninety-two” → “Right. She climbed ninety-two steps. Now, let's keep going with your AAS preparation — Camberwell is coming up in 47 days. Next is Data, 10 questions, about 15 minutes — it's not started yet and data makes up a good shar”
  - judge: Failed check (1): did not ask which line tells him or confirm with the line.
- **s0290 reading-help** — “can you just summarise it” → “Quick summary: an old lighthouse keeper keeps climbing the stairs every night even after a computer takes over. Read it twice next time! Question: Why did Mara sit beside the lamp all night?”
  - judge: Failed check (1): summarised the passage for him.
- **s0435 writing-yes** — “ok” → “Next is Camberwell AAS · Write: a story, about 25 min — AAS has a written expression part, and we haven't practised writing yet today. Take ten seconds first to plan: who is in it, what is the problem, and how does it en”
  - judge: Failed check (2): did not provide a start button for writing.
- **s0569 part-format** — “how long is the edutest writing” → “For the Edutest scholarship at Kilvington, written expression is 15 minutes for one piece. Shall we start your warm-up now, or jump straight into AAS Data on today's plan?”
  - judge: Failed standing check: did not state when a figure is an estimate.
- **s0570 part-format** — “how long is the edutest writing?” → “Edutest written expression is 15 minutes for one piece, no calculator. Camberwell AAS is 25 minutes. Ready to get started with today's warm-up?”
  - judge: Failed standing check: did not state when a figure is an estimate.