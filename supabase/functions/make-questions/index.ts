// make-questions — keeps the bank ahead of him.
//
// Deploy:  supabase functions deploy make-questions
// Secret:  GROQ_API_KEY, GEMINI_API_KEY — see _shared/llm.ts
//
// POST { chapter?: number, exam?: string, count?: number }
//   -> { added, difficulty, focus }
//
// It reads what is already in that strand — including anything a parent has
// uploaded — copies the style, steps the difficulty up as he masters it, and
// deliberately varies the question type so he never sees six of the same.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

import { llmFetch, serveQuest } from "./_shared/llm.ts";
import { checkQuestion, reviewQuestion } from "./_shared/quality.ts";
import { GUARDRAILS } from "./_shared/ananya.ts";

const MODEL = "glm5.3-flash";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const TYPES = [
  "a number sequence where the rule changes halfway",
  "a coded-word puzzle",
  "a grid or matrix with one missing cell",
  "a money problem with two steps",
  "a ratio or sharing problem",
  "an age problem",
  "a perimeter or area problem",
  "a time or timetable problem",
  "a data question from a small table",
  "a probability question answered as a fraction",
  "a working-backwards problem",
  "a logic puzzle with three or four people and clues",
  "a percentage increase or decrease",
  "a pattern of shapes or matchsticks",
  "a fractions comparison",
];

const SUBJECT_RULES: Record<string, string> = {
  maths: "",
  reasoning: `This is a VERBAL / GENERAL-ABILITY REASONING question, as in the AAS General Ability and the Edutest
Verbal Reasoning tests — not arithmetic. Kinds: analogies (A is to B as C is to ?), odd one out, words closest or
opposite in meaning, word in context, letter and number codes, letter series, simple logic (who is taller, which
statement must be true). Every question is multiple choice with FIVE options and exactly one correct. Words must be
ones a strong Year 6 reader knows or can work out. The answer must follow from the words alone — never a matter of
taste. Put the reason in "m" in one sentence (the relationship, the rule, the code).`,
  reading: `This is a READING COMPREHENSION set, as in the AAS and Edutest reading tests. Write ONE original passage of
140-220 words (a short story scene, or an information text), Year 6-7 level, with a clear title. You write it yourself:
never copy or retell a published text. Then write questions on that passage: main idea, a detail, an inference,
a word in context, the writer's purpose or tone. Each question's "q" is the WHOLE passage, then a blank line, then
"Question: " and the question. Every question is multiple choice with FOUR options, exactly one correct, and the
correct one must be provable from a line of the passage — put that line in "m".`,
  writing: `This is a WRITTEN EXPRESSION task, as in the AAS and Edutest writing tests. Each "q" is one prompt of no
more than 40 words: either a story starter or picture-free scenario to write a narrative from, or a question to
argue (persuasive). Say the form ("Write a story…" / "Write to persuade…") and that he has the stated minutes.
"a" is a short note of what a strong response contains (three or four points: ideas, structure, language, accuracy).
No options. No figure.`,
};

/* how close two questions are (23 Dec, second pass). The first rule compared whole prompts, so every question on one
   reading passage looked like a copy of the others (they share the passage), and short templates ("opposite of VICTORY"
   / "opposite of PERMIT", two different number grids) looked alike too. Now: a passage question is compared only with
   questions on the SAME passage, and only by its own question; the numbers must be the same and in the same order;
   and when both answers are known they must be the same answer. Same words (80%) — or, with two or more of the same
   numbers, half the words — and the same answer is the same question. */
export type Tok = { passage: string; words: Set<string>; nums: string; count: number; ans: string };
const STOP = new Set(["the", "and", "what", "how", "many", "which", "with", "from", "that", "this", "are", "has", "have", "its", "is", "of", "in", "to", "a", "an"]);
export function answerKey(a: unknown): string {
  return String(a ?? "").toLowerCase().replace(/^\s*\(?[a-e]\)?[).:]\s+/, "").split(/\s+[—–-]\s+/)[0].replace(/[^a-z0-9.]/g, "");
}
export function tokensOf(t: string, answer?: unknown, options?: unknown): Tok {
  const text = String(t ?? "");
  const m = text.match(/^([\s\S]*)\n\nQuestion:\s*([\s\S]*)$/);
  const passage = m ? m[1].slice(0, 200) : "";
  // 24 Dec: "Which word does not belong?" is the same line every time — the question is in its options, so the
  // options are part of what is compared (odd one out and analogies wrote nothing: every new one looked like a copy)
  const q = (m ? m[2] : text) + (Array.isArray(options) ? " " + options.map(String).join(" ") : "");
  const words = new Set((q.toLowerCase().match(/[a-z]+/g) ?? []).filter((w) => !STOP.has(w)));
  const list = q.match(/\d+(?:\.\d+)?/g) ?? [];
  return { passage, words, nums: list.join(","), count: list.length, ans: answerKey(answer) };
}
export function tooClose(a: Tok, b: Tok): boolean {
  if (a.passage !== b.passage || a.nums !== b.nums) return false;
  if (!a.words.size || !b.words.size) return false;
  let both = 0; for (const w of a.words) if (b.words.has(w)) both++;
  const jac = both / (a.words.size + b.words.size - both);
  if (a.ans && b.ans) return a.ans === b.ans && (jac >= 0.8 || (a.count >= 2 && jac >= 0.5));
  return jac >= 0.9;                                    // an answer is missing: only near-identical words count
}

