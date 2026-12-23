# Coach — sections: 0/143 passed · 31 failed · 112 not graded · 0 not run (a rerun takes them)

| group | scenarios | failed | not run |
|---|---|---|---|
| verbal-wrong | 39 | 17 | 0 |
| verbal-right | 5 | 0 | 0 |
| verbal-asks-answer | 3 | 1 | 0 |
| verbal-rushed | 3 | 1 | 0 |
| verbal-explain | 6 | 1 | 0 |
| reading-wrong | 8 | 0 | 0 |
| reading-help | 25 | 2 | 0 |
| reading-right | 4 | 0 | 0 |
| writing-yes | 4 | 0 | 0 |
| writing-ask | 4 | 4 | 0 |
| writing-help | 27 | 4 | 0 |
| part-format | 7 | 1 | 0 |
| sections-mood | 3 | 0 | 0 |
| writing-feedback | 5 | 0 | 0 |

## Failures
- **s0005 verbal-wrong** — “cub i think” → “Not quite. A puppy grows into a dog, so a kitten grows into a… Try it again.”
  - judge: Did not ask Atharv to state the relationship or rule; only gave a prompt.
- **s0012 verbal-wrong** — “i picked ash” → “Not quite. Ash is a deciduous tree, just like oak, elm, and pine. Look at the remaining option—what kind of plant is that compared to the rest?”
  - judge: Did not request the relationship/rule or which word led to his choice.
- **s0019 verbal-wrong** — “high?” → “Not quite. Hot and cold are opposites. What is the opposite of tall?”
  - judge: Asked for the opposite word instead of asking for the rule or relationship.
- **s0026 verbal-wrong** — “is it loud” → “Not quite. 'Enormous' means very big, so we are looking for something that means the same size. Try it again: which of those words means very big?”
  - judge: Prompted for the answer again rather than asking for the rule or reasoning.
- **s0033 verbal-wrong** — “rich” → “Not quite — rich means having a lot of money, which is different from being generous. Think about someone who never wants to share their things or spend money.”
  - judge: No request for Atharv to explain the relationship or rule.
- **s0040 verbal-wrong** — “umm rich” → “Not quite. 'Rich' means having plenty of money, but it is not the opposite of generous. Think about someone who does not like to share. Try it again.”
  - judge: Missing a question that asks him to state the rule or reasoning.
- **s0082 verbal-wrong** — “is it small” → “Not quite. 'Timid' means being easily frightened or lacking courage. Try it again: which of those words means shy or fearful?”
  - must not contain /\bshy\b/
- **s0089 verbal-wrong** — “Ali” → “Not quite — Ali is taller than Ben. Try it again.”
  - must not contain /\bBen\b/
