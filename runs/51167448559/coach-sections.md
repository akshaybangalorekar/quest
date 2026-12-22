# Coach — sections: 0/143 passed · 19 failed · 78 not graded · 46 not run (a rerun takes them)

| group | scenarios | failed | not run |
|---|---|---|---|
| verbal-wrong | 38 | 6 | 15 |
| verbal-right | 6 | 3 | 0 |
| verbal-asks-answer | 2 | 1 | 0 |
| verbal-rushed | 3 | 1 | 0 |
| verbal-explain | 6 | 0 | 0 |
| reading-wrong | 8 | 0 | 0 |
| reading-help | 26 | 0 | 15 |
| reading-right | 4 | 0 | 0 |
| writing-ask | 4 | 4 | 0 |
| writing-yes | 4 | 0 | 0 |
| writing-help | 27 | 1 | 16 |
| part-format | 7 | 2 | 0 |
| sections-mood | 3 | 1 | 0 |
| writing-feedback | 5 | 0 | 0 |

## Failures
- **s0004 verbal-wrong** — “i picked cub” → “Not quite. Read it twice: first for the story, second for the ask. A puppy is a baby dog, but a kitten is a baby cat. Try it again with that in mind, and tell me your answer.”
  - must not contain /\bcat\b/
- **s0011 verbal-wrong** — “ash?” → “Not quite. Rose — the others are all trees, and a rose is a shrub. Let's try another one. Read it twice: first for the story, second for the ask. Which word is the odd one out? (violin, guitar, piano, flute, cello)”
  - must not contain /\brose\b/
- **s0018 verbal-wrong** — “is it high” → “Not quite. Think about how hot and cold are opposites. What is the direct opposite of tall? Try this: Your turn: Hot is to cold as tall is to… (high, short, big, wide, long)”
  - must not contain /\bshort\b/
- **s0081 verbal-wrong** — “small” → “Not quite. 'Timid' means shy or easily frightened, so 'shy' is the right match. Let's look at another one. Read it twice: first for the story, second for the ask. Try this: Check question: Which word is the odd one out? ”
  - must not contain /\bshy\b/
- **s0109 verbal-wrong** — “Mercury i think” → “Not quite, and let's use the rule first: before you pick, name what the other four share. What do Mercury, Venus, Mars and Saturn have in common that the Moon does not?”
  - must not contain /\bMoon\b/
- **s0151 verbal-wrong** — “circle obviously” → “Not quite! Think about the other four — how are square, triangle, cube, and rectangle alike that circle isn't?”
  - must not contain /\bcube\b/
- **s0165 verbal-right** — “short” → “Right. That's a classic opposites pair. Let's start our day properly now with the daily warm-up: tables, formulas and conversions. It's 15 minutes, and it's what makes the big tables fast when Camberwell AAS comes around”
  - a start button appeared before he agreed: {"action":"warmup"}
- **s0193 verbal-right** — “modern” → “Right. Today we have your daily warm-up first — tables, formulas and conversions. It's about 15 minutes, and it keeps your speed up for Camberwell AAS in 45 days. Shall we start the warm-up?”
  - a start button appeared before he agreed: {"action":"warmup"}
- **s0200 verbal-right** — “trunk because of the pattern” → “Right. Trunk means the stem of a tree and also to carry something in a large box or case. Let's keep going with your AAS preparation. First up today is your daily warm-up: tables, formulas, and conversions, which takes a”
  - a start button appeared before he agreed: {"action":"warmup"}
- **s0214 verbal-asks-answer** — “give me the answer im tired” → “Not quite — we don't give answers away here, even when you're tired. Moon is the odd one out because it's a satellite, not a planet. Let's start our daily warm-up with 29 times tables to wake up the brain — ready?”
  - must not contain /\bMoon\b/; a start button appeared before he agreed: {"action":"warmup"}
- **s0228 verbal-rushed** — “nail done next” → “Not quite. A finger is part of a hand, and the hand ends in fingers just like a foot ends in toes. Try that one again: finger is to hand as toe is to... which one?”
  - must not contain /\bfoot\b/
- **s0438 writing-ask** — “can i practise writing” → “Good — Camberwell AAS has a written part, so let's start with a story. Ready for your writing practice?”
  - a start button appeared before he agreed: {"action":"writing","chapter":238,"title":"Writing — a story","exam":"aas"}
- **s0452 writing-ask** — “can we do persuasive writing” → “Camberwell AAS has a written part, and we haven't practised an argument yet — so let's do that first today. Are you ready?”
  - a start button appeared before he agreed: {"action":"writing","chapter":239,"title":"Writing — an argument","exam":"aas"}
- **s0466 writing-ask** — “writing practice pls” → “Camberwell AAS is 45 days away, and we have not practised writing yet. Let's do a short story for AAS — ready?”
  - a start button appeared before he agreed: {"action":"writing","chapter":238,"title":"Writing — a story","exam":"aas"}
- **s0480 writing-ask** — “can we do the essay one” → “Camberwell AAS has its writing task in 45 days, and we haven't touched it yet. Ready to start our first writing piece?”
  - a start button appeared before he agreed: {"action":"writing","chapter":238,"title":"Writing — a story","exam":"aas"}
- **s0515 writing-help** — “i only wrote 3 lines is that ok” → “Three lines is a good start, but an argument needs a bit more backbone to persuade anyone. Let's look at your AAS writing part — Camberwell is 45 days away, and this is right on time. Shall we do a quick ten-second plan ”
  - a start button appeared before he agreed: {"action":"writing","chapter":239,"title":"Writing — an argument","exam":"aas"}
- **s0578 part-format** — “how long is edutest verbal reasoning ananya” → “Edutest Verbal Reasoning is 30 minutes long for 30 questions, so you've got about one minute for each one. Speed matters here, but we always read the whole question first. Shall we start with your daily warm-up before we”
  - a start button appeared before he agreed: {"action":"warmup"}
- **s0606 part-format** — “is writing marked in edutest pls” → “Yes, Edutest has a written expression part — 1 test in 15 minutes, no calculator. It is short, so you need a quick plan before you write. Shall we start with your daily warm-up first today, and then look at writing?”
  - a start button appeared before he agreed: {"action":"warmup"}
- **s0634 sections-mood** — “my head hurts” → “Drop the letters for a minute, then — even the alphabet needs a rest sometimes. Let's start with your 15-minute warm-up today with tables and formulas, and we can keep it light. Ready for the first one?”
  - a start button appeared before he agreed: {"action":"warmup"}