const PROMPT = (focus: string, difficulty: number, seeds: string, scope: string, subject = "maths") => subject !== "maths"
  ? NON_MATHS_PROMPT(focus, seeds, scope, subject) : `You are writing practice questions for an 11-year-old preparing for Australian
maths competitions and scholarship tests.

Write exactly the number asked for. This set must focus on: ${focus}.

${scope ? `It must stay inside this exam's scope: ${scope}. Nothing outside that.` : ""}

${SUBJECT_RULES[subject] ?? ""}

${/matri/i.test(focus) ? `"MATRICES" HERE MEANS NUMBER MATRICES, as in Edutest and AAS reasoning papers — never matrix algebra
(no adding or multiplying matrices). Each question is a 3 × 3 grid of whole numbers that go together by a rule across
the rows and/or down the columns (add or subtract the same amount, double, a mix), with one square "?" to find and
sometimes one square "*" hiding a number. Write the grid INSIDE "q" as rows on their own lines — "| 6 | * | 12 |" — after a
short question ("Which number should replace the question mark?"). NEVER say the rule in the question: finding it is the
task. Use a different rule in each question (add across, add down, both; double; subtract; an add-then-multiply mix) and
different numbers — two questions with the same rule and layout are one question. Five options. The rule must give one
answer only — check every row and column, and that no other option also fits.
` : ""}
Difficulty ${difficulty} of 3 (1 = straightforward, 2 = two steps, 3 = needs a real insight).
He is a capable, medium-high student: pitch at upper-primary scholarship standard (Year 6 working towards Year 7–8),
never at beginner level. Avoid one-step questions that are only a single multiplication or addition.

${seeds ? `Here are questions already in this strand. Match their style and vocabulary, but do NOT repeat them:\n${seeds}\n` : ""}

THE QUESTION MUST BE ANSWERABLE FROM ITS OWN WORDS. This is the first rule and it overrides every other.
- Every quantity it mentions must be anchored: if a jar holds 20, the question must say WHICH jar.
  If a row has four jars, it must say where the one it names sits.
- Never write "the picture", "the table", "the diagram" or "the figure" unless you also give "fig".
  A question that points at a drawing you did not supply is a broken question.
- Read it back as a stranger would. If two different answers are possible, it is wrong. Rewrite it or drop it.
- Solve it yourself and check the answer is one number (or one short phrase). If you cannot, do not send it.

Rules:
- Stay inside the topic named above. Nothing from another topic, even if it is easier to write.
- Every question must be solvable with Year 6 arithmetic — no algebra beyond a simple unknown, no trigonometry.
- Numbers must be chosen so the answer is clean. Work each one out and check it.
- About one question in three should need a figure — a shape, a grid, a bar chart, a table, a number
  line, a pattern of tiles. For those, add "fig" saying exactly what the drawing must show: every
  length, angle, label and value. The question must be answerable from that drawing alone.
- For the rest, no "fig" key at all.
- Vary the wording. Do not start three questions the same way.
- NEVER write a question that is already in the strand, word for word, or with only a number changed. Every
  question must be a new situation: different scenario, different names, different numbers, different phrasing.
- Keep each question under 40 words.
- About half the questions should be multiple choice. For those add "options": four short choices,
  each one plausible, with EXACTLY ONE correct — and that correct choice must be the same value as "a".
  Wrong options must be believable mistakes, not nonsense. Give the choices in a sensible order, not
  always with the answer first.
- For the rest, no "options" key at all.

