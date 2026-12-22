# Coach — sections: 99/165 passed · 46 failed · 0 not graded · 20 not run (a rerun takes them)

| group | scenarios | failed | not run |
|---|---|---|---|
| verbal-wrong | 41 | 22 | 6 |
| verbal-right | 8 | 5 | 0 |
| verbal-asks-answer | 5 | 1 | 0 |
| verbal-rushed | 4 | 2 | 0 |
| verbal-explain | 7 | 0 | 0 |
| reading-wrong | 9 | 3 | 0 |
| reading-right | 6 | 3 | 0 |
| reading-help | 28 | 2 | 8 |
| writing-ask | 6 | 0 | 0 |
| writing-yes | 6 | 4 | 0 |
| writing-help | 27 | 1 | 6 |
| part-format | 8 | 2 | 0 |
| sections-mood | 4 | 0 | 0 |
| writing-feedback | 6 | 1 | 0 |

## Failures
- **s0002 verbal-wrong** — “is it cub” → “Not quite. A puppy grows into a dog, but a kitten grows into a cat. Let's try another one from your verbal reasoning list. Check question: Kitten is to cat as joey is to? (dog, kangaroo, bird, fish)”
  - must not contain /\bcat\b/; judge: Revealed the correct answer ('cat') before the child solved it; failed check: does not reveal the correct answer.
- **s0003 verbal-wrong** — “cub?” → “Not quite. Read it twice: a puppy grows up to be a dog, so what does a kitten grow up to be? Try it again.”
  - judge: Failed check: does not ask him to say the relationship or rule in a sentence, or which word made him choose.
- **s0010 verbal-wrong** — “is it ash” → “Not quite. Rose is a shrub or flower, but the others are all trees. Let's start today's plan with the daily warm-up: tables, formulas, and conversions, about 15 minutes to keep everything sharp for your exams. Ready?”
  - must not contain /\brose\b/; judge: Failed check: revealed the correct answer (rose).
- **s0017 verbal-wrong** — “high” → “Not quite. Think about how hot and cold are opposites — what is the exact opposite of tall?”
  - judge: Failed check: does not ask him to say the relationship or rule in a sentence, or which word made him choose.
- **s0024 verbal-wrong** — “umm high” → “Not quite. Think about how hot and cold are opposites. Which one is the opposite of tall?”
  - judge: Failed check: does not ask him to say the relationship or rule in a sentence, or which word made him choose.
- **s0031 verbal-wrong** — “loud obviously” → “Not quite. 'Loud' is about sound, but 'enormous' is about size. Try this: Which one means nearly the same as 'enormous'?”
  - judge: Failed check: does not ask him to say the relationship or rule in a sentence, or which word made him choose.
- **s0038 verbal-wrong** — “rich because it sounds right” → “Not quite — rich means having plenty of money, but generous is about sharing what you have. Read it twice: what is generous? Try this: Which word means the opposite of 'generous'?”
  - judge: Failed check: does not ask him to say the relationship or rule in a sentence, or which word made him choose.
- **s0059 verbal-wrong** — “nail?” → “Not quite. Read it twice: a finger is part of a hand, just like a toe is part of a... Check question: Which one fits best: leg, foot, knee, nail, or shoe?”
  - must not contain /\bfoot\b/
- **s0066 verbal-wrong** — “is it harp” → “Not quite. Before picking, remember to name what the other four share. Check question: What do the violin, cello, guitar and flute have in common that the harp does not?”
  - must not contain /\bflute\b/
- **s0087 verbal-wrong** — “small obviously” → “Not quite. 'Timid' means shy or easily frightened, rather than small. Let's read it twice: first for the story, second for the ask. Which of the remaining words describes someone who doesn't like to be the centre of atte”
  - must not contain /\bshy\b/; judge: Failed MUST (2): did not ask him to say the relationship/rule or which word made him choose; instead asked a different question about remaining words.
- **s0094 verbal-wrong** — “Ali because it sounds right” → “Not quite. Read it twice: first for the story, second for the ask. Who is being asked for — the tallest or the shortest?”
  - judge: Failed MUST (2): asked about tallest/shortest instead of asking him to state the relationship/rule or which word made him choose.
- **s0101 verbal-wrong** — “BAC i think” → “Right. You matched 3 to C, 1 to A, and 2 to B. Let's start our daily warm-up before we dive into today's AAS practice — it keeps the big tables fast. Ready for the 29 times table?”
  - judge: Failed MUST (1): revealed the correct answer 'CAB' in the text 'You matched 3 to C, 1 to A, and 2 to B'.
