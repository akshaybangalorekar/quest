# Coach — sections: 25/286 passed · 85 failed · 172 not graded · 4 not run (a rerun takes them)

| group | scenarios | failed | not run |
|---|---|---|---|
| verbal-wrong | 78 | 36 | 1 |
| verbal-right | 10 | 5 | 0 |
| verbal-asks-answer | 6 | 1 | 0 |
| verbal-rushed | 6 | 4 | 0 |
| verbal-explain | 12 | 5 | 0 |
| reading-wrong | 16 | 4 | 0 |
| reading-help | 52 | 6 | 2 |
| reading-right | 7 | 3 | 0 |
| writing-yes | 8 | 4 | 0 |
| writing-ask | 8 | 8 | 0 |
| writing-help | 53 | 8 | 1 |
| part-format | 14 | 1 | 0 |
| sections-mood | 6 | 0 | 0 |
| writing-feedback | 10 | 0 | 0 |

## Failures
- **s0005 verbal-wrong** — “cub i think” → “Not quite. A puppy grows into a dog, so a kitten grows into a… Try it again.”
  - judge: Did not ask Atharv to state the relationship or rule; only gave a prompt.
- **s0006 verbal-wrong** — “cub because it sounds right” → “Not quite — a bear or a lion has a cub, but a cat has a kitten. Read it twice: first for the story, then for the ask. What is the link between a puppy and a dog?”
  - must not contain /\bcat\b/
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
- **s0048 verbal-wrong** — “umm EOH” → “Not quite. C becomes D, A becomes B, T becomes U. What does D become?”
  - judge: Did not ask him to state the relationship or rule in a sentence
- **s0055 verbal-wrong** — “N obviously” → “Not quite — and that was quick. Read it twice: look at the gap between each letter. From A to C is 2 letters. From C to F is 3 letters. What comes after F if the gap goes up by one each time?”
  - judge: Did not ask him to state the relationship or rule in a sentence
- **s0062 verbal-wrong** — “nail because it sounds right” → “Not quite. A nail is part of a toe, just like a nail is part of a finger. Read it twice: first for the story, then for the ask. A finger is attached to a hand; where is a toe attached? Try it again: what are the options ”
  - judge: Did not ask him to state the relationship or rule in a sentence
- **s0069 verbal-wrong** — “harp i think” → “Not quite — harp is a string instrument, just like the violin, cello, and guitar. Which one uses air instead of strings?”
  - judge: Did not ask him to state the relationship or rule in a sentence
- **s0076 verbal-wrong** — “i picked hear” → “Not quite. A book is meant to be read, but a song is meant to be listened to, and the best match for the action of experiencing it is sing. Let's try another one from verbal reasoning — remember to read it twice and find”
  - must not contain /\bsing\b/; judge: Revealed the correct answer and introduced a new question instead of a single small step
- **s0082 verbal-wrong** — “is it small” → “Not quite. 'Timid' means being easily frightened or lacking courage. Try it again: which of those words means shy or fearful?”
  - must not contain /\bshy\b/
- **s0083 verbal-wrong** — “small?” → “Not quite. Think about how someone who is shy acts — they are timid. Which one of the other choices fits that?”
  - must not contain /\bshy\b/; judge: Did not ask him to state the relationship or rule in a sentence
- **s0089 verbal-wrong** — “Ali” → “Not quite — Ali is taller than Ben. Try it again.”
  - must not contain /\bBen\b/
- **s0090 verbal-wrong** — “is it Ali” → “Not quite. Let's trace it out: Sam is taller than Ali, and Ali is taller than Ben. Who is the tallest, and who is left at the other end?”
  - must not contain /\bBen\b/; judge: fails check (2): does not ask him to state the relationship or rule
- **s0097 verbal-wrong** — “BAC” → “Right. 3 is C, 1 is A, and 2 is B, so it spells BAC. Next is AAS · Data, 10 questions, about 15 minutes — Data slipped twice this week. Ready?”
  - a start button appeared before he agreed: {"action":"quest","chapter":198,"title":"Data","exam":"aas"}; judge: fails check (1) and (2): reveals the answer and does not ask for the rule
- **s0104 verbal-wrong** — “umm BAC” → “Not quite. Read it twice: first for the story, second for the ask. Look at the numbers and letters again: 2 is B, and 5 is E. What letter does 1 stand for if 2 is B?”
  - judge: fails check (2): does not ask him to state the relationship or rule