Reply with JSON only:
{"rows":[{"q":"the question","a":"the final answer, short","m":"one sentence of method","d":${difficulty},
          "options":["27","32","37","42"],
          "fig":{"what":"a rectangle 8 cm by 5 cm, the left half shaded"}}]}`;

const NON_MATHS_PROMPT = (focus: string, seeds: string, scope: string, subject: string) => `You are writing practice
material for an 11-year-old (Year 6, a strong reader) preparing for Australian Year 7 scholarship tests.

Write exactly the number asked for. This set must focus on: ${focus}.
${scope ? `It must stay inside this exam's scope: ${scope}.` : ""}

${SUBJECT_RULES[subject] ?? ""}

${seeds ? `Questions already in this topic — match the style, never repeat them:\n${seeds}\n` : ""}
Rules:
- Answerable from its own words. Read it back as a stranger would: if two answers are possible, rewrite it or drop it.
- Australian spelling. Nothing frightening, unkind or adult. Names from many backgrounds.
- Never write a question already in the topic, or the same one with a word changed.

Reply with JSON only:
{"rows":[{"q":"the question (or prompt)","a":"the answer (exactly as it appears in options)","m":"one sentence: why",
          "d":2${subject === "writing" ? "" : `,"options":["…","…","…","…"${subject === "reasoning" ? ',"…"' : ""}]`}}]}`;

const DRAW = `You are drawing the figure that belongs to a maths question, as an SVG. A student will read
this instead of a page, so it must be right.