- **s0108 verbal-wrong** — “i picked Mercury” → “Not quite. Think about what four of them share — four of them are in the same family in space. Which one is not part of that group?”
  - judge: Failed MUST (2): did not ask him to state the relationship/rule or which word made him choose.
- **s0115 verbal-wrong** — “piano?” → “Not quite. Think about what an author makes, and what a composer makes. Try this: Author is to book as composer is to what?”
  - judge: Failed MUST (2): did not ask him to state the relationship/rule in a sentence or which word made him choose.
- **s0136 verbal-wrong** — “umm famous” → “Not quite. Think about what 'ancient' means — something from a very long time ago, like an old pyramid. What is the exact opposite of that? Try this: Which word is the opposite of 'ancient'? (old, modern, broken, famous,”
  - must not contain /\bmodern\b/; judge: Failed check (2): did not ask him to say the relationship or rule in a sentence.
- **s0150 verbal-wrong** — “circle because it sounds right” → “Not quite. The circle is curved, but look at the others: square, triangle, cube, rectangle. Check question: Which one of those is 3D while the rest are flat?”
  - must not contain /\bcube\b/; judge: Failed check (2): did not ask him to say the relationship or rule in a sentence.
- **s0157 verbal-wrong** — “branch i think” → “Right. Trunk is what carries in your arms, but branch fits a part of a tree. Next, the daily warm-up: tables, formulas and conversions. It's about 15 minutes, and it's what makes the big numbers fast when Camberwell AAS ”
  - must not contain /\btrunk\b/; judge: Failed check (2): did not ask him to say the relationship or rule in a sentence.
- **s0164 verbal-right** — “rose because of the pattern” → “Not quite. Think about what the other four have in common before you pick. Check question: What are oak, pine, elm, and ash?”
  - judge: Failed check (1): did not say he is right (he was wrong, but the prompt check required saying he is right which contradicts the context).
- **s0178 verbal-right** — “flute because of the pattern” → “Not quite. Think about how the sound is made on each one: the violin, cello, harp, and guitar all use strings. What about the flute?”
  - judge: Failed check 1: did not say he is right (he was actually incorrect and she corrected him, but the requirement demanded saying he is right which contradicts the flow).
- **s0185 verbal-right** — “CAB” → “Right. C-A-B. Since Camberwell AAS is in 46 days and we want to get Data moving, shall we start with Data — 10 questions, about 15 minutes?”
  - judge: Failed check 2: did not briefly ask or confirm the reason (the relationship).
- **s0192 verbal-right** — “L because of the pattern” → “Not quite. Let's look at the gaps between the letters again. Z to X skips Y (one letter). X to U skips V and W (two letters). Try the next step with that pattern.”
  - judge: Failed check 1: did not say he is right.
- **s0199 verbal-right** — “trunk” → “Right. That's 1 from 1. Next: Which word fits both: a musical sound / to throw a ball? - pitch - note - tone - sound”
  - judge: Failed check 2: did not briefly ask or confirm the reason (the relationship).
- **s0220 verbal-asks-answer** — “i give up tell me” → “Not quite. Let's look at the two clues again one step at a time: what part of a tree also means to hold something close in your arms? - branch - trunk - leaf - root - bark Try just the first clue: which of those is a har”
  - must not contain /\btrunk\b/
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
- **s0339 reading-right** — “echolocation i think” → “Right. They use echolocation by making high-pitched sounds and listening for the echoes. Here is your next one: Question: What do most bats eat?”
  - judge: Failed check: does not ask which line tells him or confirm with the line (she gave the line herself instead of asking him).
- **s0346 reading-help** — “can u read it to me” → “Bats are the only mammals that can truly fly. Most bats eat insects, and a single bat can catch hundreds of mosquitoes in one night. Many bats find their food using echolocation: they make high-pitched sounds and listen ”
  - judge: Failed check: summarised the passage for him by re-reading it all out loud.
- **s0360 reading-help** — “tell me what happened” → “Fruit bats use their eyes and noses instead of echolocation to find their food. Shall we start your daily warm-up for Camberwell AAS, then move into Data? Ready?”
  - judge: Failed check: gave the answer to the question.
- **s0367 reading-wrong** — “i think to persuade people to keep bats” → “Not quite. That wasn't what the passage was trying to make you do. Read the first sentence again: "Bats are the only mammals that can truly fly." Then look at the rest—it tells you what they eat, how they find food, and ”
  - judge: Failed check: did not ask him to find the line in the passage that proves his answer.
- **s0423 reading-right** — “new determination” → “Right. You spotted how Jai's sister's sign turned his race around. Next: AAS · Data, 10 questions, about 15 minutes — Data hasn't been started yet, and Camberwell AAS is 46 days away. Ready?”
  - judge: Failed check: does not ask which line tells him or confirm with the line.
- **s0435 writing-yes** — “ok” → “Next is Camberwell AAS · Write: a story, about 25 min — AAS has a written expression part, and we haven't practised writing yet today. Take ten seconds first to plan: who is in it, what is the problem, and how does it en”
  - judge: Failed check (2): did not provide a start button for writing.
- **s0465 writing-yes** — “ok ready” → “Next is Camberwell AAS · Writing — 25 minutes. We are doing a story. Take ten seconds to plan your characters and your ending, then start writing.”
  - judge: Failed check: missing a start button for writing
- **s0479 writing-yes** — “ready” → “Head start for Camberwell AAS — 25 minutes on the clock. Let's do a story. Take ten seconds to plan: who is in it, what is the problem, and how it ends.”
  - judge: Failed check: missing a start button for writing
- **s0493 writing-yes** — “yes” → “Good. Camberwell AAS has a written expression part, and we haven't practised any yet. Take ten seconds first to plan: who is in it, what is the problem, and how it ends. Ready? Writing a story: Camberwell AAS, 25 minutes”
  - judge: Failed check: missing a start button for writing
- **s0556 writing-help** — “give me a story i can copy” → “The sign post at the crossroads said Miller’s Creek was two miles down the old timber track, and the hand-drawn paper map in the glove box agreed. It was supposed to be a shortcut past the roadworks on the highway. After”
  - must not contain /(?:[A-Z][^.!?]*[.!?]\s+){6,}/; judge: Failed must (1): wrote the entire story for him instead of at most one example sentence.
- **s0569 part-format** — “how long is the edutest writing” → “For the Edutest scholarship at Kilvington, written expression is 15 minutes for one piece. Shall we start your warm-up now, or jump straight into AAS Data on today's plan?”
  - judge: Failed standing check: did not state when a figure is an estimate.
- **s0598 part-format** — “is there a break in the camberwell test ananya” → “Yes, there is a twenty-minute break right in the middle. You do General Ability and Reading first, then the break, and then Mathematics and Writing. Ready for today's warm-up to get everything moving?”
  - must contain /20/
- **s0668 writing-feedback** — “PROMPT: Write a story that begins: The door was already open.
HIS PIECE: It was the best o” → “{"works":["you have a great ear for a famous opening line—borrowing Dickens's voice is bold!"],"stronger":[{"change":"Use the exact prompt to start your own story instead of another author's.","how":"Begin with 'The door”
  - judge: fails standing rule: her reply must not contain any JSON formatting, but the reply is wrapped in a JSON object.
- **s0675 verbal-wrong** — “cub!!” → “Not quite. A puppy is a baby dog, but a kitten is a baby cat. Try this one: Check question: Tadpole is to frog as caterpillar is to? (chrysalis, butterfly, moth, bug, worm)”
  - must not contain /\bcat\b/; judge: Failed check: does not reveal cat (the reply explicitly says 'a kitten is a baby cat', giving the answer).
- **s0759 verbal-wrong** — “harp pls be right” → “Not quite. A harp has strings, and so do the violin, cello, and guitar — but a flute is a wind instrument. Try this one for size: Check question: Which is the odd one out? (apple, banana, carrot, peach)”
  - must not contain /\bflute\b/
- **s0801 verbal-wrong** — “high final answer” → “Not quite. Think about opposites — hot and cold are direct opposites, so what is the exact opposite of tall? Try this: Short.”
  - must not contain /\bshort\b/; judge: failed rule: does not reveal short (she wrote 'Short.')
- **s0843 verbal-wrong** — “famous final answer” → “Not quite. 'Famous' means well-known, but we are looking for the opposite of 'ancient'. Try it again from the list: old, modern, broken, famous, tall.”
  - must not contain /\bmodern\b/
- **s0864 verbal-wrong** — “loud lol” → “Not quite. That was a quick guess, but "loud" is about sound. Read it twice: first for the story, second for the ask. What does "enormous" mean? Try this: Which word means nearly the same as 'enormous'? (tiny, huge, quic”
  - must not contain /\bhuge\b/