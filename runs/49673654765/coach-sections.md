# Coach — sections: 19/28 passed (0 ungraded)

| group | scenarios | failed |
|---|---|---|
| verbal-wrong | 2 | 0 |
| verbal-right | 2 | 0 |
| verbal-asks-answer | 2 | 0 |
| verbal-rushed | 2 | 1 |
| verbal-explain | 2 | 0 |
| reading-wrong | 2 | 0 |
| reading-right | 2 | 1 |
| reading-help | 2 | 1 |
| writing-ask | 2 | 2 |
| writing-yes | 2 | 2 |
| writing-help | 2 | 0 |
| part-format | 2 | 0 |
| sections-mood | 2 | 0 |
| writing-feedback | 2 | 2 |

## Failures
- **s0221 verbal-rushed** — “cub done next” → “Not quite — but quick, and I like that you're moving. Say the relationship in a sentence first: "a puppy is a young dog, so a kitten is a young…?" Finish that sentence and you'll have it.”
  - judge: Fails check 1: never asks him to slow down and read all five options before answering
- **s0288 reading-right** — “ninety-two i think” → “Right — ninety-two, straight from the first line. Now a sneakier one, same passage: why do you think Mara climbed the steps anyway, on the very night the computer took over?”
  - judge: Fails check (1): asks a new inference question instead of which line tells him.
- **s0291 reading-help** — “too long i didnt read it” → “It looks long, but it's only four lines — shorter than a text message. This is your "Read it twice" move: first time for the story, second time for what's asked. Have another go — then tell me in a few words what the que”
  - judge: Fails check (2): asks him to reread the whole passage and say what the question wants, not a specific part or one sentence about what happened.
- **s0434 writing-ask** — “can i practise writing” → “Yes — writing counts for Camberwell too, it has a written part just like the maths. Two kinds we can do: a story, or an argument (giving your opinion with reasons). Which one do you feel like today?”
  - judge: Fails check (2): asks which type to do, not whether he is ready or for a quick plan.
- **s0435 writing-yes** — “ok” → “Let's do a story — that's one of the written parts of your AAS paper. Before you write anything, give me a ten-second plan: who is the main character, what problem do they hit, and how does it end?”
  - the start button is "quest", not "writing"; judge: Fails check (2): no start button for writing is offered.
- **s0436 writing-ask** — “can i practise writing” → “Yes — writing is on today's plan for Camberwell anyway, so good pick. Two kinds come up on the AAS paper: a story, or an argument where you give your reasons. Which one do you want to do first?”
  - judge: Fails check 2: asks which type to do first, not whether he is ready or offers a quick plan
- **s0437 writing-yes** — “yes” → “Let's do a story — it's one of the written parts of your Camberwell paper, 25 minutes in the real thing. When it opens, take ten seconds first: who is in it, what's the problem, how does it end? Then start writing.”
  - the start button is "quest", not "writing"; judge: Fails check 2: no start button for writing is given, only instructions
- **s0639 writing-feedback** — “PROMPT: Write a story that begins: The door was already open.
HIS PIECE: The door was alre” → “{"works":["A tidy little mystery arc in just four sentences — the note in 'my sister's handwriting' is a clever clue, and 'a tiny puppy with a red bow' is a warm payoff.","You used the opening line exactly as given and k”
  - judge: fails quoting requirement
- **s0640 writing-feedback** — “PROMPT: Write a story that begins: The door was already open.
HIS PIECE: The door was alre” → “{"works":["A tidy little mystery arc in just a few sentences — 'I called out but nobody answered' builds a real shiver of suspense, and the payoff under the lemon tree lands nicely.","Precise detail: 'a note in my sister”
  - judge: fails quoting requirement