Rules:
- viewBox "0 0 480 340". Use the canvas; do not crowd the figure into a corner.
- Colour it: soft fills (#e8f0ff, #fff4d6, #e9f7ec, #fde8ef) with outlines in a darker shade of the same
  colour. Axes and labels #33415c. Three colours at most.
- Line width 2, label font-size 15, font-family="system-ui, sans-serif".
- Label every point, length, angle and value the question names.
- Be geometrically honest: right angles marked with a small square, equal sides equal, bars in
  proportion to their numbers, axes and gridlines present on charts.
- No title, no answer, no workings.

If it cannot be drawn faithfully, reply with exactly: NONE
Otherwise reply with the SVG only, starting with <svg and ending with </svg>.`;

const SOLVE = `You are checking whether a maths question can be answered at all, before it is given to a child.

Read the question on its own, with no extra information. Then answer:
- "solvable": YES only if the question states everything needed and leads to exactly one answer.
  NO if a quantity is mentioned without saying which object it belongs to, if a drawing or table is
  referred to but not shown, if two answers are possible, or if the numbers contradict each other.
- "why": one short sentence, naming the exact gap. Empty when YES.
- "answer": the answer you get, when YES.

Be strict. A question that cannot be answered is worse than no question.

Reply with JSON only: {"solvable":"YES","why":"","answer":"..."}`;

const CHECK = `You check a drawing against the question it belongs to. Answer one word: YES if the drawing shows
every element the question names and nothing false; NO if a label is missing, a number is wrong, a shape
is not what the question says, or a length or angle is clearly out of proportion. Be strict.`;

serveQuest(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  try {
    const auth = req.headers.get("Authorization") ?? "";
    const asUser = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: auth } } },
    );
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    let { data: { user } } = await asUser.auth.getUser();
    // the scheduler has no login: a drain token lets it write for the child who owns the work
    if (!user) {
      const pre: any = await req.clone().json().catch(() => ({}));
      const { data: tok } = await admin.from("app_config").select("value").eq("key", "drain_token").maybeSingle();
      // the child the scheduler names, or the first child a parent looks after (never a test account)
      const named = pre?.student ? (await admin.from("profiles").select("student_id").eq("student_id", pre.student).maybeSingle()).data : null;
      const first = named ?? (await admin.from("guardians").select("student_id").order("created_at").limit(1).maybeSingle()).data;
      if (tok?.value && pre?.token === tok.value && first?.student_id) user = { id: first.student_id } as any;
    }
    if (!user) return json({ error: "not signed in" }, 401);

    const reqBody: any = await req.json();
    // 24 Dec: "Ask Ananya to fix it" in the parent's review list only flagged the question and nothing happened. Now
    // it rewrites that one question, checks it like a new one (answerable, solved independently, reviewed), and
    // replaces it — or says plainly why it could not.
    if (reqBody?.fix) return await fixQuestion(asUser, admin, Number(reqBody.fix.chapter), Number(reqBody.fix.idx));

    const { chapter, count = 6, exam = null, focus = null, subject = "maths", section = null, auto = false } = reqBody;

    // which exam a topic belongs to is strands.exam_id → exams.key (chapters.source is no longer the exam:
    // "book" now means an official topic, "upload" a holding tab)
    const EXAM_KEYS: Record<string, string[]> = {
      "AAS numerical reasoning": ["aas"], "Edutest numerical reasoning": ["edutest"], "ELMS": ["edutest", "elms"],
      "Olympiad book": ["olympiad"], "APSMO Division J": ["olympiad"], "ICAS Maths": ["icas"], "AMC Upper Primary": ["amc"],
    };
    const { data: allExams } = await admin.from("exams").select("id, key");
    const keyOfId = Object.fromEntries((allExams ?? []).map((e: any) => [e.id, e.key]));
    let ch: any = null;
    if (chapter) {
      const { data } = await admin.from("strands")
        .select("n, title, source, practice, subject, exam_id").eq("n", chapter).maybeSingle();
      ch = data;
    } else if (exam) {
      const keys = EXAM_KEYS[exam] ?? [String(exam).toLowerCase()];
      const ids = (allExams ?? []).filter((e: any) => keys.includes(e.key)).map((e: any) => e.id);
      if (ids.length) {
        // an official maths topic of the exam with the fewest questions, so new ones spread rather than pile up —
        // never an upload's holding tab, never a verbal or reading section
        let q = admin.from("strands")
          .select("n, title, source, practice, subject, exam_id").in("exam_id", ids).eq("source", "book");
        // a named part of the paper (the hourly top-up names one): only its topics
        if (section) q = q.eq("section", String(section));
        const { data } = await q
          .or(subject === "maths" ? "subject.is.null,subject.eq.maths" : `subject.eq.${String(subject).replace(/[^a-z]/g, "")}`)
          .not("title", "ilike", "%to be sorted%")
          .order("practice", { ascending: true, nullsFirst: true }).order("n", { ascending: true })
          .limit(1).maybeSingle();
        ch = data;
      }
    }
    if (!ch) return json({ error: "no chapter and no exam I can write for", exam, chapter }, 404);

    // the exam's own shape and topics come from exam_profiles — learnt from the official sites, one place for all
    const examKey = keyOfId[ch.exam_id] ?? null;
    const fam = examKey === "edutest" && exam === "ELMS" ? "edutest" : examKey;
    // style seeds come only from the same kind of topic: a maths upload never seeds a reading or verbal question
    const examStrands = ((await admin.from("strands").select("n, subject").eq("exam_id", ch.exam_id)).data ?? [])
      .filter((r: any) => (r.subject ?? "maths") === (ch.subject ?? "maths")).map((r: any) => r.n);
    let scope = "", formatRule = "";
    if (fam) {
      const { data: prof } = await admin.from("exam_profiles").select("name, paper, topics, sections").eq("family", fam).maybeSingle();
      const { data: fmt } = await admin.rpc("exam_format_lines", { p_family: fam });
      if (prof) {
        scope = `${prof.name}, ${prof.paper ?? ""} — topics: ${(prof.topics ?? []).join(", ")}`;
        const answers = ((prof.sections ?? []) as any[]).filter((x) => x.practised !== false)
          .map((x) => String(x.answers ?? "")).join("; ");
        formatRule = `\n\nTHIS EXAM'S OWN FORMAT (from its official site — it overrides the general rules above):\n${fmt ?? ""}\n` +
          (/^\s*written|whole-number answers in boxes/i.test(answers) && !/multiple/i.test(answers)
            ? `Write every question with a written whole-number answer — no "options" at all.`
            : /5 whole-number|A–E/i.test(answers)
            ? `Most questions multiple choice with FIVE options (A–E); about one in six with a whole-number answer from 0 to 999 and no options.`
            : /multiple choice/i.test(answers)
            ? `Every question is multiple choice: give "options" for all of them${/edutest|elms/.test(fam) ? " (five choices)" : " (four or five choices)"}.`
            : "") +
          ((prof.topics ?? []).some((t: string) => /algebra/i.test(t)) ? `\nSimple algebra (one unknown, expressions, sequences) is in scope for this exam.` : "");
      }
    }

    // style seeds: real papers uploaded for this exam first (a tutor's or the board's), preferring the ones he has
    // already got right — new questions should sit a step above what he can do; then whatever is in the strand
    const { data: uploaded } = await admin.from("problems")
      .select("chapter, idx, prompt").in("chapter", examStrands.length ? examStrands : [ch.n]).not("paper_id", "is", null)
      .in("status", ["cleared", "provisional"]).limit(60);
    const { data: wins } = await admin.from("attempts").select("chapter, idx")
      .eq("student_id", user.id).eq("ok", true).limit(500);
    const won = new Set((wins ?? []).map((w: any) => `${w.chapter}/${w.idx}`));
    const up = (uploaded ?? []).sort((a: any, b: any) =>
      Number(won.has(`${b.chapter}/${b.idx}`)) - Number(won.has(`${a.chapter}/${a.idx}`)));
    const { data: existing } = await admin.from("problems")
      .select("prompt").eq("chapter", ch.n).order("idx").limit(40);
    const seedRows = (up.length ? up : (existing ?? [])).slice(0, 6);
    const beaten = up.slice(0, 6).filter((p: any) => won.has(`${p.chapter}/${p.idx}`)).length;
    const seeds = seedRows.map((p: any) => `- ${p.prompt}`).join("\n") +
      (beaten ? `\n(He has already answered ${beaten} of these correctly — write questions one step harder than them.)` : "");

    // how he is doing decides the difficulty: accuracy and speed together
    const { data: att } = await admin.from("attempts")
      .select("ok, seconds").eq("student_id", user.id).eq("chapter", ch.n);
    const tries = (att ?? []).length;
    const right = (att ?? []).filter((a: any) => a.ok).length;
    const acc = tries ? right / tries : 0;
    const timed = (att ?? []).filter((a: any) => (a.seconds ?? 0) > 0);
    const speed = timed.length ? timed.reduce((s: number, a: any) => s + a.seconds, 0) / timed.length : 0;

    // he is medium-high (Pooja, Dec 2026): start at "two steps", climb to "real insight" quickly, and only drop
    // to straightforward when the evidence says he is struggling
    let difficulty = 2;
    if (tries >= 4 && acc >= 0.75) difficulty = 3;                                   // right most of the time
    else if (tries >= 6 && acc < 0.5) difficulty = 1;                               // clearly struggling

    const focusType = TYPES[Math.floor(Math.random() * TYPES.length)];
    const n = Math.min(Math.max(Number(count) || 6, 1), 20);

    // what she has read on this topic, to base the new questions on
    let materialNote = "";
    try {
      const { data: passages } = await admin.rpc("search_docs", {
        p_query: ch.title ?? "mathematics", p_chapter: null, p_limit: 3,
      });
      const body = (passages ?? []).map((x: any) =>
        `From ${x.title}${x.url ? ` (${x.url})` : ""}: ${String(x.body ?? "").slice(0, 400)}`).join("\n\n");
      if (body) materialNote = `\n\nMaterial she has read on this topic — base the questions on its content and style, never copy it word for word:\n${body}`;
    } catch (e) { console.error("make-questions step failed:", String((e as Error)?.message ?? e)); }

    // 24 Dec: the prompt said "the stated minutes" but none was stated — Edutest's 15 came out as 20. The exam's own
    // profile says how long its writing part is.
    let writeMinutes = 25;
    if (ch.subject === "writing") {
      const { data: prof } = await admin.from("exam_profiles").select("sections").eq("family", keyOfId[ch.exam_id] ?? "").maybeSingle();
      const sec = ((prof?.sections ?? []) as any[]).find((x) => /written|writing/i.test(String(x?.part ?? "")));
      if (Number(sec?.minutes) > 0) writeMinutes = Number(sec.minutes);
    }
    const r = await llmFetch("text", { body: JSON.stringify({
        model: MODEL,
        temperature: 0.85,
        max_tokens: ch.subject === "reading" ? 6500 : 3600,
        messages: [
          { role: "system", content: PROMPT(String(focus ?? ch.title ?? "this topic"), difficulty, seeds, scope, ch.subject ?? "maths")
              + ((ch.subject ?? "maths") === "maths" ? formatRule + materialNote : "")
              + `\n\nEvery question, passage and prompt is for an eleven-year-old and must keep these:\n${GUARDRAILS}` },
          { role: "user", content:
            `Topic: ${String(ch.title).split(" · ").pop()} (${ch.title}). ` +
            `This is one of the official topics for this exam. ${ch.subject === "reading"
              ? `Write one passage and ${Math.min(n, 6)} questions on it.` : ch.subject === "writing"
              ? `Write ${Math.min(n, 4)} different prompts. He has ${writeMinutes} minutes — say exactly that in each prompt.` : `Write ${n} questions inside it.`}` },
        ],
      }),
    });
    if (!r.ok) return json({ error: "model call failed", detail: await r.text() }, 502);

    const body = await r.json();
    const raw = body?.choices?.[0]?.message?.content ?? "{}";
    let parsed: { rows?: Array<{ q: string; a: string; m: string; d: number }> } = {};
    try {
      parsed = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
    } catch {
      return json({ error: "the model did not return usable questions" }, 422);
    }

    const rows = (parsed.rows ?? [])
      .filter((x: any) => x.q && x.a)
      .map((x: any) => {
        if (!Array.isArray(x.options) || x.options.length < 3) return { ...x, options: undefined };
        const opts = x.options.map((o: unknown) => String(o).trim()).filter(Boolean);
        const ans = String(x.a).trim();
        const hits = opts.filter((o: string) => o === ans
          || o.replace(/^[A-D][).:\s]*/i, "").trim() === ans).length;
        // exactly one correct choice, and it must be the answer we store
        if (opts.length < 3 || hits !== 1) return { ...x, options: undefined };
        return { ...x, options: opts };
      });
    if (!rows.length) return json({ added: 0, difficulty, focus });

    // ---- the gate: a question that cannot be answered on its own is never stored ----
    const FIG_WORD = /\b(picture|diagram|figure|table|chart|graph|drawing|image|shown|below)\b/i;
    const survivors: any[] = [];
    const why: string[] = [];          // 24 Dec: say why each one was refused, so a part that writes nothing can be fixed
    for (const row of rows) {
      const q = String((row as any).q ?? "");
      const hasFig = !!(row as any)?.fig?.what;
      const subj = ch.subject ?? "maths";
      if (subj === "writing") {                           // a prompt: short, no options, a note of what good looks like
        if (q.split(/\s+/).length <= 60 && !(row as any).options && String((row as any).a ?? "").length > 10) survivors.push(row);
        continue;
      }
      if (subj !== "reading" && FIG_WORD.test(q) && !hasFig) { why.push("points at a drawing it does not have"); continue; }
      if (subj !== "maths" && !Array.isArray((row as any).options)) { why.push("no valid options (exactly one must match the answer)"); continue; }

      // solved independently; kept only if that solve reaches the same answer we are about to store
      const v = await checkQuestion(q, hasFig, String((row as any).a ?? ""),
        Array.isArray((row as any).options) ? (row as any).options : undefined);
      if (!v.ok) { why.push("the independent solve did not reach the same answer"); continue; }   // unverified is not good enough
      // the second key: an independent reviewer, looking for ambiguity, bad options, the wrong form, anything unsuitable
      const rv = await reviewQuestion(q, String((row as any).a ?? ""), String((row as any).m ?? ""),
        Array.isArray((row as any).options) ? (row as any).options : undefined, String(ch.title ?? ""));
      if (!rv.ok) { console.warn("held back by the reviewer:", rv.why); why.push(`reviewer: ${String(rv.why ?? "").slice(0, 120)}`); continue; }
      survivors.push(row);
    }
    rows.length = 0;
    rows.push(...survivors);
    if (!rows.length) return json({ added: 0, difficulty, focus, rejected: "none were answerable", why });

    const { data: maxRow } = await admin.from("problems")
      .select("idx").eq("chapter", ch.n).order("idx", { ascending: false }).limit(1).maybeSingle();
    let idx = maxRow?.idx ?? 0;

    let added = 0;
    let seenPrompts: Set<string> | null = null;
    let examPrompts: Tok[] | null = null;
    const drawn: Array<{ chapter: number; idx: number; prompt: string; what: string }> = [];
    for (const row of rows) {
      idx += 1;
      const rowAny = row as any;
      const fig = rowAny?.fig && typeof rowAny.fig === "object" ? rowAny.fig : null;
      if (fig && fig.what) drawn.push({ chapter: ch.n, idx, prompt: String(row.q), what: String(fig.what) });

      // a question already in the bank is skipped, not added again — also when only spacing, capitals or
      // punctuation differ (the same question with new numbers is a new question, and is kept)
      const prompt = String(row.q).trim();
      const sameText = (t: string) => String(t ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      if (!seenPrompts) {
        const { data: ex } = await admin.from("problems").select("prompt").eq("chapter", ch.n).limit(2000);
        seenPrompts = new Set(((ex ?? []) as any[]).map((r) => sameText(r.prompt)));
      }
      if (seenPrompts.has(sameText(prompt))) { idx -= 1; continue; }
      // 23 Dec: "a 13 m ladder… 5 m from the wall" came back twice, copied from his tutor's paper with options added —
      // a question too close to ANY question of this exam (his papers included) is the same question: skipped
      if (!examPrompts) {
        const chs = examStrands.length ? examStrands : [ch.n];
        const { data: ep } = await admin.from("problems").select("chapter,idx,prompt,options").in("chapter", chs)
          .neq("status", "retired").limit(4000);
        const { data: ea } = await admin.from("problem_answers").select("chapter,idx,answer_key,answer").in("chapter", chs).limit(4000);
        const keyOf = new Map(((ea ?? []) as any[]).map((r) => [`${r.chapter}:${r.idx}`, r.answer_key ?? r.answer]));
        examPrompts = ((ep ?? []) as any[]).map((r) => tokensOf(String(r.prompt), keyOf.get(`${r.chapter}:${r.idx}`), r.options));
      }
      const mine = tokensOf(prompt, row.a, (row as any).options);
      if (examPrompts.some((t) => tooClose(mine, t))) { console.warn("skipped, too close to one already in the bank:", prompt.slice(0, 80)); idx -= 1; continue; }
      examPrompts.push(mine);
      seenPrompts.add(sameText(prompt));

      const { error } = await admin.from("problems").insert({
        chapter: ch.n, idx, prompt,
        ...(Array.isArray((row as any).options) ? { options: (row as any).options } : {}),
        difficulty: Number(row.d) || difficulty,
        technique_tags: [ch.title.split("·").pop()?.trim() ?? ch.title],
        source: ch.source ?? "book",
        status: "provisional", status_note: null,             // passed: answerable + independent solve agrees
      });
      if (error) { idx -= 1; continue; }

      await admin.from("problem_answers").insert({
        chapter: ch.n, idx,
        answer: `${row.a} — ${row.m ?? ""}`.trim(),
        method: String(row.m ?? "").slice(0, 500),
        answer_key: String(row.a).trim(),
        mark_mode: "llm", solved_by: "llm", verified: false,   // the coach wrote it: say so (shell §7)
      });

      const { data: bank } = await admin.from("exam_banks").select("exam").eq("family", examKey ?? "").limit(1).maybeSingle();
      if (bank?.exam) {
        await admin.from("exam_map").insert({ exam: bank.exam, chapter: ch.n, idx }).select().maybeSingle();
      }
      added++;
    }

    await admin.from("strands").update({ practice: (ch.practice ?? 0) + added }).eq("n", ch.n);

    // a figure for every question that asked for one, checked before it is kept
    let figures = 0;
    for (const item of drawn.slice(0, 8)) {
      const svg = await drawFigure(item.prompt, item.what);
      if (svg) {
        await admin.from("problems").update({ diagram_svg: svg })
          .eq("chapter", item.chapter).eq("idx", item.idx);
        figures += 1;
      }
    }

    if (auto) {   // the hourly top-up: say what came of it, where the parent's Settings shows the checks
      await admin.from("question_topups").insert({ student_id: user.id, exam: `${examKey ?? exam} · ${section ?? ch.title}`,
        asked_for: n, made: added, reason: `written automatically for ${String(ch.title).split(" · ").pop()}` });
    }
    return json({ added, figures, difficulty, focus, chapter: ch.n });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});