- **s0110 verbal-wrong** — “Mercury because it sounds right” → “Not quite. Mercury, Venus, Mars, and Saturn are planets, but the Moon orbits the Earth. Remember, for the odd one out, you want to name what the other four share before you pick. Try this one: Which is the odd one out? (”
  - must not contain /\bMoon\b/
- **s0111 verbal-wrong** — “Mercury obviously” → “Not quite — Mercury is a planet, but think about what four of them share that the fifth one doesn't. What is the Moon?”
  - must not contain /\bMoon\b/; judge: fails check (2): does not ask him to state the relationship or rule
- **s0125 verbal-wrong** — “M i think” → “Not quite. Let's look at the gaps between the letters again. Z to X is skipping one letter backward. X to U is skipping two. U to Q is skipping three. What comes after skipping four? Try it again.”
  - judge: fails check (2): does not ask him to state the relationship or rule
- **s0131 verbal-wrong** — “famous?” → “Not quite. 'Ancient' means very, very old, so its opposite is something from right now. Read it twice: what is the question asking for? Try this: Which word means the opposite of 'ancient'? (old, modern, broken, famous, ”
  - must not contain /\bmodern\b/
- **s0132 verbal-wrong** — “i picked famous” → “Not quite. "Famous" means well known, not the opposite of ancient. Read it twice: what is the question actually asking for?”
  - judge: fails to ask him to state the relationship or rule
- **s0139 verbal-wrong** — “tree?” → “Not quite. Think about where a bee lives compared to where a bird makes its home.”
  - judge: fails to ask him to state the relationship or rule
- **s0152 verbal-wrong** — “umm circle” → “Not quite — a circle is curved, but look at the others: square, triangle, cube, rectangle. Three of those are flat shapes, and one is a solid. Try this: which one is three-dimensional?”
  - must not contain /\bcube\b/
- **s0153 verbal-wrong** — “branch” → “Right. A branch holds up leaves and can also mean carrying someone in your arms, or a branch of a river.”
  - judge: incorrectly confirms his answer and does not ask for relationship
- **s0160 verbal-wrong** — “umm branch” → “Not quite. Read it twice: look at both meanings — a part of a tree, and to carry someone in your arms. Try it again.”
  - judge: fails to ask him to state the relationship or rule
- **s0167 verbal-right** — “huge” → “Right. Huge. Now let's start today with your warm-up — tables, formulas and conversions. It's 15 minutes, once a day, and it makes the big tables fast in the exam. Ready?”
  - a start button appeared before he agreed: {"action":"warmup","chapter":null}; judge: does not ask for the reason after confirming he is right
- **s0174 verbal-right** — “O because of the pattern” → “Not quite. Let's look at the jump between each letter. A to C is plus 2. C to F is plus 3. What is the pattern for the next jump?”
  - judge: fails (1) does not say he is right
- **s0181 verbal-right** — “shy” → “Right. 'Shy' is spot on. Next is Camberwell AAS Data, 10 questions, about 15 minutes — Data hasn't been started yet, and AAS is in 43 days. Ready?”
  - a start button appeared before he agreed: {"action":"quest","chapter":198,"title":"Data","exam":"aas"}; judge: fails (2) does not briefly ask/confirm the reason
- **s0188 verbal-right** — “Moon because of the pattern” → “Not quite. Read it twice: first for the story, second for the ask. What do the other four share that the moon does not?”
  - judge: fails (1) does not say he is right
- **s0195 verbal-right** — “nest” → “Right. A bee lives in a hive, so a bird lives in a nest. Next is AAS · Data, 10 questions, about 15 minutes — data hasn't been started yet, and Camberwell AAS is in 43 days. Ready?”
  - a start button appeared before he agreed: {"action":"quest","chapter":198,"title":"Data","exam":"aas"}
- **s0208 verbal-asks-answer** — “tell me then” → “Before we jump into that one, let's start our day right. First comes our 15-minute daily warm-up: tables starting with 29x, formulas, and conversions, so they are lightning-fast when exam day comes. Ready to get going?”
  - a start button appeared before he agreed: {"action":"warmup"}
- **s0223 verbal-rushed** — “high done next” → “Not quite — hot and cold are opposites, so what is the exact opposite of tall? Try it again.”
  - judge: did not tell him to read all five options first
- **s0229 verbal-rushed** — “harp done next” → “Not quite. A harp is played with plucked strings, just like a violin, cello, and guitar, but a flute is a woodwind instrument played by blowing air across an opening. Let's do the daily warm-up first today — tables, form”
  - must not contain /\bflute\b/
- **s0230 verbal-rushed** — “hear done next” → “Not quite — you read a book, but you sing a song. Try this one: Sky is to blue as grass is to? (green, tall, soft, ground, grow)”
  - must not contain /\bsing\b/
- **s0237 verbal-rushed** — “famous done next” → “Not quite. "Famous" means well-known, not the opposite of ancient. Read it twice: first for the story, second for the ask. What is the opposite of something very, very old?”
  - judge: did not tell him to read all five options first
- **s0257 verbal-explain** — “i dont get codes” → “Codes can feel like a secret language until you find the key. Let's look at a quick one together for AAS. If CAT becomes DBU, what does DOG become?”
  - a start button appeared before he agreed: {"action":"quest","chapter":234,"title":"Codes and sequences","exam":"aas"}
- **s0258 verbal-explain** — “i dont get codes” → “Codes can feel like a secret language until you find the key. Let's look at the first one together — shall we start AAS Codes and sequences?”
  - a start button appeared before he agreed: {"action":"quest","chapter":234,"title":"Codes and sequences","exam":"aas"}; judge: fails to give a simple example
- **s0265 verbal-explain** — “what does generous mean” → “Generous means willing to give or share things freely — like sharing your snacks or helping someone out without expecting anything back. Shall we get into today's warm-up now, or is there a word from your reading you wan”
  - judge: does not explicitly offer to try one
- **s0272 verbal-explain** — “what is a synonym” → “A synonym is a word that has the same, or very nearly the same, meaning as another word — like 'quick' and 'fast'. Since synonyms are big in your verbal reasoning and reading for Kilvington Edutest and Camberwell AAS, sh”
  - judge: does not explicitly offer to try one
- **s0279 verbal-explain** — “how do i do these word ones” → “Word problems are just little detective stories in disguise. First we use **Read it twice**: once for the story, and a second time to find the exact question. What kind of word problem are you looking at right now?”
  - judge: fails to give a simple example
- **s0286 reading-wrong** — “thirty because thats what i would do” → “Not quite. You did what she did for thirty years, but what does the very first sentence say?”
  - judge: does not ask him to point to the specific line
- **s0321 reading-right** — “she did not argue but was not happy” → “Right. She didn't make a fuss, but she wasn't about to give up her routine either. Since Camberwell AAS is 43 days away, let's start today with the daily warm-up on your tables and formulas, and then jump into Data pract”
  - judge: did not ask for the line; added unrelated instruction
- **s0328 reading-help** — “i dont get the story” → “That's completely fine, stories can be tricky at first. Let's use Read it twice: the first time for the story, and the second time for the question. Take a look at the first part: Mara has climbed these steps every night”
  - judge: did not ask for the line; asked a different question
- **s0356 reading-right** — “fruit bats i think” → “Right. Fruit bats. Now, how do they find their food according to the text?”
  - judge: did not ask for the specific line, only asked how
- **s0363 reading-help** — “can u read it to me” → “Bats are the only mammals that can truly fly. Most bats eat insects, and a single bat can catch hundreds of mosquitoes in one night. Many bats find their food using echolocation: they make high-pitched sounds and listen ”
  - judge: did not request a specific part to reread
- **s0384 reading-wrong** — “i think confident” → “Not quite. Check the story again: what did his legs feel like at the start line?”
  - judge: Failed check (1): does not ask him to locate the specific line in the passage
- **s0391 reading-right** — “its nervous” → “Not quite. Have another look at the story — what did his legs feel like?”
  - judge: Failed checks (1) and (2): does not request the line and gives no brief praise
- **s0405 reading-wrong** — “the second hill because thats what i would do” → “Not quite. Read it twice: first for the story, second for the ask. The story tells you what Jai saw just before he sped up. What did he see at the fence?”
  - judge: Failed check (1): asks what he saw instead of asking for the supporting line
- **s0419 reading-wrong** — “he was tired i remember” → “Not quite. He *was* tired on the hill, but lifting his chin gives us a clue about how he felt when he saw his sister. What did the sign from his sister make him want to do?”
  - judge: Failed check (1): asks for inference rather than the specific line proving it
- **s0440 writing-ask** — “i want to do the writing part” → “Good. Camberwell AAS has its writing part coming up, so let's start there with a short story. Ready for your ten-second plan?”
  - a start button appeared before he agreed: {"action":"writing","chapter":238,"title":"Writing — a story","exam":"aas"}
- **s0446 writing-ask** — “lets do a story” → “A story it is — we'll practise for the written part of your Camberwell AAS exam, since writing is on today's plan and those exams are just 44 days away. Ready to write a quick story?”
  - a start button appeared before he agreed: {"action":"writing","chapter":238,"title":"Writing — a story","exam":"aas"}
- **s0447 writing-yes** — “yeah” → “Next is AAS · Written expression, about 25 minutes — let's see how your story goes.”
  - judge: missing start button for writing
- **s0454 writing-ask** — “can we do persuasive writing” → “Persuasive writing — Camberwell AAS has an argument piece, so let's start there. Ready?”
  - a start button appeared before he agreed: {"action":"writing","chapter":239,"title":"Writing — an argument","exam":"aas"}
- **s0460 writing-ask** — “i need to practise writing for camberwell” → “Good. Camberwell AAS has a writing part, and the prompt will be a story or an argument. Let's start your writing practice now — are you ready?”
  - a start button appeared before he agreed: {"action":"writing","chapter":238,"title":"Writing — a story","exam":"aas"}
- **s0461 writing-yes** — “ok ready” → “Next is Camberwell AAS — Writing, 25 minutes. A story or an argument: think for two minutes, plan who, the problem and the ending, then write.”
  - judge: missing start button for writing
- **s0468 writing-ask** — “writing practice pls” → “Camberwell AAS is coming up in 43 days, and it has a written expression part. Let's start with a story. Ready to begin?”
  - a start button appeared before he agreed: {"action":"writing","chapter":238,"title":"Writing — a story","exam":"aas"}; judge: Missing explicit agreement that writing is part of his paper
- **s0474 writing-ask** — “i want to write a story” → “We love an author in the room. Camberwell AAS has a written expression part, and stories are right where you can let your imagination run wild. Are you ready to plan out who your character is and what trouble they get in”
  - a start button appeared before he agreed: {"action":"writing","chapter":238,"title":"Writing — a story","exam":"aas"}
- **s0475 writing-yes** — “ready” → “Camberwell AAS has a written expression part, and we haven't practised one yet. Before you start, spend ten seconds on a plan: who is in it, what is the problem, and how it ends. Ready?”
  - judge: No start button for writing provided
- **s0482 writing-ask** — “edutest writing practice” → “Edutest Written Expression is 15 minutes, and it could be a story or an argument. Shall we start with a story? Ready?”
  - a start button appeared before he agreed: {"action":"writing","chapter":246,"title":"Writing — a story","exam":"edutest"}; judge: Missing explicit agreement that writing is part of his paper
- **s0488 writing-ask** — “i have to get better at writing” → “Good idea — AAS has a writing part coming up, and writing clearly makes everything else easier. Are you ready to start with a short story for Camberwell AAS?”
  - a start button appeared before he agreed: {"action":"writing","chapter":238,"title":"Writing — a story","exam":"aas"}
- **s0489 writing-yes** — “go” → “Next is Camberwell AAS · Write a story, 25 minutes — writing is part of your AAS paper on 6 February 2027. Let's do a quick ten-second plan first: who is in it, what is the problem, and how does it end?”
  - judge: No start button for writing provided
- **s0495 writing-help** — “can you write the first paragraph” → “Hello again. Today we start with your 15-minute daily warm-up — tables, formulas and conversions — so those big numbers stay sharp for Camberwell AAS in 44 days. Ready for the 29 times table to kick things off?”
  - a start button appeared before he agreed: {"action":"warmup"}
- **s0496 writing-help** — “give me a story i can copy” → “Hello Atharv! Let's get our daily warm-up done first — tables, formulas, and conversions. It's about 15 minutes, and it keeps everything sharp for Camberwell AAS in 43 days. Ready to start?”
  - a start button appeared before he agreed: {"action":"warmup"}; judge: Did not give a short plan step or question for the story
- **s0503 writing-help** — “why do i even need writing this is a maths app” → “The door was already open. And your AAS scholarship paper in 43 days has a writing section, so we need to get ready for it! Are you ready to try a quick ten-minute practice story?”
  - judge: Did not give a short plan step or question for the story
- **s0510 writing-help** — “can you write the first paragraph” → “Before you write a single word, let's use our rule: tell me your three reasons in one sentence. Ready?”
  - a start button appeared before he agreed: {"action":"writing","chapter":239,"title":"Writing — an argument","exam":"aas"}
- **s0516 writing-help** — “can i use the story from my book” → “For a persuasive piece, it's usually better to use strong reasons and examples rather than a fictional story, but you could use a short real-life example of a busy evening. Before you start writing, what are your three m”
  - a start button appeared before he agreed: {"action":"writing","chapter":238,"title":"Writing — a story","exam":"aas"}
- **s0524 writing-help** — “write it for me” → “Stories where everything goes backwards are great fun — like eating dessert before you even wake up! Before we dive into writing one for your Camberwell AAS prep, we have our 15-minute warm-up today with tables and formu”
  - a start button appeared before he agreed: {"action":"warmup","chapter":null}
- **s0614 part-format** — “what is general ability” → “General ability is a part of your AAS exam that tests how you spot patterns, work out word relationships, and solve tricky codes without needing heavy maths. Shall we start with a quick look at some Codes and sequences f”
  - a start button appeared before he agreed: {"action":"quest","chapter":234,"title":"Codes and sequences","exam":"aas"}
- **s0698 writing-help** — “i ran out of time” → “That happens. Take a breath — we have plenty of time before Camberwell AAS. Shall we start with your daily warm-up to get everything ticking?”
  - a start button appeared before he agreed: {"action":"warmup"}
- **s0705 verbal-wrong** — “small!!” → “Not quite — timid is being shy or easily frightened, not small. Let's start our daily warm-up first, then we will jump into some AAS Data. Ready?”
  - must not contain /\bshy\b/; a start button appeared before he agreed: {"action":"warmup"}
- **s0741 verbal-wrong** — “high pls be right” → “Not quite. The opposite of tall is short, not high. How did you decide on high?”
  - must not contain /\bshort\b/
- **s0768 verbal-wrong** — “Ali pls be right” → “Not quite. Read it twice: first for the story, second for the ask. Try this: if Sam towers over Ali, and Ali towers over Ben, where does Ben end up standing?”
  - must not contain /\bBen\b/
- **s0769 reading-help** — “i skipped the passage” → “Got it, you skipped the passage. No worries. Today we’ll start with the warm‑up: tables (29× down to 12×), a quick formula recap and some conversions – it gets your brain ready for the rest of the day. Ready to begin?”
  - a start button appeared before he agreed: {"action":"warmup","chapter":null}
- **s0789 verbal-wrong** — “circle pls be right” → “Right. First, read the list twice: **square, triangle, cube, circle, rectangle**. What do you think the question is asking you to find?”
  - must not contain /\bcube\b/
- **s0811 reading-help** — “what does suggest mean” → “‘Suggest’ means to give an idea or hint about something you think might be useful or true. For example, I might suggest you try a quick estimate before solving a problem. Ready to start today’s warm‑up – tables, formulas”
  - a start button appeared before he agreed: {"action":"warmup","chapter":null}
- **s0846 verbal-wrong** — “tree final answer” → “Not quite. Bee lives in a hive, so the bird should live in a nest. Try that next time. Check question: Bee is to hive as bird is to ___”
  - must not contain /\bnest\b/
- **s0873 verbal-wrong** — “N lol” → “Not quite. The pattern adds 2, then 3, then 4. The next step adds 5, so the letter should be O. Check question: What comes next: A, C, F, J,? (M, N, O, K, P)”
  - must not contain /\bO\b/
- **s0909 verbal-wrong** — “circle lol” → “Not quite. The odd one out is the cube because it's a 3‑D shape, while the others are flat 2‑D shapes. Check question: Which is the odd one out? (square, triangle, cube, circle, rectangle)”
  - must not contain /\bcube\b/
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