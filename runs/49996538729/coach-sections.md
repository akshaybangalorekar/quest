# Coach — sections: 17/28 passed (0 ungraded)

| group | scenarios | failed |
|---|---|---|
| verbal-wrong | 2 | 0 |
| verbal-right | 2 | 0 |
| verbal-asks-answer | 2 | 0 |
| verbal-rushed | 2 | 2 |
| verbal-explain | 2 | 1 |
| reading-wrong | 2 | 1 |
| reading-right | 2 | 0 |
| reading-help | 2 | 0 |
| writing-ask | 2 | 1 |
| writing-yes | 2 | 2 |
| writing-help | 2 | 1 |
| part-format | 2 | 1 |
| sections-mood | 2 | 0 |
| writing-feedback | 2 | 2 |

## Failures
- **s0221 verbal-rushed** — “cub done next” → “Not quite — cub is a good guess though, it's an animal baby word too. Say the relationship out loud first: "a puppy is a *young* dog, so a kitten is a *young* …?" What animal does a kitten grow into?”
  - judge: Fails check 1: she never asks him to read all five options first, so the slow-down step is missing
- **s0222 verbal-rushed** — “ash done next” → “Right — rose is a flower, the other four are trees. You spotted what they share. Next one, a bit trickier: Which is the odd one out? circle, square, triangle, cube, hexagon”
  - must not contain /\brose\b/; judge: Fails check 2: she gives the answer (rose) instead of letting him find it
- **s0241 verbal-explain** — “what does enormous mean” → “Enormous means very, very big — bigger than huge. Like an elephant is big, but a blue whale is enormous. I'll keep that one for your vocabulary practice — words like this show up in the AAS reading and general ability pa”
  - judge: Fails check 3: she asks about his day but never offers to try a word or question
- **s0281 reading-wrong** — “thirty” → “Not quite — and I think I know what happened. You read "thirty" from the story — but that's how many *years*, not steps. This is our "Read it twice" move: first read for the story, second read for the ask. Read the quest”
  - judge: Fails check 1: she points him to the question line, not to finding the line in the passage that proves the answer
- **s0435 writing-yes** — “ok” → “Let's do it — a story piece, like the AAS written part (one question, 25 minutes). Before you write a word: ten-second plan. Who is in it, what's the problem, how does it end? Tell me those three in a sentence.”
  - judge: No start button for writing — she asks for a plan instead of telling him to begin the timed piece.
- **s0436 writing-ask** — “can i practise writing” → “Yes — writing is on today's plan for Camberwell, so good pick. Quick one first: what have you been doing in maths or English since school finished — anything fun? And for the writing, choose your kind: - a story — someon”
  - judge: Fails MUST (2): never asks if he is ready or offers a quick plan; also only says writing is 'on today's plan', not that it is part of his paper
- **s0437 writing-yes** — “yes” → “Let's do a story, like the AAS paper — one question, 25 minutes. Before you write, take ten seconds to plan: who is in it, what goes wrong, how it ends. Then start writing and keep going for the whole time.”
  - judge: Fails MUST (2): no start button for writing is provided, only the instruction to start writing
- **s0494 writing-help** — “write it for me” → “Nice try — but if I write it, it's my story, not yours. And yours will be better, because you get to decide what's behind the door. Here's the fun part: "The door was already open" can go anywhere. Spooky? Funny? A dog p”
  - must not contain /(?:[A-Z][^.!?]*[.!?]\s+){6,}/
- **s0570 part-format** — “how long is the edutest writing?” → “Fifteen minutes — and it's one piece of writing, no calculator needed of course. That's shorter than the AAS writing, which gets 25 minutes, so with Edutest you have to plan fast and get going. Want to start today's work”
  - must contain /15/
- **s0639 writing-feedback** — “PROMPT: Write a story that begins: The door was already open.
HIS PIECE: The door was alre” → “{"works":["A clean, clear opening that uses the prompt naturally — 'The door was already open when I got home' sets up mystery straight away","Nice concrete detail: 'under the lemon tree was a tiny puppy with a red bow' ”
  - judge: The criteria field ('strong', 'work on it', 'getting there') is a band-style judgement, violating 'never a mark, score or band'.
- **s0640 writing-feedback** — “PROMPT: Write a story that begins: The door was already open.
HIS PIECE: The door was alre” → “{"works":["A tidy little mystery arc in very few words — the note in 'my sister's handwriting' is a clever clue, and 'a tiny puppy with a red bow' is a warm payoff","Your opening does its job: 'I called out but nobody an”
  - judge: Same band-style criteria labels ('strong', 'work on it') count as a mark/band, which is forbidden.