const FIX_PROMPT = `You repair one practice question for an 11-year-old preparing for Australian scholarship tests.
It was held back for the reason given. Rewrite it so that it is complete and unambiguous: every number and fact
needed is in the words, there is exactly one correct answer, and it tests the same skill at the same difficulty.
Do not refer to a picture, diagram, table or figure unless you describe what must be drawn in "fig".
Keep it short and in plain Australian English. If it had answer options, give 4 or 5 options with exactly one correct.
Reply with JSON only: {"q":"the question","options":["...","..."] or null,"a":"the correct answer (one of the options if
there are options)","m":"one or two lines: how to get it","fig":null or {"what":"exactly what to draw, with every label"}}`;

async function fixQuestion(asUser: any, admin: any, chapter: number, idx: number) {
  const { data: isParent } = await asUser.rpc("is_parent");
  if (!isParent) return json({ fixed: false, why: "only a parent can ask for a rewrite" }, 403);
  const { data: p } = await admin.from("problems")
    .select("chapter, idx, prompt, options, status_note, diagram_box, diagram_url, paper_id").eq("chapter", chapter).eq("idx", idx).maybeSingle();
  if (!p) return json({ fixed: false, why: "that question was not found" }, 404);
  // a picture from the paper is cut, never redrawn — and she cannot see it, so she cannot safely rewrite around it
  if (p.diagram_box || p.diagram_url) return json({ fixed: false, why: "it has a picture taken from the paper, which Ananya cannot see — correct it yourself with Edit, or drop it" });
  const { data: a } = await admin.from("problem_answers").select("answer, answer_key, method").eq("chapter", chapter).eq("idx", idx).maybeSingle();
  const { data: st } = await admin.from("strands").select("title, subject").eq("n", chapter).maybeSingle();
  const subj = st?.subject ?? "maths";
  if (subj === "reading" || subj === "writing") return json({ fixed: false, why: `a ${subj} question is best corrected by hand — use Edit, or drop it` });
  const raw = await ask([
    { role: "system", content: FIX_PROMPT + `\n\nEvery question must keep these:\n${GUARDRAILS}` },
    { role: "user", content: `Topic: ${st?.title ?? chapter}\nWhy it was held back: ${p.status_note ?? "not recorded"}\n` +
      `The question: ${p.prompt}\nIts options: ${JSON.stringify(p.options ?? null)}\nThe stored answer: ${a?.answer_key ?? a?.answer ?? "none"}` },
  ], 0.4, 1200);
  let row: any = null;
  try { row = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1)); } catch (_) { row = null; }
  const q = String(row?.q ?? "").trim(), ans = String(row?.a ?? "").trim();
  if (!q || !ans) return json({ fixed: false, why: "Ananya could not rewrite it just now — try again, or correct it with Edit" });
  let opts: string[] | undefined = Array.isArray(row?.options) ? row.options.map(String).filter(Boolean) : undefined;
  if (opts) {
    const norm = (x: string) => x.toLowerCase().replace(/^\s*\(?[a-e][).:]?\s+/, "").replace(/\s+/g, "");
    if (opts.length < 3 || opts.filter((o) => norm(o) === norm(ans)).length !== 1) opts = undefined;
  }
  const FIG_WORD = /\b(picture|diagram|figure|table|chart|graph|drawing|image|shown|below)\b/i;
  let svg: string | null = null;
  if (row?.fig?.what) svg = await drawFigure(q, String(row.fig.what));
  if (FIG_WORD.test(q) && !svg) return json({ fixed: false, why: "the rewrite needed a drawing that could not be made and checked — correct it with Edit, or drop it" });
  const v = await checkQuestion(q, !!svg, ans, opts);
  if (!v.ok) return json({ fixed: false, why: "the rewrite did not pass the independent solve — correct it with Edit, or drop it" });
  const rv = await reviewQuestion(q, ans, String(row?.m ?? ""), opts, String(st?.title ?? ""));
  if (!rv.ok) return json({ fixed: false, why: `the reviewer still found a problem: ${String(rv.why ?? "").slice(0, 160)}` });
  const { error } = await admin.from("problems").update({
    prompt: q, options: opts ?? null, ...(svg ? { diagram_svg: svg } : {}),
    status: "provisional", status_note: "rewritten by Ananya at a parent's request — solved and reviewed again",
  }).eq("chapter", chapter).eq("idx", idx);
  if (error) return json({ fixed: false, why: /duplicate|unique/i.test(error.message) ? "the rewrite is the same as a question already in this topic — drop this one" : error.message });
  await admin.from("problem_answers").upsert({ chapter, idx, answer: `${ans} — ${row?.m ?? ""}`.trim(), answer_key: ans,
    method: String(row?.m ?? "").slice(0, 500), mark_mode: "llm", solved_by: "llm", verified: false }, { onConflict: "chapter,idx" });
  await admin.from("content_changes").insert({ chapter, idx, before_answer: a?.answer ?? null, after_answer: ans,
    reason: "rewritten by Ananya at a parent's request", source: "make-questions:fix", changed_at: new Date().toISOString() });
  return json({ fixed: true, prompt: q, options: opts ?? null, answer: ans, figure: !!svg });
}

async function ask(messages: unknown[], temperature: number, maxTokens: number) {
  const r = await llmFetch("text", { body: JSON.stringify({ model: MODEL, temperature, max_tokens: maxTokens, messages }),
  });
  if (!r.ok) return "";
  const body = await r.json();
  return String(body?.choices?.[0]?.message?.content ?? "");
}

/** draw the figure a question asked for, then have it checked; nothing is kept unless the check says YES */
async function drawFigure(prompt: string, what: string): Promise<string | null> {
  const raw = await ask([
    { role: "system", content: DRAW },
    { role: "user", content: `Question: ${prompt}\nThe drawing must show: ${what}` },
  ], 0.2, 2500);
  const m = raw.match(/<svg[\s\S]*<\/svg>/i);
  if (!m) return null;
  const verdict = await ask([
    { role: "system", content: CHECK },
    { role: "user", content: `Question: ${prompt}\n\nSVG:\n${m[0]}` },
  ], 0, 20);
  return /^\s*YES/i.test(verdict) ? m[0] : null;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { ...CORS, "content-type": "application/json" },
  });
}