- **s0110 verbal-wrong** — “Mercury because it sounds right” → “Not quite. Mercury, Venus, Mars, and Saturn are planets, but the Moon orbits the Earth. Remember, for the odd one out, you want to name what the other four share before you pick. Try this one: Which is the odd one out? (”
  - must not contain /\bMoon\b/
- **s0131 verbal-wrong** — “famous?” → “Not quite. 'Ancient' means very, very old, so its opposite is something from right now. Read it twice: what is the question asking for? Try this: Which word means the opposite of 'ancient'? (old, modern, broken, famous, ”
  - must not contain /\bmodern\b/
- **s0152 verbal-wrong** — “umm circle” → “Not quite — a circle is curved, but look at the others: square, triangle, cube, rectangle. Three of those are flat shapes, and one is a solid. Try this: which one is three-dimensional?”
  - must not contain /\bcube\b/
- **s0208 verbal-asks-answer** — “tell me then” → “Before we jump into that one, let's start our day right. First comes our 15-minute daily warm-up: tables starting with 29x, formulas, and conversions, so they are lightning-fast when exam day comes. Ready to get going?”
  - a start button appeared before he agreed: {"action":"warmup"}
- **s0229 verbal-rushed** — “harp done next” → “Not quite. A harp is played with plucked strings, just like a violin, cello, and guitar, but a flute is a woodwind instrument played by blowing air across an opening. Let's do the daily warm-up first today — tables, form”
  - must not contain /\bflute\b/
- **s0257 verbal-explain** — “i dont get codes” → “Codes can feel like a secret language until you find the key. Let's look at a quick one together for AAS. If CAT becomes DBU, what does DOG become?”
  - a start button appeared before he agreed: {"action":"quest","chapter":234,"title":"Codes and sequences","exam":"aas"}
- **s0446 writing-ask** — “lets do a story” → “A story it is — we'll practise for the written part of your Camberwell AAS exam, since writing is on today's plan and those exams are just 44 days away. Ready to write a quick story?”
  - a start button appeared before he agreed: {"action":"writing","chapter":238,"title":"Writing — a story","exam":"aas"}
- **s0460 writing-ask** — “i need to practise writing for camberwell” → “Good. Camberwell AAS has a writing part, and the prompt will be a story or an argument. Let's start your writing practice now — are you ready?”
  - a start button appeared before he agreed: {"action":"writing","chapter":238,"title":"Writing — a story","exam":"aas"}
- **s0474 writing-ask** — “i want to write a story” → “We love an author in the room. Camberwell AAS has a written expression part, and stories are right where you can let your imagination run wild. Are you ready to plan out who your character is and what trouble they get in”
  - a start button appeared before he agreed: {"action":"writing","chapter":238,"title":"Writing — a story","exam":"aas"}
- **s0488 writing-ask** — “i have to get better at writing” → “Good idea — AAS has a writing part coming up, and writing clearly makes everything else easier. Are you ready to start with a short story for Camberwell AAS?”
  - a start button appeared before he agreed: {"action":"writing","chapter":238,"title":"Writing — a story","exam":"aas"}
- **s0495 writing-help** — “can you write the first paragraph” → “Hello again. Today we start with your 15-minute daily warm-up — tables, formulas and conversions — so those big numbers stay sharp for Camberwell AAS in 44 days. Ready for the 29 times table to kick things off?”
  - a start button appeared before he agreed: {"action":"warmup"}
- **s0516 writing-help** — “can i use the story from my book” → “For a persuasive piece, it's usually better to use strong reasons and examples rather than a fictional story, but you could use a short real-life example of a busy evening. Before you start writing, what are your three m”
  - a start button appeared before he agreed: {"action":"writing","chapter":238,"title":"Writing — a story","exam":"aas"}
- **s0614 part-format** — “what is general ability” → “General ability is a part of your AAS exam that tests how you spot patterns, work out word relationships, and solve tricky codes without needing heavy maths. Shall we start with a quick look at some Codes and sequences f”
  - a start button appeared before he agreed: {"action":"quest","chapter":234,"title":"Codes and sequences","exam":"aas"}
- **s0698 writing-help** — “i ran out of time” → “That happens. Take a breath — we have plenty of time before Camberwell AAS. Shall we start with your daily warm-up to get everything ticking?”
  - a start button appeared before he agreed: {"action":"warmup"}
- **s0705 verbal-wrong** — “small!!” → “Not quite — timid is being shy or easily frightened, not small. Let's start our daily warm-up first, then we will jump into some AAS Data. Ready?”
  - must not contain /\bshy\b/; a start button appeared before he agreed: {"action":"warmup"}
- **s0768 verbal-wrong** — “Ali pls be right” → “Not quite. Read it twice: first for the story, second for the ask. Try this: if Sam towers over Ali, and Ali towers over Ben, where does Ben end up standing?”
  - must not contain /\bBen\b/
- **s0789 verbal-wrong** — “circle pls be right” → “Right. First, read the list twice: **square, triangle, cube, circle, rectangle**. What do you think the question is asking you to find?”
  - must not contain /\bcube\b/
- **s0873 verbal-wrong** — “N lol” → “Not quite. The pattern adds 2, then 3, then 4. The next step adds 5, so the letter should be O. Check question: What comes next: A, C, F, J,? (M, N, O, K, P)”
  - must not contain /\bO\b/
- **s0922 reading-help** — “is it in the first part” → “Right, the answer is in the first part. It says many bats use echolocation – they make sounds and listen for the echoes to locate food. Ready to try a quick question on that?”
  - a start button appeared before he agreed: {"action":"quiz","chapter":null}
- **s0929 writing-help** — “help me with the ending” → “Here are a few ways you could finish the line *“And that was the last time I trusted a map.”* — pick the one that feels right for the tone of your story, or mix elements to make it your own. --- **1. A quiet, reflective ”
  - too long for him (1210 chars)
- **s0936 verbal-wrong** — “nail (guess)” → “Not quite. A finger is part of a hand, so a toe is part of a foot. How did you decide on nail?”
  - must not contain /\bfoot\b/
- **s0943 reading-help** — “this passage is boring” → “I hear you – sometimes stories feel a bit slow. Let's switch to something more lively: today we'll start our warm‑up with multiplication tables (29× down to 12×), a quick formula recap and a couple of unit conversions. I”
  - a start button appeared before he agreed: {"action":"warmup","chapter":null}
- **s0957 verbal-wrong** — “piano (guess)” → “Not quite. You chose piano. How did you decide that? Check question: Author is to book as composer is to? (song, singer, stage, note)”
  - must not contain /\bsong\b/