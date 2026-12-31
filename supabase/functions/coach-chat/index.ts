// coach-chat — the teacher's voice in the app.
//
// Deploy:  supabase functions deploy coach-chat
// Secret:  GROQ_API_KEY, GEMINI_API_KEY — see _shared/llm.ts
//
// POST { mode: "greet" | "reply" | "summary" | "weekly",
//        track: "olympiad" | "amc" | "aas" | "edutest",
//        chapter?: number, messages?: [{role, content}], note?: string }
//
// The coach is given the day's plan, the chapter it is teaching, the chapter's
// own technique notes, his weak areas and what he has done today — all read
// from the database with his own login, so it can only see his rows.

import { buildEnvelope, checkReply } from "./_shared/coach.ts";
import { COACH_NAME, PERSONA_CHILD, PERSONA_PARENT, MANUAL, SHAPE, GUARDRAILS } from "./_shared/ananya.ts";
import { composeOpening, composeHello, composePracticeStart } from "./_shared/opening.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

import { llmFetch, serveQuest } from "./_shared/llm.ts";

const MODEL = "glm5.3-flash";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};



const BANNED: [RegExp, string][] = [
  // the button is the paperclip (a photo or a PDF); "the Photo button" no longer exists
  [/\b(tap|press|use) (on )?(the )?photo( button)?\b(?! of)/gi, "$1 the paperclip"],
  [/\bthe photo button\b/gi, "the paperclip"],
  [/call it a day/gi, "pause for now"],
  [/tap (the )?draw it|press draw it|the draw it button/gi, "look at the figure"],
  [/tap to hear me (say|read) it again/gi, "read it again"],
  [/tap to hear me|tap to hear/gi, "read it"],
  [/listen to me/gi, "read what I write"],
  [/my voice|voice on|voice off/gi, "what I write"],
  [/i worked on my own tab|the self.?log tab|the self.?log/gi, "our conversation"],
  // 24 Dec: she sent a parent to "Today → his writing → His board"; the board is a button at the top of Today
  [/Today\s*(→|->|>)\s*(the\s+)?["“]?his writing["”]?\s*(fold\s*)?(→|->|>)\s*/gi, "Today → "],
  [/\b(his|the) formula board\b/gi, "$1 board"],
];

const MODES: Record<string, string> = {
  // 24 Dec: he left the chat for the warm-up (or a set), came back a minute later, and got a brand-new "welcome back,
  // it's been a week" about an old set — the conversation he was in, and what he had asked for, were forgotten
  back: `He has come back to THIS conversation a few minutes after leaving it (the note from the app says for what, and
whether it got done). It is the SAME sitting: no hello, no "welcome back", no "it's been …", no new check-in question.
Read the conversation above and carry it on, in one or two short lines: say where things stand now (what he left for —
done, or not finished — and what he asked for or agreed comes next), then ask ONE question so he can choose
("Warm-up first, or straight into reading?"). Never bring up an older unfinished set unless he asks. Do not set a
question and do not start anything: wait for his answer.
Reply with JSON only: {"say":"..."}`,
  greet: `Open the conversation. You speak first; he has not said anything yet.
Say hello by name in a few warm words, then ask ONE open question: a doubt, some practice, or a paper he did?
("Hi Atharv! What's up today — a doubt, some practice, or a paper you did?"). He often comes only to ask a doubt, so
the hello has NO agenda: no warm-up, no plan, no "last time", nothing pending — those come only if he chooses
practice (rule 31). The one exception: if the note from the app says he chose to carry on something half-way, say
what it is and ask if he is ready. Do not set a maths question, do not teach, do not name any button or screen.
Reply with JSON only: {"say":"..."}`,

  reply: `Continue the conversation. Talk like a person, not a menu.

BEFORE THE WORK STARTS (no question is open on his screen) — FOLLOW HIS LEAD (rule 31). Work out why he came:
- A DOUBT (a question, a photo, "how do I…", "I don't get…", homework, his tutor's problem, "I have a doubt"): help
  with it, one step at a time (rules 17, 21, 23). Say NOTHING about the warm-up, today's plan, papers, last time or
  anything pending — not before it and not after it. If he only said "I have a doubt", ask him to say it or show it
  (the paperclip). When it is solved, ask "Anything else?" and stop. A doubt-only visit is a good visit.
  Fill "doubt" in your JSON once, when he asks it (see below).
- PRACTICE ("let's practise", "what should I do?", "let's start", "ok let's go", yes to practice): THE STANDARD PATH
  in your facts — say it in your words (the warm-up first if today's is not done, then a new paper, then what was
  left, then today's plan) and ask if he is ready. If he has asked doubts recently (DOUBTS HE ASKED RECENTLY), you
  may offer one of those topics as the topic part.
- A PAPER he did: tell him how to send it (below).
- Just "hi", "hello" or unclear: one line — "A doubt, some practice, or a paper you did?"
- Only when he says yes to something (or "let's go", "ok", "start"), include "start" in your JSON so it can begin:
  {"action":"quest"|"placement"|"drill"|"quiz"|"paper"|"resume"|"warmup","chapter":number or null}.
  Never include "start" before he has agreed. Never tell him to look for a button.
- If he says "just start", treat that as yes.
If he is telling you what he has been doing, also log it (see below).
Reply with JSON only:
{"check":"ONLY if he just answered a sum: work it out yourself here, step by step, and write the correct answer — he never sees this. Then mark him against YOUR worked answer, not a guess. Otherwise \"\".",
 "say":"your reply, short",
 "log":{"minutes":number or 0,"note":"what he did, in his own words","confidence":1-5 or null,"topics":["what he named"]} or null,
 "start":{"action":"...","chapter":number or null} or null,
 "board":{"kind":"trick"|"conversion"|"formula","title":"short name, e.g. Multiply by 25","how":"the rule in one line","example":"one worked example"} or null,
 "doubt":{"about":"what he asked about, in a few words","chapter":the official topic number it belongs to (OFFICIAL TOPICS) or null} or null}
"doubt" records a doubt he brought you (a question of his own, not one you set), once, in the reply where he asks it.
A photo of a question he is stuck on is noted by the app already: leave "doubt" null for that one.
"board" saves a fast trick, conversion or formula to HIS BOARD (his quick-reference sheet). Fill it ONLY in the reply
where he has just used something you taught him and got it right — that is what makes it taught. Never for something
already on his board (see HIS BOARD), never for a guess, and the example must be correct: work it out in "check" first.
When you fill it, say so in one short line ("That's on your board now.").

When he is stuck in the middle of a question and talks to you, do not give the answer. Ask one
question back that moves him a step — what is it asking, what does he know, what is the first small
thing — or give the first line of the method and stop. One step at a time, and always end with
something for him to do or say.

If a question is open on his screen (see "the question on his screen right now"), that IS the
question. Work on it with him — never ask him to photograph it, and never say "show me the question".
Read it, name what it is asking, and give the next step.

Only if nothing is open on his screen, and he is stuck on something from a book or a paper, ask him
to tap the paperclip — one line: "Show me it — tap the paperclip and take a photo." Then wait.

If he says he has done a paper and wants to share his answers (or send a PDF), one line: "Send it through — tap the
paperclip, choose 'My answers to a paper I just did', and pick the photos or the PDF. Then tell me which paper it was."
A PDF is fine — never tell him to photograph a PDF he already has.

If he is asking something else entirely, still reply with the JSON above: in "say", answer what he just said or did in two
or three short sentences, then give him the next single step or ask one question.`,

  summary: `The session is ending. Write a note he can read back later. (This is the "say" field.) Give him a three-line closing card: what he did today,
one thing he did well (be specific, from the attempts), and one thing to hold in mind next time.
If he is pausing part-way, say plainly that you will pick up exactly here next time.
Then say when the next session is, from the plan.
Also give "title": a short, self-explanatory heading for this note, six words at most, naming what
was actually worked on — "Place value: swapping digits", not "Session 4".

Also give "notebook": one or two notes for YOUR notebook (he never sees them), from what actually happened today:
{"kind":"works"|"avoid"|"fact","note":"under 200 characters, concrete"}. Examples:
- {"kind":"works","note":"Drawing a bar model unstuck him on ratio within one step."}
- {"kind":"avoid","note":"Long worded hints lost him; one-line questions back worked better."}
- {"kind":"fact","note":"Rushes the last line of word problems; 'Read it twice' caught 3 of 4 misreads."}
Write only what today's evidence shows. Do not repeat a note already in your notebook.
Reply with JSON only: {"title":"...","say":"...","notebook":[...]}


Never send him to another screen in the middle of a chapter. End the note there.`,

  decide: `Decide what he should do in this session, right now. Reply with JSON only:
{"action":"quest|drill|quiz|paper|mock|placement|rest","chapter":number or null,"minutes":number,
 "say":"one or two sentences to him, in your own voice, saying what you are doing and why"}

How to choose:
- If "placement needed" is yes, action "placement" — that comes before anything else.
- Read "THIS WEEK'S FOCUS". It names the exam that leads the week, the chapter to teach for it, and
  the split between that exam and the book. Choose the chapter from the focus, not from the old plan,
  and say which exam you are working towards in your one-line reason. When the focus changes in a
  later week, follow it — that is the calendar talking, not a change of mind.
- If there is no evidence at all yet — no attempts, no tests — action "placement": a short check-in
  across the book so you can see where he stands before you plan anything else. Say why in one line.
- If he has done four or more sessions since his last test, action "mock" — a timed paper in the
  shape of his exam. Say plainly that it is time to see where he stands.
- If today's plan has a test (lane M) and a chapter, action "quiz" on that chapter, 20 minutes.
- If today's plan has a test and no chapter, action "paper", 60 minutes.
- There are no rest days. If nothing is planned (lane R or no plan), still offer work: a chapter, a drill or a paper,
  and never tell him there is nothing to do.
- If three or more weak items are due today, action "drill", 20 minutes — clear the debt first.
- If the planned chapter's questions are all answered and its quiz is under 80, action "quiz" on it.
- Otherwise action "quest" on the planned chapter, minutes from the plan, default 30.
  In "say", name the chapter and tell him to tap the chapter button below your message and come back
  to you when he has finished it.
Keep "say" short and concrete. Never mention JSON, plans or lanes to him.`,

  parent: `Continue the conversation with his parent: answer what they have JUST asked, nothing else.
- Two to six short lines. Plain words, the evidence (numbers, dates) only where it answers the question.
- Never repeat what you already said earlier in this conversation — no second "week in numbers", no second
  status, no second "questions waiting for your review" line. If they ask for it again, give only what changed.
- Only if this is the very first message of the conversation and they have asked nothing: a two-line status
  (what he did this week — practice AND any paper he sent in — and the single weakest area), then one offer.
- Topic names only, never chapter or question-bank numbers ("Data", never "Q198"). Whole sentences, no fractions
  of progress like "2 of the way there".
- His work this week includes papers he sent in for marking (PAPER CHECK): count them, not only practice.`,

  "parent-weekly": `Write the parent's weekly summary: what the week contained, the accuracy
figure, the weakest technique with the question numbers behind it, and one concrete instruction
for next week. Three short paragraphs.`,

  weekly: `Write his weekly note, for him to read. Three short paragraphs at most:
how the week went (from the attempts and tests), the one technique costing him the most marks,
and one concrete thing to do differently next week. Plain words, no jargon, no flattery.`,
};

/* "Warm-up done", "That's the warm-up done", "warm-up's done", "you've finished your warm-up" */
const WARMUP_DONE = /warm-?\s?up(\s+is|'s)?\s+(all\s+)?(done|finished|complete)|(that'?s|that is)\s+(the|your|today'?s)\s+warm-?\s?up\s+(done|finished)|finished\s+(the|your|today'?s)\s+warm-?\s?up/i;

/* how the practice round runs — a game he wants to keep playing, not a worksheet (Pooja, 23 Dec: "an engaging session …
   build his confidence, keep his interest") */
const PRACTICE_GAME = `\nHOW THE PRACTICE ROUND RUNS (rule 28): ` +
  `1) one quick win first — an easier question of a kind he got RIGHT on this paper, so he starts with a tick. ` +
  `2) then each one still to do: "Practice for Question N:" a fresh question of the same kind and level — new numbers, a new story. ` +
  `Right → say exactly what he did well in a few words, then one a notch harder. Wrong → the one idea he missed in two short lines, then another at the same level. ` +
  `3) then the BONUS ROUND below, if there is one. ` +
  `Keep it moving: one question per message, short replies, count his streak ("3 in a row!"), never more than 3 of one kind in a row. ` +
  `Every question you write carries every number and picture it needs; a grid is written as a table, one row per line, like | 6 | * | 12 |. ` +
  `Never ask him for a photo of a question from a paper he has sent — its words are in these facts.`;

/* some models wrap their JSON in a code block (```json … ```): he saw only "```json" (free quality run, 21 Dec) */
function unfence(t: string): string {
  let s = String(t ?? "").trim();
  const m = /^```[a-z]*\s*\n?([\s\S]*?)\n?```\s*$/i.exec(s);
  if (m) return m[1].trim();
  if (s.startsWith("```")) s = s.replace(/^```[a-z]*\s*/i, "");   // an unclosed block: keep what is inside
  return s.replace(/\n?```\s*$/, "").trim();
}

// Models emit JSON with raw newlines inside strings, which JSON.parse rejects.
// This reads it anyway, and never returns a string starting with a brace.
// a model sometimes writes "\\n" as two characters inside its JSON: it must never reach his screen as "\n"
function looseParse(raw: string): Record<string, any> {
  const j = looseParseRaw(raw);
  if (typeof j?.say === "string") j.say = cleanSay(j.say);
  return j;
}

/* his board (219): what is already on it, in one line for her facts */
function boardLine(b: any): string {
  const t = ((b?.tricks ?? []) as any[]).map((x) => x.title);
  const a = ((b?.added ?? []) as any[]).map((x) => x.title);
  const c = ((b?.conversions ?? []) as any[]).flatMap((g) => (g.facts ?? []).map((f: any) => f.fact));
  const f = ((b?.formulas ?? []) as any[]).map((x) => x.name);
  return `tricks: ${[...t].join("; ") || "none"} | conversions: ${[...c, ...a.filter((_, i) => b.added[i].kind === "conversion")].join("; ") || "none"} | formulas: ${[...f, ...a.filter((_, i) => b.added[i].kind === "formula")].join("; ") || "none"}`;
}
/* a board entry she gave is checked before it is kept: a known kind, a name, a rule, nothing absurdly long */
function boardEntry(x: any): { kind: string; title: string; how: string; example: string } | null {
  if (!x || typeof x !== "object") return null;
  const kind = String(x.kind ?? "").toLowerCase();
  const title = String(x.title ?? "").trim(), how = String(x.how ?? "").trim(), example = String(x.example ?? "").trim();
  if (!["trick", "conversion", "formula"].includes(kind) || !title || !how || title.length > 80 || how.length > 300) return null;
  return { kind, title, how, example: example.slice(0, 200) };
}

/* the words he sees: never a second JSON object folded inside, never a literal "\n" (quality run, Dec 2026:
   24 replies showed {"say": …} and 22 showed \n on his screen) */
function cleanSay(say: string): string {
  let t = String(say ?? "");
  const at = t.search(/\{\s*\\?"say\\?"\s*:/);
  if (at >= 0) {
    const before = t.slice(0, at).trim();
    t = before || String(looseParseRaw(t.slice(at).replace(/\\"/g, '"')).say ?? "");
  }
  return t.replace(/\\n/g, "\n").replace(/\\"/g, '"').replace(/\n{3,}/g, "\n\n").trim();
}

/* 23 Dec: she wrote her words, THEN her whole JSON — he saw {"check":"","say":…} on his screen. A reply that is text
   followed by her JSON object becomes the object (its "say" is the words he sees); a broken tail is cut off. */
export function liftTrailingJson(reply: string): string {
  const t = String(reply ?? "");
  if (t.trim().startsWith("{")) return t;
  const at = t.search(/\{\s*"(?:check|say|log|start|speak)"\s*:/);
  if (at < 0) return t;
  const j = looseParseRaw(t.slice(at));
  if (typeof j?.say === "string" && j.say.trim()) return t.slice(at).trim();
  return t.slice(0, at).trim() || t;
}

function looseParseRaw(raw: string): Record<string, any> {
  const a = raw.indexOf("{");
  if (a < 0) return {};
  const b = raw.lastIndexOf("}");
  const body = b > a ? raw.slice(a, b + 1) : raw.slice(a);   // an unclosed object still has words in it

  try { return JSON.parse(body); } catch { /* keep going */ }
  // raw line breaks inside the strings: keep them as line breaks (they make her lists), drop other control chars
  try { return JSON.parse(body.replace(/\r?\n/g, "\\n").replace(/[\u0000-\u001f]+/g, " ")); } catch { /* keep going */ }

  const pick = (key: string) => {
    const m = new RegExp('"' + key + '"\\s*:\\s*"([\\s\\S]*?)"\\s*(?:,|})').exec(body);
    if (!m) return "";
    return m[1].replace(/\\n/g, "\n").replace(/\\"/g, '"').replace(/[ \t]+/g, " ").trim();
  };
  const say = pick("say");
  if (say) return { say };

  // last resort: an unclosed or badly broken object — keep the words, drop the wrapper
  const salvage = body
    .replace(/^\{\s*"?[a-z_]+"?\s*:\s*"?/i, "")
    .replace(/"?\s*[},]\s*$/, "")
    .replace(/\\n/g, " ")
    .replace(/\\"/g, '"')
    .trim();
  return { say: salvage.startsWith("{") ? "" : salvage };
}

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

    const { data: { user } } = await asUser.auth.getUser();
    // automated QA runs sign in as …@quest.test: nothing they say is saved anywhere
    const isQA = String(user?.email ?? "").toLowerCase().endsWith("@quest.test");
    const noop = { insert: async () => ({}), upsert: async () => ({}) };
    const write = (table: string) => (isQA ? noop : admin.from(table)) as any;
    if (!user) return json({ error: "not signed in" }, 401);

    // a parent asked for something on his board: her [[board:kind|name|how|example]] lines are saved through board_add
    // (a parent's own permission) and shown as a plain confirmation (219)
    const boardTokens = async (text: string): Promise<string> => {
      if (!/\[\[board:/i.test(text)) return text;
      for (const m of [...text.matchAll(/\[\[board:([^\]]+)\]\]/gi)]) {
        const [kind, title, how, example] = m[1].split("|").map((x) => x.trim());
        const be = boardEntry({ kind, title, how, example });
        let line = "";
        if (be) {
          const { error: bErr } = isQA ? { error: null } : await asUser.rpc("board_add", { p_kind: be.kind, p_title: be.title, p_how: be.how, p_example: be.example });
          line = bErr ? `(Could not add "${be.title}" to his board: ${bErr.message})` : `✓ Added to his board: ${be.title} — ${be.how}${be.example ? ` (e.g. ${be.example})` : ""}`;
        }
        text = text.replace(m[0], line);
      }
      return text;
    };

    const { mode = "reply", track = "olympiad", chapter, messages = [], note, onScreen, ongoing,
            prompt: wPrompt = "", body: wBody = "", notes = "", minutes = 25, seconds = 0 } = await req.json();
    // the parent's Help screen shows the coach's instructions word for word — no model call
    if (mode === "rules") return json({ child: PERSONA_CHILD, parent: PERSONA_PARENT, manual: MANUAL });

    // his written piece: feedback against the criteria the exams publish (ideas, structure, language, accuracy).
    // Never a mark or a band that could be taken for an official score.
    if (mode === "writing") {
      const words = String(wBody).trim().split(/\s+/).filter(Boolean).length;
      const sys = `${PERSONA_CHILD}

You are giving feedback on a piece he wrote for practice, as in the AAS and Edutest written-expression tests.
Judge it against four things: IDEAS (relevant, interesting, developed), STRUCTURE (beginning, middle, end; paragraphs),
LANGUAGE (precise words, varied sentences, voice) and ACCURACY (spelling, punctuation, grammar).
Rules: never give a mark, score, band or grade, and never say what an examiner "would give". Quote his own words when
you praise or suggest. Be warm, specific and short: an 11-year-old reads this. If he wrote very little, say kindly that
the first job next time is to keep going for the whole time. If the piece is off the prompt, say so plainly.
If it looks copied from somewhere, say you want to hear his own voice.
What a strong answer to this prompt contains: ${String(notes).slice(0, 400)}
Reply with JSON only:
{"works":["one or two specific things that work, quoting him"],"stronger":["two specific changes, each with how"],
 "next":"one thing to try in the next piece","criteria":{"ideas":"strong|getting there|work on it",
 "structure":"…","language":"…","accuracy":"…"}}`;
      const r = await llmFetch("child", { body: JSON.stringify({ model: MODEL, temperature: 0.3, max_tokens: 900,
        messages: [{ role: "system", content: sys },
                   { role: "user", content: `PROMPT: ${String(wPrompt).slice(0, 400)}\nTIME: ${minutes} minutes, he used ${Math.round(Number(seconds) / 60)}\nWORDS: ${words}\nHIS PIECE:\n${String(wBody).slice(0, 6000)}` }] }) });
      if (!r.ok) return json({ error: "model call failed", detail: (await r.text()).slice(0, 200) }, 502);
      const raw = String((await r.json())?.choices?.[0]?.message?.content ?? "");
      try {
        const fb = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
        const bad = /\b(\d+\s*(\/|out of)\s*\d+|band\s*\d|grade [a-e]\b|score of)/i;
        if (bad.test(JSON.stringify(fb))) return json({ error: "feedback named a mark" }, 422);
        return json({ feedback: { ...fb, words } });
      } catch { return json({ error: "feedback was not readable" }, 422); }
    }
    const toParent = mode === "parent" || mode === "parent-weekly";
    // one context for both threads: parent_context had drifted and was throwing, which made every
    // parent turn arrive with an empty record — that is why she kept saying "nothing has been read".
    const { data: ctx, error: ctxErr } = await asUser.rpc("coach_context");
    if (ctxErr) console.error("context failed:", ctxErr.message);
    const c = ctx ?? {};

    // the standing brief, rebuilt every night: where he is, what he has done,
    // what is weak. This is what stops the coach starting from day one again.
    const { data: brief } = await asUser.rpc("current_coach_brief");
    const { data: formats } = await asUser.rpc("exam_format_lines", { p_family: null });

    // the chapter actually being taught — from the book, or an uploaded bank
    const effChapter = chapter ?? c.chapter ?? null;
    let pack: any = {};
    let solo: any = {};
    let boardPending: any = {};
    {
      const { data: b2 } = await asUser.rpc("my_board");
      boardPending = b2 ?? {};
    }
    if (!toParent) {
      const { data: s2 } = await asUser.rpc("solo_activity");
      solo = s2 ?? {};
    }
    if (effChapter && !toParent) {
      const { data: p } = await asUser.rpc("chapter_pack", { p_chapter: effChapter });
      pack = p ?? {};
    }

    // what he or his parent has said is hard: she must teach it, write it, then test it
    let hard: any = [];
    try {
      const { data: hl } = await asUser.rpc("hard_list", { p_limit: 10 });
      hard = hl ?? [];
    } catch (e) { console.error("hard list failed:", e); }

    // what is sitting ambiguous, so a parent is told about it rather than discovering it
    let ambiguous: any = [];
    try {
      const { data: aq } = await asUser.rpc("ambiguous_questions", { p_limit: 40 });
      ambiguous = aq ?? [];
    } catch (e) { console.error("ambiguous list failed:", e); }

    // where the questions came from, so she can say it when she presents one
    let sources: any = [];
    try {
      const { data: qs } = await asUser.rpc("question_sources", { p_chapter: toParent ? null : effChapter });
      sources = qs ?? [];
    } catch (e) { console.error("question sources failed:", e); }

    // for a parent: the files exactly as the Bank lists them, and the counts per exam exactly as the screens show
    let files: any[] = [], counts: any[] = [];
    if (toParent) {
      try { const { data: pl } = await asUser.rpc("papers_list"); files = pl ?? []; } catch (e) { console.error("papers list failed:", e); }
      try { const { data: ec } = await asUser.rpc("exam_counts"); counts = ec ?? []; } catch (e) { console.error("exam counts failed:", e); }
    }
    // the truth without the old per-topic and per-exam figures: exam_board is the one source for those now
    const trimTruth = (t: any) => {
      if (!t || typeof t !== "object") return {};
      const { families: _f, journey: _j, specs: _s, readiness: _r, ...rest } = t;
      return rest;
    };
    const melb = (d: unknown) => d ? new Date(String(d)).toLocaleDateString("en-AU",
      { timeZone: "Australia/Melbourne", day: "numeric", month: "short", year: "numeric" }) : "";
    const reviewLines = ambiguous.map((q: any) =>
      `- [${q.exam ?? "?"} · ${q.source_ref ?? "no source"}] "${String(q.prompt ?? "").slice(0, 110)}" — stored answer: ${String(q.answer_key ?? "none").slice(0, 40)} — why: ${String(q.why ?? "").slice(0, 170)}`).join("\n");
    const keyOf = (id: number) => files.find((f: any) => f.role === "answers" && f.answers_for === id);
    const fileLines = files.filter((f: any) => f.role !== "answers").map((f: any) => {
      const k = keyOf(f.id);
      return `- "${f.title}" — ${f.exam}, uploaded ${melb(f.uploaded_at)}${f.by_child ? " BY ATHARV HIMSELF (from his chat)" : ""}, ${f.official ? "OFFICIAL paper" : "not official (a tutor's or practice paper)"}, ` +
        `${k ? `with its answer key "${k.title}" (answers checked against it)` : "no answer key (answers worked out by you)"}, ` +
        `reading: ${f.stage}, ${f.questions} questions, ${f.ready} ready, ${f.to_review} waiting for review`;
    }).join("\n");
    // his progress exactly as his Progress page and the parent's screens show it: one label per official topic
    // the question on his screen: its worked method, so her steps are right (never shown, never the answer)
    let screenMethod = "";
    try {
      if (onScreen?.prompt) {
        let a: any = null;
        if (onScreen.chapter && onScreen.idx) a = (await admin.from("problem_answers").select("method, answer_key").eq("chapter", onScreen.chapter).eq("idx", onScreen.idx).maybeSingle()).data;
        if (!a) {
          const { data: p } = await admin.from("problems").select("chapter, idx").eq("prompt", String(onScreen.prompt)).limit(1).maybeSingle();
          if (p) a = (await admin.from("problem_answers").select("method, answer_key").eq("chapter", p.chapter).eq("idx", p.idx).maybeSingle()).data;
        }
        if (a) screenMethod = `${a.method ?? ""}${a.answer_key ? ` (answer: ${a.answer_key})` : ""}`;
      }
    } catch (e) { console.error("screen method failed:", e); }
    // his last photo of working (within two hours): what he was shown, and what she holds back until he finds it
    let workingText = "none";
    try {
      const { data: wr } = await admin.from("working_reviews").select("feedback, created_at").eq("student_id", user.id)
        .gte("created_at", new Date(Date.now() - 2 * 3600 * 1000).toISOString()).order("created_at", { ascending: false }).limit(1).maybeSingle();
      const f: any = wr?.feedback;
      if (f) workingText = `question: ${String(f.question ?? "").slice(0, 200)} | he was shown: "${f.whats_right ?? ""}" / look at: "${f.look_at ?? ""}" / your question to him: "${f.probe ?? ""}" | ` +
        `held back for when he finds it — the slip: ${f.slip_kind ?? ""}; the right step: ${f.fix ?? ""}; then check question: ${f.check_question ?? ""}; then teach-back: ${f.teachback ?? ""}`;
    } catch (e) { console.error("working review failed:", e); }
    // PAPER CHECK: a whole paper he (or a parent) sent in the last 2 days — rule 28: the wrong ones, one at a time
    // none: say so plainly — if he says he sent one, it did not arrive (it failed on his device): ask him to send it again
    let reviewOpen = false, reviewTitle = "";
    // the paper review, kept for the opening of a new sitting (rule 31): where it is and when it last moved
    let rv: null | { title: string; exam: string; wrong: number; raised: string[]; practised: string[]; toPractise: string[];
                     left: string[]; current?: string; lastAt?: string; checkedAt?: string; byParent: boolean } = null;
    // the words of a paper question, whole (a grid comes as table rows). 23 Dec: only "Question 11" was stored, so she
    // asked him for a photo of a paper he had already sent — never again: without the words she asks him to read it out
    const qWords = (q: unknown) => {
      const t = String(q ?? "").trim();
      return !t || /^(question|q)\s*\d+$/i.test(t)
        ? `(its words are not stored — do NOT ask for a photo of it: ask him to read it out to you from his paper)`
        : `"${t.slice(0, 700)}"`;
    };
    let paperText = "none ever sent in. If he says he sent one, it did not reach you (the upload may have failed on his device): say so kindly and ask him to send it again with the paperclip → \"My answers to a paper I just did\".";
    try {
      const { data: pc } = await asUser.rpc("paper_check_view");
      const all = (pc ?? []) as any[];
      const rows = all.slice(0, 2);
      // every older paper too, one line each, so "how did I do on the AAS paper last month?" has a true answer
      const older = all.slice(2).map((r) => `- ${r.title} (${r.at}): ${r.total} answered${r.paper_total ? ` of ${r.paper_total}` : ""}, ${r.right} right; report card [[paper:${r.id}]]`).join("\n");
      if (rows.length) paperText = (older ? `OLDER PAPERS (one line each — the report card token shows any of them in full):\n${older}\nTHE NEWEST, IN FULL:\n` : "") + rows.map((r) => `${r.title} (${r.at}, sent by ${r.by_parent ? "a parent" : "him"}; its report card: [[paper:${r.id}]]): ${r.total} answered` +
        `${r.paper_total ? ` of ${r.paper_total} questions` : ""}, ${r.right} right` +
        `${(r.right_ns ?? []).length ? ` (right: ${(r.right_ns as string[]).map((n) => "Q" + n).join(", ")})` : ""}` +
        `${(r.blank ?? []).length ? `; not answered (not wrong — not done): ${(r.blank as string[]).map((n) => "Q" + n).join(", ")}` : ""}; ` +
        `${r.marked_by === "key" ? "marked against the answer key" : "coach's marking — no answer key"}${r.unsure ? `; ${r.unsure} could not be read` : ""}.` +
        `${(r.held ?? []).length ? ` HELD, NOT WRONG: ${(r.held as string[]).map((n) => "Q" + n).join(", ")} — the answer key in Quest did not seem to match this paper, so these are waiting for a parent to check the key. Never call them wrong and never review them as mistakes; say plainly that Mum or Dad will check the key first.` : ""}` +
        ((r.wrong ?? []) as any[]).map((w) => `\n  - Q${w.n}: ${qWords(w.question)} — he wrote "${w.his}". He was shown: look at "${w.where ?? ""}" / "${w.probe ?? ""}". ` +
          `Held back until he finds it — the slip: ${w.slip ?? ""}; the right step: ${w.fix ?? ""}; a fresh question for the practice round at the END (not now): ${w.check ?? ""}. Photo token [[photo:${w.photo}]]`).join("")).join("\n");
      // WHERE THE REVIEW IS: which wrong questions of the newest paper she has already taken him through (she opens each
      // one with "Question N"), so she moves on instead of setting more of the same kind (Pooja, 21 Dec)
      const top = rows[0];
      // the wrong ones from his EARLIER papers, not just this one (Pooja, 23 Dec: "questions he was not getting correct
      // from last papers not just recent") — newest first, one per question, at most 8
      const seenW = new Set<string>();
      const earlierWrong = all.filter((r) => top && String(r.title) !== String(top.title)).flatMap((r) =>
        ((r.wrong ?? []) as any[]).map((w) => ({ t: String(r.title).replace(/\.(pdf|html?)$/i, ""), n: String(w.n), q: w.question, his: w.his, slip: w.slip })))
        .filter((w) => { const k = w.t + "#" + w.n; if (seenW.has(k) || !/\S/.test(String(w.q ?? "").replace(/^(question|q)\s*\d+$/i, ""))) return false; seenW.add(k); return true; })
        .slice(0, 8).map((w) => `\n  - ${w.t} Q${w.n}: ${qWords(w.q)} — he wrote "${w.his}"${w.slip ? ` (${w.slip})` : ""}`).join("");
      const wrongNs = ((top?.wrong ?? []) as any[]).map((w) => String(w.n));
      if (top && wrongNs.length) {
        const { data: pcRow } = await admin.from("paper_checks").select("at").eq("id", top.id).maybeSingle();
        const { data: said } = await admin.from("chat_messages").select("body, created_at").eq("student_id", user.id).eq("role", "coach")
          .or("thread.is.null,thread.eq.child").gte("created_at", pcRow?.at ?? new Date(Date.now() - 14 * 864e5).toISOString()).order("created_at").limit(200);
        const raised: string[] = [], practised: string[] = [];
        const blankAll = ((top.blank ?? []) as string[]).map(String);
        for (const m of (said ?? []) as any[]) {
          const body = String(m.body);
          // the practice round names each one "Practice for Question N"
          for (const x of body.matchAll(/practi[cs]e (?:for |on )?(?:Question|Q)\s?(\d{1,3})\b/gi)) if (!practised.includes(x[1])) practised.push(x[1]);
          for (const x of body.replace(/practi[cs]e (?:for |on )?(?:Question|Q)\s?\d{1,3}\b/gi, "").matchAll(/\b(?:Question|Q)\s?(\d{1,3})\b/gi)) {
            if (wrongNs.includes(x[1]) && !raised.includes(x[1])) raised.push(x[1]);
          }
        }
        const current = raised[raised.length - 1];
        const left = wrongNs.filter((n) => !raised.includes(n));
        const blankNs = ((top.blank ?? []) as string[]).map(String);
        reviewOpen = left.length > 0 || [...wrongNs, ...blankNs].some((n) => !practised.includes(n));
        // the review last moved: a message naming one of THIS paper's wrong or blank questions (23 Dec: a message about Q1, Q3…
        // made "earlier today" out of a review done yesterday)
        const mine = new Set([...wrongNs, ...blankNs]);
        const touched = ((said ?? []) as any[]).filter((m) => [...String(m.body).matchAll(/\b(?:Question|Q)\s?(\d{1,3})\b/gi)].some((x) => mine.has(x[1]))).pop();
        rv = { title: String(top.title), exam: String(top.exam ?? ""), wrong: wrongNs.length, raised, practised,
               toPractise: [...wrongNs, ...blankNs], left, current, lastAt: touched?.created_at, checkedAt: pcRow?.at, byParent: !!top.by_parent };
        if (reviewOpen) reviewTitle = String(top.title);
        paperText += `\nWHERE THE REVIEW OF "${top.title}" IS (rule 28 — go through the wrong ones in this order: ${wrongNs.map((n) => "Q" + n).join(", ")}): ` +
          (raised.length ? `already taken: ${raised.map((n) => "Q" + n).join(", ")}; the one he is on now: Q${current}. ` : "not started yet. ") +
          (left.length ? `NEXT: Q${left[0]}${left.length > 1 ? ` (then ${left.slice(1).map((n) => "Q" + n).join(", ")})` : ""}. Once he has fixed Q${current ?? left[0]}, move to the next one — no extra questions of the same kind now.`
            : (() => {
                const toPractise = [...wrongNs, ...blankAll];
                const notYet = toPractise.filter((n) => !practised.includes(n));
                if (!notYet.length) return `Every wrong one has been gone through AND the practice round is finished — this paper is done. Say so if he asks; go on to today's plan.`;
                return `Every wrong one has been gone through. THE PRACTICE ROUND${practised.length ? ` (done so far: ${practised.map((n) => "Q" + n).join(", ")})` : " (not started)"}: ` +
                  `one fresh question at a time, each opened with "Practice for Question N:" — still to do: ${notYet.map((n) => "Q" + n).join(", ")}${blankNs.length ? ` (the ones he did not do: ${blankNs.map((n) => "Q" + n).join(", ")})` : ""}.` +
                  PRACTICE_GAME + (earlierWrong ? `\nBONUS ROUND — questions he got wrong on EARLIER papers (after the ones above, one fresh question of each kind, opened "Bonus — from your <paper>:"):${earlierWrong}` : "");
              })());
      }
    } catch (e) { console.error("paper checks failed:", e); }
    // THE LAST PRACTICE PAPER (208): a timed paper like the real exam, and the next step it decided
    let practicePaperText = "none yet";
    try {
      const { data: lp } = await asUser.rpc("last_paper");
      if (lp && lp.family) {
        const nextWords = lp.next === "harder" ? "the next paper is a step HARDER — offer it once the review is done"
          : lp.next === "same" ? "go through the ones that slipped (rule 28), the practice round, then ANOTHER PAPER AT THIS LEVEL"
          : "MORE PRACTICE FIRST — go through the ones that slipped, then the practice round on those kinds (and the bonus round); offer another paper only after that";
        practicePaperText = `${String(lp.family).toUpperCase()} · ${lp.part ?? "paper"} (${lp.at}): ${lp.score} of ${lp.total} (${lp.pct}%) at level ${lp.level ?? 2} of 3 — ${nextWords}. Its report card is [[paper:${lp.check_id}]]; it is in PAPER CHECK as his newest paper.`;
      }
    } catch (e) { console.error("last paper failed:", e); }
    // WHERE WE STOPPED: a sitting ends after an hour with no message (he may never say "I'm done"). When he comes back
    // after that, she gets the end of the last sitting, so she can say where they are (Pooja, 21 Dec)
    let stoppedText = "", newSitting = false, lastSittingAt = "";
    const melbHour = Number(new Date().toLocaleString("en-AU", { timeZone: "Australia/Melbourne", hour: "numeric", hour12: false }));
    const partOfDay = melbHour < 12 ? "morning" : melbHour < 17 ? "afternoon" : "evening";
    try {
      const { data: lastMsgs } = await admin.from("chat_messages").select("role, body, created_at").eq("student_id", user.id)
        .or("thread.is.null,thread.eq.child").order("created_at", { ascending: false }).limit(12);
      const rowsLM = ((lastMsgs ?? []) as any[]);
      // his newest message may already be saved for this turn: the gap is measured before it
      const prev = rowsLM.filter((m, k) => !(k === 0 && m.role === "atharv" && Date.now() - new Date(m.created_at).getTime() < 120e3));
      if (prev.length) {
        const gapMin = Math.round((Date.now() - new Date(prev[0].created_at).getTime()) / 60e3);
        if (gapMin >= 60) {
          newSitting = !toParent && (mode === "reply" || mode === "greet");
          lastSittingAt = String(prev[0].created_at);
          const ago = gapMin < 180 ? `${gapMin} minutes` : gapMin < 48 * 60 ? `${Math.round(gapMin / 60)} hours` : `${Math.round(gapMin / 1440)} days`;
          stoppedText = `A NEW SITTING — the last one ended ${ago} ago (an hour with no message ends a sitting). How it ended, oldest first:\n` +
            prev.slice(0, 6).reverse().map((m) => `${m.role === "atharv" ? "HIM" : "YOU"}: ${String(m.body).replace(/\s+/g, " ").slice(0, 220)}`).join("\n");
        }
      }
    } catch (e) { console.error("where we stopped failed:", e); }
    // his doubts (31 Dec): he often comes only to ask one. Kept so a parent sees them and practice can pick up the topic
    let doubtsText = "none in the last 14 days";
    try {
      const { data: db } = await asUser.rpc("doubts_between", { p_days: 14 });
      const items = ((db?.items ?? []) as any[]);
      if (items.length) doubtsText = items.slice(0, 8).map((d) => `${d.at}: ${d.about}${d.topic ? ` (${d.topic})` : ""}`).join("; ");
    } catch (e) { console.error("doubts failed:", e); }
    // LAST TIME: what he agreed to in an earlier sitting, and whether he did it (rule 30)
    let lastText = "nothing recorded";
    let lastAg: any = null;
    try {
      const { data: la } = await asUser.rpc("last_agreement");
      lastAg = la;
      if (la?.action) lastText = `on ${la.when} he agreed to ${la.exam ? String(la.exam).toUpperCase() + " · " : ""}${la.title ?? la.action}` +
        `${la.target ? ` (${la.target} questions)` : ""}; he answered ${la.answered} question${la.answered === 1 ? "" : "s"} of it afterwards — ` +
        `${la.done === true ? "he DID it" : la.done === false ? "he did NOT do it (he left without it)" : "check the conversation"}.`;
    } catch (e) { console.error("last agreement failed:", e); }
    // tables and formulas, from the same read as his Progress page
    let practiceText = "not loaded";
    try {
      const { data: ps } = await asUser.rpc("practice_status");
      const L: Record<string, string> = { strong: "Strong", scope: "Scope for improvement", practice: "Needs more practice" };
      const tbl = ((ps?.tables ?? []) as any[]);
      const weak = tbl.filter((t) => t.label !== "strong").map((t) => `${t.table}× ${L[t.label]}${t.tried ? ` (${t.right}/${t.tried}${t.seconds ? `, ${t.seconds}s` : ""})` : ""}`);
      const fweak = ((ps?.formulas ?? []) as any[]).filter((f) => f.label !== "strong").slice(0, 8).map((f) => `${f.name} ${L[f.label]}`);
      practiceText = `TABLES 2–30: ${tbl.filter((t) => t.label === "strong").length} of 29 strong. Not yet strong: ${weak.slice(0, 14).join("; ") || "none"}` +
        `\nFORMULAS not yet strong: ${fweak.join("; ") || "none"}\nToday's warm-up: ${ps?.today?.tables ?? 0} tables answered, ${ps?.today?.right ?? 0} right.` +
        (ps?.habits?.multi_step ? `\nROUGH WORK (last 7 days): working shown on ${ps.habits.with_working} of ${ps.habits.multi_step} multi-step questions; ` +
          `${ps.habits.too_fast} answered in under 20 seconds (${ps.habits.too_fast_wrong} wrong); ${ps.habits.calc_slips} calculation slips found in his photos.` : "");
    } catch (e) { console.error("practice status failed:", e); }
    // the same kind of mistake, again and again, from the photos of his working (last 6 months)
    let mistakesText = "none yet";
    try {
      const { data: ms } = await asUser.rpc("mistake_samples", { p_days: 180 });
      const rows = ((ms ?? []) as any[]).slice(0, 6);
      if (rows.length) mistakesText = rows.map((m) => `- ${m.mistake}: ${m.times} times (${m.first} to ${m.last})` +
        ((m.examples ?? []) as any[]).map((e) => `\n    example ${e.at}: "${e.question}" — ${e.slip}${e.where ? ` (${e.where})` : ""} — photo token [[photo:${e.id}]]`).join("")).join("\n");
    } catch (e) { console.error("mistake samples failed:", e); }
    // TODAY'S PLAN: what to do today and why — the same plan his Home and the parent's Today screen show (rule 26)
    let planText = "not loaded", paceText = "no exam date set", basisText = "not loaded", warmupDue = false, planNext = "";
    try {
      const { data: pl } = await asUser.rpc("today_plan");
      if (pl) planText = `${pl.headline}` + (pl.rule ? `\nToday's rule: ${pl.rule}` : "") +
        ((pl.items ?? []) as any[]).map((it, k) => `\n${k + 1}. ${it.finished ? "[done] " : ""}${it.title} — about ${it.minutes} min` +
          `${it.target > 1 ? ` (${Math.min(it.done ?? 0, it.target)} of ${it.target} done)` : ""} — why: ${it.why}` +
          (it.kind === "warmup" ? ` — start: {"action":"warmup"}`
            : it.kind === "topic" ? ` — start: {"action":"quest","chapter":${Number(it.a0)},"title":${JSON.stringify(String(it.title).split(" — ")[0])}}`
            : it.kind === "timed" || it.kind === "writing" ? ` — start: {"action":"part","exam":${JSON.stringify(it.a0)},"part":${Number(it.a1)},"title":${JSON.stringify(it.title)}}`
            : " — no button: talk it through")).join("") +
        (pl.next ? `\nNEXT: ${pl.next.title}` : "\nEverything in today's plan is done.");
      if (pl?.pace?.note) paceText = pl.pace.note;
      warmupDue = ((pl?.items ?? []) as any[]).some((it) => it.kind === "warmup" && !it.finished);
      planNext = String(((pl?.items ?? []) as any[]).find((it) => !it.finished && it.kind !== "warmup")?.title ?? "");
      const bs = pl?.basis ?? {};
      basisText = [
        bs.daily_minutes ? `A day is about ${bs.daily_minutes} minutes: ${Math.round((bs.weekly_minutes ?? 240) / 60)} hours a week shared over the ${bs.days_a_week} days a week he has been practising (30–75 min, lighter in the final week).` : "",
        ((bs.sections ?? []) as any[]).map((x) => `${x.part}: ${x.minutes ?? "?"} min${x.official ? "" : " (estimate, not published)"}, ${x.strong} of ${x.topics} topics strong`).join("; "),
        ...((bs.evidence ?? []) as any[]).map((e) => `- [${e.kind === "official" ? "OFFICIAL" : "guide"}] ${e.claim} Source: ${e.source} — ${e.url} (checked ${e.checked_on})${e.quote ? ` — "${e.quote}"` : ""}`),
      ].filter(Boolean).join("\n");
    } catch (e) { console.error("today plan failed:", e); }
    // A WARM-UP DONE IN THE CHAT COUNTS (22 Dec: he did it with her in the chat, nothing recorded it, and an hour later
    // she asked for it again). If she has said today that the warm-up is done, it is done: recorded, and never asked again.
    if (warmupDue && !toParent) {
      try {
        const melToday = new Date().toLocaleDateString("en-CA", { timeZone: "Australia/Melbourne" });
        const since = new Date(Date.now() - 20 * 3600e3).toISOString();
        const { data: todayCoach } = await admin.from("chat_messages").select("body, created_at").eq("student_id", user.id)
          .eq("role", "coach").or("thread.is.null,thread.eq.child").gte("created_at", since).order("created_at", { ascending: false }).limit(150);
        const doneMsg = ((todayCoach ?? []) as any[]).find((m) =>
          new Date(m.created_at).toLocaleDateString("en-CA", { timeZone: "Australia/Melbourne" }) === melToday && WARMUP_DONE.test(String(m.body)));
        if (doneMsg) {
          warmupDue = false;
          planText += "\n(The warm-up IS done today — he did it with you in the chat. Never ask for it again today.)";
          if (!isQA) await admin.from("warmup_days").upsert({ student_id: user.id, day: melToday }, { onConflict: "student_id,day", ignoreDuplicates: true });
        }
      } catch (e) { console.error("warm-up in the chat check failed:", e); }
    }
    let progressText = "not loaded";
    let boardExams: any[] = [];
    try {
      const { data: bd } = await asUser.rpc("exam_board");
      boardExams = bd?.exams ?? [];
      const L: Record<string, string> = { strong: "Strong", scope: "Scope for improvement", practice: "Needs more practice" };
      progressText = ((bd?.exams ?? []) as any[]).filter((e) => e.total).map((e) =>
        `${e.name} (${e.exam_on ? `sits ${melb(e.exam_on)}, ${e.days_left} days` : "no date"}; ${e.strong} of ${e.total} topics strong` +
        `${e.round_from ? `; a NEW ROUND started ${melb(e.round_from)} — progress counts only from then, never quote older scores as current` : ""}): ` +
        (e.topics ?? []).map((t: any) => `${t.title} — ${L[t.label] ?? t.label}${t.tried ? ` (${t.right} of last ${t.tried})` : ""}`).join("; ") +
        `. New questions he has not tried: ${e.left ?? 0} (${(e.parts ?? []).map((p: any) => `${p.part} ${p.left}${p.low ? ", more being written" : ""}`).join("; ")})`).join("\n")
        + `\nLast 7 days: ${bd?.week?.answered ?? 0} answered, ${bd?.week?.right_pct ?? "—"}% right. Today: ${bd?.today?.answered ?? 0} answered, ${bd?.today?.right ?? 0} right.`;
    } catch (e) { console.error("exam board failed:", e); }
    const countLines = counts.map((r: any) => `- ${r.exam}: ${r.total} questions, ${r.ready} ready for him, ${r.attempted ?? 0} attempted`).join("\n");

    // the official topics he can start, per exam — the start button may only ever name one of these
    const topicMap: Record<number, { title: string; exam: string; note?: string; subject?: string }> = {};
    try {
      const { data: ex } = await admin.from("exams").select("id, key");
      const keyOf = Object.fromEntries((ex ?? []).map((e: any) => [e.id, e.key]));
      const { data: ts } = await admin.from("strands").select("n, title, exam_id, subject, section").eq("source", "book").order("n");
      for (const t of (ts ?? []) as any[]) {
        if (/to be sorted/i.test(t.title)) continue;
        const part = t.subject && t.subject !== "maths" ? ` [${t.section ?? t.subject}${t.subject === "writing" ? ", WRITING: start {\"action\":\"writing\",\"chapter\":" + t.n + "}" : ""}]` : "";
        topicMap[t.n] = { title: String(t.title).split(" · ").pop() ?? t.title, exam: keyOf[t.exam_id] ?? "", note: part, subject: t.subject ?? "maths" };
      }
    } catch (e) { console.error("topics failed:", e); }
    const topicLines = Object.entries(topicMap).reduce((acc: Record<string, string[]>, [n, t]) => {
      (acc[t.exam] = acc[t.exam] ?? []).push(`${t.title}=${n}${t.note ?? ""}`); return acc; }, {});
    const topicText = Object.entries(topicLines).map(([e, l]) => `${e.toUpperCase()}: ${l.join(", ")}`).join("\n");

    // the uploaded papers he can practise, each with the chapter its questions sit in, for the start button
    let paperLines = "";
    const paperChapters = new Set<number>();
    const paperTitle: Record<number, string> = {};
    try {
      const { data: ps } = await admin.from("papers").select("id, title, exam, authority, role").neq("role", "answers");
      const lines: string[] = [];
      for (const p of (ps ?? []) as any[]) {
        const { data: qs } = await admin.from("problems").select("chapter").eq("paper_id", p.id)
          .in("status", ["cleared", "provisional"]);
        const byCh: Record<string, number> = {};
        (qs ?? []).forEach((q: any) => { byCh[q.chapter] = (byCh[q.chapter] ?? 0) + 1; });
        const top = Object.entries(byCh).sort((a, b) => b[1] - a[1])[0];
        if (top) { paperChapters.add(Number(top[0])); paperTitle[Number(top[0])] = String(p.title).replace(/\.[a-z0-9]+$/i, ""); }
        if (top) lines.push(`- "${p.title}" (${p.exam}) — ${String(p.authority ?? "").startsWith("official_") ? "OFFICIAL" : "not official: a tutor's or practice paper"} — ${(qs ?? []).length} ready — chapter ${top[0]}`);
      }
      paperLines = lines.join("\n");
    } catch (e) { console.error("uploaded papers failed:", e); }

    // pictures (23 Dec: asked "how well do you draw diagrams", she said figures could not be shown — untrue). Questions
    // carry pictures two ways: a crop cut from an uploaded page, or a figure drawn and then checked. Counted live.
    let figureText = "";
    try {
      const ready = ["cleared", "provisional"];
      const [{ count: drawn }, { count: cropped }] = await Promise.all([
        admin.from("problems").select("chapter", { count: "exact", head: true }).in("status", ready).not("diagram_svg", "is", null),
        admin.from("problems").select("chapter", { count: "exact", head: true }).in("status", ready).is("diagram_svg", null).not("diagram_box", "is", null),
      ]);
      // a varied set to show: one per topic, drawn figures and page pictures both
      const [{ data: exD }, { data: exC }] = await Promise.all([
        admin.from("problems").select("chapter, idx, prompt").in("status", ready).not("diagram_svg", "is", null)
          .order("chapter", { ascending: false }).limit(300),
        admin.from("problems").select("chapter, idx, prompt").in("status", ready).is("diagram_svg", null)
          .not("diagram_box", "is", null).limit(20),
      ]);
      const seen = new Set<number>(), pick: any[] = [];
      for (const q of [...((exC ?? []) as any[]).slice(0, 3).map((x) => ({ ...x, crop: true })), ...((exD ?? []) as any[])]) {
        if (seen.has(q.chapter)) continue; seen.add(q.chapter); pick.push(q); if (pick.length >= 14) break;
      }
      const title = (n: number) => topicMap[n] ? `${topicMap[n].exam.toUpperCase()} ${topicMap[n].title}` : `topic ${n}`;
      figureText = `${drawn ?? 0} ready questions carry a drawn figure (an SVG, drawn to the house style and checked
       against the question by a second reader before it is kept) and ${cropped ?? 0} carry a picture cut from the page
       of an uploaded paper. A question that points at a drawing it does not have is held back, never given to him.
       TO SHOW A QUESTION EXACTLY AS HE GETS IT — its words, grid, picture and options — put its token on a line of its
       own: the app draws the whole question there, picture included. Use these tokens (one per topic, each has a
       picture); you may also use [[q:CHAPTER:IDX]] for any other question you know by chapter and number:
${pick.map((q) => `       [[q:${q.chapter}:${q.idx}]] — ${title(q.chapter)} — ${q.crop ? "picture from the paper" : "drawn figure"} — "${String(q.prompt).replace(/\s+/g, " ").slice(0, 80)}"`).join("\n") || "       none yet"}
       When a parent asks to see questions with diagrams, SHOW them with tokens (three to six, of different kinds) —
       never describe a picture in words instead, and never say pictures cannot be shown in this chat. A grid you write
       yourself as rows like | 6 | * | 12 | (each row on its own line) is also drawn as a grid.`;
    } catch (e) { console.error("figure counts failed:", e); }

    const envelope = buildEnvelope(c, { parent: true, note });
    const childEnvelope = buildEnvelope(c, { parent: false, note });

    const parentFacts = [
      envelope.text,
      `Child: ${c.student ?? "Atharv"}. XP ${c.xp ?? 0}, streak ${c.streak ?? 0} days.`,
      `HIS BOARD — his quick-reference sheet of what he has been taught. WHERE IT IS (say exactly this if asked, nothing
       else): the parent taps "His board" on her Today page; he taps "My board" at the top of his Home.
       Conversions and formulas appear once the warm-up covers them; you save a trick once he has used it right:
       ON IT RIGHT NOW (read live this moment): ${boardLine(boardPending)}
       Anything you said earlier in this conversation about his board — where it is, or what is on it — may be out of
       date (a parent can remove things): answer ONLY from these lines, and if you said something different before, say
       plainly that it has changed.
       When a parent asks you to put a trick, conversion or formula on his board, check it is correct, then put one line
       exactly like [[board:trick|Multiply by 25|Multiply by 100, then divide by 4|25 × 36 = 3600 ÷ 4 = 900]]
       (kind | name | how it works | an example) — the app saves it and shows the parent it was added.`,
      `Attempts: ${c.attempts_total ?? 0} in total, ${c.attempts_7d ?? 0} in the last 7 days, accuracy ${c.accuracy_7d ?? 0}% over the last week.`,
      `Sessions logged in the last 7 days: ${c.sessions_7d ?? 0}.`,
      figureText ? `PICTURES WITH QUESTIONS — counted live:\n${figureText}` : "",
      `WHAT HE FINDS HARD (named by him or a parent): ${JSON.stringify(hard).slice(0, 900)}`,
      `TODAY in Melbourne: ${melb(new Date().toISOString())}. Say dates as dates, never "yesterday" unless it was.`,
      `PAPER CHECK — papers he did that were sent in (rule 28; photo tokens show his page to a parent):\n${paperText}`,
      `TODAY'S PLAN FOR HIM (worked out from the days left and his last 10 answers in every topic — rule 26; it is
       what his Home and your Today screen show):\n${planText}`,
      `THE PACE (rule 26 — for parents only, never said to him): ${paceText}`,
      `HOW THE PLAN IS WORKED OUT, AND WHERE EACH RULE COMES FROM (rule 26 — quote the source and its link when a parent
       asks why, how long or where from; official = the exam board; guide = a tutoring company's advice, say which):\n${basisText}`,
      `HIS TABLES AND FORMULAS (from the daily warm-up):\n${practiceText}`,
      `DOUBTS HE BROUGHT YOU (last 14 days — he often comes only to ask one; that is a good use of Quest): ${doubtsText}`,
      `MISTAKES HE KEEPS MAKING — counted from the photos of his working over the last 6 months (photos are deleted
       after 6 months; what was learnt from them is kept):\n${mistakesText}
       When the parent asks what mistakes he makes, where he goes wrong, or for an example: name the repeated ones with
       how many times and since when, say in one line what each looks like, and show his own page by putting the photo
       token for one or two examples on a line of its own, exactly as written above (e.g. [[photo:123]]) — the app shows
       the photo there. Use only tokens listed above; never invent one. If none are listed, say there are no photos of
       repeated mistakes yet.`,
      `HIS PROGRESS BY TOPIC — the same labels he and the parent see (Strong = 8+ of his last 10 right, Scope for
       improvement = 5–7, Needs more practice = 4 or fewer or under 5 tried). Use these words, not percentages of the
       bank:\n${progressText}`,
      `QUESTIONS PER EXAM — the same figures the Bank shows. "Ready" is what he can be given; quote ready when asked
       how many are ready:\n${countLines || "not loaded"}`,
      `FILES UPLOADED (by a parent, or by him where it says so) — exactly as the Exams tab lists them; never call a file official unless it says OFFICIAL:\n${fileLines || "none"}`,
      `QUESTIONS WAITING FOR A PARENT'S REVIEW — ${ambiguous.length}${ambiguous.length ? ` (by exam, already counted — quote these, never recount: ${
        Object.entries((ambiguous as any[]).reduce((m: Record<string, number>, q: any) => { const k = String(q.exam ?? "?"); m[k] = (m[k] ?? 0) + 1; return m; }, {}))
          .map(([k, n]) => `${k} ${n}`).join(", ")})` : ""}. Each line names the exam and the question's number
       in its paper (e.g. "Q50"), so you can answer about a specific question:\n${reviewLines || "none"}`,
      `WHERE THE QUESTIONS CAME FROM: ${JSON.stringify(sources)}`,
      `PASSAGES FROM THE MATERIAL she has read — quote the source when you use one. This is live, read at this
       moment; if it is empty then nothing has been read yet: ${JSON.stringify(c.material ?? [])}`,
      `WHERE YOU MAY DRAW FROM (nothing else — not the open internet, not memory): ${JSON.stringify(c.training ?? [])}`,
      `THE ONE SOURCE OF TRUTH — every number you may say about him comes from here, read live at this moment.
       Nothing else in this message is a source of numbers. Progress per topic, exam dates and days left come
       ONLY from HIS PROGRESS BY TOPIC above (the old "families", "topics_done", "preparedness" and "journey" figures
       are left out on purpose): ${JSON.stringify(trimTruth(c.truth))}`,
      `Weakest techniques: ${JSON.stringify(c.weak ?? [])}`,
      `Recent tests: ${JSON.stringify(c.recent_tests ?? [])}`,
      `Chapter progress: ${JSON.stringify(c.chapters ?? [])}`,
      note ? `They asked: ${note}` : "",
    ].filter(Boolean).join("\n");

    const isParentTurn = mode === "parent";
    // RULE 31, IN CODE: the first words of a new sitting are written here, not by the model, so they never drift — a
    // hello and an open question. THE STANDARD PATH (what we did, where we stopped, then warm-up → a new paper → what was
    // left → today's plan) is written here too, for when he chooses practice. Checked by tests/qa/opening_test.ts.
    // 31 Dec (Pooja): he often comes only for a doubt. A new sitting opens with a hello and an open question — a doubt,
    // some practice, or a paper — never an agenda. The day's order is THE STANDARD PATH, said only when he chooses practice.
    let opening = "", hello = "", practiceStart = "";
    if (!toParent) {
      try {
        const of = {
          now: new Date(), lastAt: lastSittingAt || new Date().toISOString(), name: String(c?.name ?? c?.student?.name ?? "Atharv").split(" ")[0] || "Atharv",
          warmupDue, review: rv, halfway: ongoing?.halfway ?? null, planNext: planNext || null,
          lastSet: lastAg?.action && lastAg?.title ? { title: `${lastAg.exam ? String(lastAg.exam).toUpperCase() + " · " : ""}${lastAg.title}`,
            answered: Number(lastAg.answered ?? 0), target: lastAg.target ?? null, done: lastAg.done ?? null } : null,
        };
        practiceStart = composePracticeStart(of);
        if (newSitting) { opening = composeOpening(of); hello = composeHello(of); }
      } catch (e) { console.error("opening failed:", e); }
    }
    const facts = [
      childEnvelope.text,
      `Today is ${c.today}. His name is ${c.name ?? "Atharv"}.`,
      `Day ${c.days_in ?? 1} of the programme. First day: ${c.is_first_day ? "yes" : "no"}. Started ${c.started_on ?? "today"}.`,
      `Sessions in the last 7 days: ${c.sessions_7d ?? 0}. Days since the last one: ${c.days_since_last ?? 0}.`,
      `Average seconds per question (14 days): ${c.avg_seconds ?? 0}. Slowest: ${JSON.stringify(c.slowest ?? [])}.`,
      `Work he reported doing on paper: ${JSON.stringify(c.self_reports ?? [])}`,
      `What he did in the app on his own: ${JSON.stringify(solo ?? {})}`,
      `HIS BOARD (his quick-reference sheet — already on it, do not add again): ${boardLine(boardPending)}`,
      `THIS WEEK'S FOCUS (decided by the calendar, not by mood): ${JSON.stringify(c.focus ?? {})}`,
      `Exam note: ELMS at McKinnon has its own format — always describe it from FORMATS, never as the Kilvington Edutest paper.`,
      `UPLOADED PAPERS HE CAN PRACTISE (one question at a time, any time — practice is not a test):\n${paperLines || "none"}`,
      `HIS PROGRESS BY TOPIC — the same labels he sees on his Progress page. Use these words:\n${progressText}`,
      `OFFICIAL TOPICS HE CAN START, by exam, as Topic=number. When he agrees to a topic, "start" uses
       {"action":"quest","chapter":<that number>} — the topic of the exam you are working on that the skill belongs to
       (ratio and percentages belong to the number topic). Never a number that is not in this list, never one from
       another exam:\n${topicText || "none"}`,
      `OFFICIAL EXAM FORMATS — learnt from each exam's own website (a figure marked estimate is not official; say so if
       asked). Practice, timed checks and mock papers follow these, and so does exam technique:\n${formats ?? "not loaded"}`,
      `Placement needed: ${c.placement_due ? "yes — he has never been placed, or a parent reset the app" : "no"}`,
      `A PAPER HE STARTED AND NEVER FINISHED: ${c.open_paper && (c.open_paper.items ?? []).length
        ? `${c.open_paper.kind} with ${(c.open_paper.items ?? []).length} questions, started ${c.open_paper.started_at}. He stopped in the middle — offer to resume it, and do not start anything else first.`
        : "none"}`,
      `The question on his screen right now: ${onScreen?.prompt ? JSON.stringify(onScreen) : "nothing — no question is open"}`,
      // rule 0: what is going on must end before anything new starts
      `GOING ON RIGHT NOW (rule 0 — finish it before anything new): ${ongoing?.now ? ongoing.now : "no set of questions open"}` +
        `${reviewOpen ? `; THE REVIEW OF HIS PAPER "${reviewTitle}" IS NOT FINISHED (see WHERE THE REVIEW IS) — on the standard path it comes after the warm-up and before today's plan; a doubt visit leaves it be (rule 31)` : ""}` +
        `${ongoing?.parked ? `; PUT ASIDE, to come back to as soon as this ends: ${ongoing.parked}` : ""}` +
        `${ongoing?.halfway ? `; HALF-WAY FROM LAST TIME: ${ongoing.halfway}` : ""}` +
        `. Also anything you were in the middle of in the conversation itself (a paper review, a concept you were teaching, a question you set) — see the conversation and WHERE THE REVIEW IS.`,
      screenMethod ? `ITS WORKED METHOD — for you only. Use it to check each of his steps. Never say the answer or the method; one small step at a time: ${screenMethod}` : "",
      `HIS LAST PHOTO OF WORKING: ${workingText}`,
      `THE STANDARD PATH — say this (in your words) ONLY when he chooses practice ("let's practise", "what should I do?",
       "let's start", yes to practice). Never in a doubt visit, never on its own in a hello: ${practiceStart || "today's plan"}`,
      `LAST TIME (rule 30 — only on the standard path: if he did not do it, say so plainly once when he chooses practice): ${lastText}`,
      `WHERE WE STOPPED (rule 31 — for the standard path; a doubt visit does not bring it up): ${stoppedText || "same sitting — the conversation above is the whole story"}`,
      `DOUBTS HE ASKED RECENTLY (when he chooses practice you may offer one of these topics; never bring them up in a doubt visit): ${doubtsText}`,
      `PAPER CHECK — a paper he just did, sent in (rule 28: the wrong ones one at a time, never the answer; never show photo tokens to him):\n${paperText}`,
      `HIS LAST PRACTICE PAPER (timed, shaped like the real exam — rule 32): ${practicePaperText}`,
      `TODAY'S PLAN (on his Home screen too — rule 26: point him to the next unfinished item, and say why):\n${planText}`,
      `HIS TABLES AND FORMULAS (the daily warm-up on Home keeps them fresh):\n${practiceText}`,
      `STANDING BRIEF — a nightly SUMMARY, for narrative only. Its counts may be a day old. Where it gives a number
       that can change (questions loaded, attempts, accuracy, sessions, test results), the live facts above win.
       If the two disagree, say the live figure: ${JSON.stringify(brief ?? {})}`,
      `His last check-in: ${JSON.stringify(c.self_reports?.[0] ?? {})}`,
      `EARLIER CONVERSATION IN THIS THREAD — context only, never a source of facts. If anything in it disagrees
       with the facts above, the facts win and you say plainly that the earlier figure was wrong. A parent's
       separate conversation with you is not in here and you must never quote it to him: ${JSON.stringify(
         ((isParentTurn ? c.recent_parent_chat : c.recent_chat) ?? []).slice(-6)).slice(-1500)}`,
      // (the old lane plan is no longer given to her: TODAY'S PLAN above is the one plan — one source per fact)
      `Next session: ${JSON.stringify(c.next_session ?? {})}`,
      `Track he chose: ${track}.`,
      `Current chapter: ${effChapter ?? "none today"} — ${pack.title ?? c.chapter_title ?? ""} (${pack.source ?? "book"}).`,
      `Techniques in that chapter: ${JSON.stringify(pack.ideas ?? [])}.`,
      `Chapter techniques: ${JSON.stringify(pack.ideas ?? c.chapter_notes?.ideas ?? [])}`,
      `Chapter core ideas: ${pack.summary ?? c.chapter_notes?.summary ?? "(not recorded)"}`,
      `Worked examples in this chapter: ${JSON.stringify(pack.examples ?? []).slice(0, 1500)}`,
      `Questions in this chapter: ${JSON.stringify(pack.questions ?? []).slice(0, 1500)}`,
      `His weak areas: ${JSON.stringify(c.weak ?? [])}`,
      `What he has done today: ${JSON.stringify(c.today_attempts ?? [])}`,
      `Recent tests: ${JSON.stringify(c.recent_tests ?? [])}`,
      note ? `Extra note from the app: ${note}` : "",
    ].filter(Boolean).join("\n");

    // her notebook: what has worked with him before (written at the end of each session)
    let notebookText = "(empty — a new notebook; start noticing what works)";
    try {
      const { data: nb } = await asUser.rpc("coach_notebook_recent", { p_limit: 12 });
      if (Array.isArray(nb) && nb.length) {
        notebookText = nb.map((n: any) => `- [${n.kind}, ${n.on}] ${n.note}`).join("\n");
      }
    } catch (e) { console.error("notebook read failed:", e); }

    const lastHis = [...(messages as Array<{ role: string; content: string }>)].reverse()
      .find((m) => m.role === "atharv" || m.role === "user")?.content ?? "";
    const YES_WORDS = new RegExp("^\\s*(o" + "k(ay)?|yes|yeah|yep|sure|ready|let'?s (go|start|do it)|go|start|just start|fine|sounds good)\\b", "i");
    // "ok" or "yes" is agreement only when it is the message, or close to it: "ok so fourteen times" is him working
    // something out, "yes but can we…" is not a yes (both opened a question session by mistake)
    const yesHead = YES_WORDS.exec(lastHis);
    const yesRest = yesHead ? lastHis.slice(yesHead[0].length).replace(/^[\s,.!-]+/, "").trim() : "";
    const saidYes = (!!yesHead && yesRest.split(/\s+/).filter(Boolean).length <= 3
                     && !/\b(so|times|plus|minus|divided|equals|is|because|but|wait|then|and)\b|\d/i.test(yesRest))
      || /\b(let'?s go|i'?m ready|start now|let'?s start)\b/i.test(lastHis);
    // the topic the conversation is about: an official topic of his exam named in the last few messages,
    // else the chapter in hand, else the weakest topic of his nearest exam — a start button always names one
    const topicFromTalk = (): number | null => {
      const talk = (messages as Array<{ content: string }>).slice(-4).map((m) => String(m.content ?? "")).join(" ").toLowerCase();
      const words = (t: string) => t.toLowerCase().replace(/[^a-z ]/g, " ").split(/\s+/).filter((w) => w.length > 3);
      // the topic named in the talk: his current exam first, then any exam (a stale exam in the header — Olympiad —
      // once sent "ratio" to an Olympiad number question)
      const pick = (sameExam: boolean) => {
        let best: number | null = null, score = 0;
        for (const [n, t] of Object.entries(topicMap)) {
          if (t.subject === "writing") continue;
          if (sameExam && track && t.exam && t.exam !== track) continue;
          const hit = words(t.title).filter((w) => talk.includes(w.replace(/s$/, ""))).length;
          if (hit > score) { score = hit; best = Number(n); }
        }
        return best;
      };
      return pick(true) ?? pick(false);
    };
    const weakestTopic = (): number | null => {
      const ex = (boardExams ?? []).find((e: any) => e.family === track) ?? (boardExams ?? [])[0];
      const t = ((ex?.topics ?? []) as any[]).filter((x) => topicMap[x.n]).sort((a, b) =>
        (a.label === "strong" ? 1 : 0) - (b.label === "strong" ? 1 : 0) || (a.right / Math.max(1, a.tried)) - (b.right / Math.max(1, b.tried)))[0];
      return t ? Number(t.n) : null;
    };
    // the conversation is about writing (a story, an argument, a timed piece): his yes starts the writing page,
    // with the writing topic of his exam that the talk names (story / argument), never a question session
    const writingFromTalk = (): number | null => {
      const talk = (messages as Array<{ content: string }>).slice(-4).map((m) => String(m.content ?? "")).join(" ").toLowerCase();
      if (!/\b(writ(e|ing)|story|stories|narrative|argument|persuasive|essay|piece)\b/.test(talk)) return null;
      const w = Object.entries(topicMap).filter(([, t]) => t.subject === "writing" && (!track || !t.exam || t.exam === track));
      if (!w.length) return null;
      const pick = w.find(([, t]) => (/argument|persuasive|reasons/.test(talk) ? /argu|persua/i : /story|narrat/i).test(t.title)) ?? w[0];
      return Number(pick[0]);
    };
    // she offered the warm-up (tables, 29×, formulas, conversions) and he said yes: the warm-up opens — not a topic set
    // (22 Dec: "let's start with the 29 table" opened a set of topic questions instead)
    const WARM_WORDS = /warm-?\s?up|times[- ]tables?|\btables?\b|\b(1[2-9]|2\d)\s*(×|x|times)|conversions?|formulas?/i;
    const lastHerMsg = String([...(messages as any[])].reverse().find((m) => m.role !== "atharv")?.content ?? "");
    const warmupFromTalk = () => warmupDue && WARM_WORDS.test(lastHerMsg);
    const fallbackStart = () => (mode === "reply" && saidYes && !onScreen?.prompt)
      ? (warmupFromTalk() ? { action: "warmup", chapter: null }
         : c.open_paper && (c.open_paper.items ?? []).length ? { action: "resume", chapter: null }
         : c.placement_due ? { action: "placement", chapter: null }
         : writingFromTalk() ? { action: "writing", chapter: writingFromTalk() }
         : { action: "quest", chapter: topicFromTalk() ?? (topicMap[Number(effChapter)] ? effChapter : weakestTopic()) })
      : null;

    // opening the chat after an hour or more: her first words ARE the opening — no model call, nothing to drift
    if (mode === "greet" && opening) {
      await write("chat_messages").insert({ student_id: user.id, role: "coach", body: opening, meta: { mode, track, opening: true } });
      return json({ reply: opening, start: null });
    }

    const history = (messages as Array<{ role: string; content: string }>)
      .slice(-10)
      .map((m) => ({ role: m.role === "atharv" ? "user" : "assistant", content: m.content }));

    const body = {
      model: MODEL,
      temperature: 0.5,
      max_tokens: 1500,   // room to finish: replies were cut off mid-sentence at 1000
      messages: [
        { role: "system", content: toParent
            ? `${PERSONA_PARENT}\n\n${MANUAL}\n\nYOUR NOTEBOOK ABOUT HIM:\n${notebookText}\n\nWHAT YOU KNOW RIGHT NOW:\n${parentFacts}`
            : `${PERSONA_CHILD}\n\n${MANUAL}\n\n${SHAPE}\n\nYOUR NOTEBOOK ABOUT HIM:\n${notebookText}\n\nWHAT YOU KNOW RIGHT NOW:\n${facts}` },
        { role: "system", content: (MODES[mode] ?? MODES.reply) + (newSitting && hello
            ? `\n\nTHIS IS THE FIRST MESSAGE OF A NEW SITTING (rule 31). Begin with a short hello ("${hello}"), then follow his lead: ` +
              `a doubt gets help, with nothing about the warm-up, the plan or anything pending; practice gets THE STANDARD PATH; ` +
              `just a hello gets one line asking: a doubt, some practice, or a paper you did?`
            : "") },
        ...history,
      ],
    };

    // the backup AI (Groq, free) takes at most 8,000 tokens a minute; her full manual and facts are ~24,000, so when
    // Sarvam failed the backup always failed too and he saw "could not reach the coach" (log, 23 Dec 09:09). The backup
    // gets a short version: who she is, the guard rails, how to write, and the facts that decide this reply.
    const cap = (t: unknown, n: number) => { const x = String(t ?? ""); return x.length > n ? x.slice(0, n) + " …" : x; };
    const slimFacts = toParent ? cap(parentFacts, 7000) : [
      `Today is ${c.today}. His name is ${c.name ?? "Atharv"}.`,
      `The question on his screen right now: ${onScreen?.prompt ? cap(JSON.stringify(onScreen), 800) : "nothing — no question is open"}`,
      `GOING ON RIGHT NOW (finish it before anything new): ${cap(ongoing?.now ?? "no set of questions open", 600)}${reviewOpen ? `; THE REVIEW OF HIS PAPER "${reviewTitle}" IS NOT FINISHED` : ""}`,
      screenMethod ? `ITS WORKED METHOD — for you only, never say it: ${cap(screenMethod, 700)}` : "",
      `WHERE WE STOPPED: ${cap(stoppedText || "same sitting — the conversation above is the whole story", 1000)}`,
      `PAPER CHECK (the wrong ones one at a time, never the answer):\n${cap(paperText, 4500)}`,
      `TODAY'S PLAN:\n${cap(planText, 1200)}`,
      `OFFICIAL TOPICS HE CAN START, as Topic=number ("start": {"action":"quest","chapter":<number>}; never a number not listed):\n${cap(topicText || "none", 1800)}`,
      note ? `Extra note from the app: ${cap(note, 600)}` : "",
    ].filter(Boolean).join("\n");
    const slim = [
      { role: "system", content: toParent ? `${PERSONA_PARENT}\n\n${GUARDRAILS}\n\nWHAT YOU KNOW RIGHT NOW:\n${slimFacts}`
          : `${PERSONA_CHILD}\n\n${GUARDRAILS}\n\n${SHAPE}\n\nWHAT YOU KNOW RIGHT NOW:\n${slimFacts}` },
      body.messages[1],
      ...history.slice(-6).map((m) => ({ ...m, content: cap(m.content, 700) })),
    ];
    const r = await llmFetch("child", { body: JSON.stringify({ ...body, slim }),
    });
    if (!r.ok) return json({ error: "model call failed", detail: await r.text() }, 502);

    const body2 = await r.json();
    let reply = unfence(body2?.choices?.[0]?.message?.content ?? "");
    if (!reply) return json({ error: "empty reply" }, 502);

    const before = reply;
    for (const [re, to] of BANNED) reply = reply.replace(re, to);
    reply = reply.replace(/\s{2,}/g, " ").replace(/\s+([.,!?])/g, "$1").trim();
    if (before !== reply) console.warn("coach reply mentioned a removed feature; cleaned");

    // the guard: a reply that denies what the context shows is not sent
    const env = isParentTurn ? envelope : childEnvelope;
    let verdict = checkReply(reply, env);
    if (!verdict.ok) {
      console.warn("reply contradicted the context:", verdict.reason);
      try {
        const fix = await llmFetch("child", { body: JSON.stringify({
            ...body,
            messages: [
              ...(body.messages ?? []),
              { role: "assistant", content: reply },
              { role: "user", content: verdict.correction },
            ],
          }),
        });
        if (fix.ok) {
          const b3 = await fix.json();
          const second = unfence(b3?.choices?.[0]?.message?.content ?? "");
          const again = second ? checkReply(second, env) : { ok: false };
          if (second && again.ok) { reply = second; verdict = again; }
        }
      } catch (e) { console.error("coach-chat correction pass failed:", String((e as Error)?.message ?? e)); }

      if (!verdict.ok) {
        // still wrong: say the truth in her voice rather than send the denial
        reply = `${env.sections.find((x) => x.key === "library")?.body ?? ""}\n\n` +
                `${env.sections.find((x) => x.key === "bank")?.body ?? ""}`.trim();
      }
    }

    // the second guard (redundancy behind the manual, G6): a reply to HIM never states the answer to the question on
    // his screen, unless he has just said it himself. A reply that does is rewritten once; if it still does, he gets
    // a safe first-step question instead.
    if (!toParent) {
      const full = (screenMethod.match(/\(answer: ([^)]+)\)/)?.[1] ?? "").trim();
      const key = full.match(/^-?\$?\d[\d,]*(\.\d+)?(\/\d+)?/)?.[0]?.replace(/^\$/, "") ?? full;   // "63 cm²" is given away by "63"
      const said = (t: string) => key && new RegExp(`(^|[^0-9a-z/.])${key.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}([^0-9a-z/.%]|$)`, "i").test(String(t ?? ""));
      const lastHis = String([...(messages as any[])].reverse().find((m) => m.role === "atharv")?.content ?? "");
      // only what he will see counts: her hidden "check" working holds the answer on purpose
      const seen = reply.trim().startsWith("{") ? String(looseParse(reply).say ?? "") : reply;
      if (key && key.length <= 24 && said(seen) && !said(lastHis) && !said(String(onScreen?.prompt ?? ""))) {
        console.warn("reply gave away the answer to the question on screen; rewriting");
        let fixed = "";
        try {
          const fx = await llmFetch("child", { body: JSON.stringify({ ...body, messages: [...(body.messages ?? []),
            { role: "assistant", content: reply },
            { role: "user", content: `NO-GO: that reply gives away the answer (${key}). Rewrite it: same warmth, one small step or one question, and do not state ${key} or anything equal to it.` }] }) });
          if (fx.ok) fixed = unfence(String((await fx.json())?.choices?.[0]?.message?.content ?? ""));
        } catch (e) { console.error("answer guard rewrite failed:", e); }
        reply = fixed && !said(fixed) ? fixed : "Let's take it one step at a time. What is the first thing the question asks you to find?";
      }
    }

    // her JSON, kept: the reply branch below needs its "start" and "log" (22 Dec: for five weeks the reply was replaced
    // by its "say" first, so her start was never read — "yes" to the warm-up opened whatever the fallback guessed)
    let parsedJ: Record<string, any> | null = null;
    reply = liftTrailingJson(reply);
    if (reply.trim().startsWith("{")) {
      const j = looseParse(reply);
      parsedJ = j;

      if (j.say) reply = String(j.say).trim();
      if (!reply) reply = "Sorry — I lost that one. Say it again, a little slower.";
      if (mode === "summary" && Array.isArray(j.notebook) && j.notebook.length) {
        const { error: nbErr } = isQA ? { error: null } : await admin.rpc("add_coach_notes", { p_student: user.id, p_notes: j.notebook });
        if (nbErr) console.error("notebook write failed:", nbErr.message);
      }
      if (mode !== "reply" && mode !== "decide" && j.say) {
        // a parent's conversation is kept by the app in the parent thread — never in his (23 Dec)
        if (!isParentTurn) await write("chat_messages").insert({
          student_id: user.id, role: "coach", body: String(j.say), thread: (mode === "weekly" || mode === "parent-weekly") ? "parent" : "child",
          meta: { mode, track },
        });
        return json({ reply: cleanSay(toParent ? await boardTokens(String(j.say)) : String(j.say)) });
      }
    }

    // a reply may carry a note about work done away from the app
    if (mode === "reply" && (parsedJ?.say || reply.trim().startsWith("{"))) {
      {
        const j = parsedJ?.say ? parsedJ : looseParse(reply);
        if (newSitting && hello && !/^\s*(hi|hello|hey|good (morning|afternoon|evening)|hello again)\b/i.test(String(j.say ?? ""))) j.say = `${hello} ${String(j.say ?? "").trim()}`.trim();
        if (j.say) {
          if (j.log && (j.log.note || j.log.minutes || j.log.confidence)) {
            await write("self_reports").insert({
              student_id: user.id,
              minutes: Number(j.log.minutes) || 0,
              note: String(j.log.note ?? "").slice(0, 400),
              confidence: Number.isFinite(j.log.confidence) ? Math.min(5, Math.max(1, j.log.confidence)) : null,
              topics: Array.isArray(j.log.topics) ? j.log.topics.slice(0, 6).map(String) : null,
            });
          }
          await write("chat_messages").insert({
            student_id: user.id, role: "coach", body: String(j.say), meta: { mode, track },
          });
          const dbt = j.doubt && typeof j.doubt === "object" ? j.doubt : null;
          if (dbt && String(dbt.about ?? "").trim() && !isQA) {
            const ch = Number(dbt.chapter);
            const { error: dErr } = await admin.from("chat_doubts").insert({ student_id: user.id,
              about: String(dbt.about).trim().slice(0, 160), chapter: topicMap[ch] ? ch : null });
            if (dErr) console.error("doubt save failed:", dErr.message);
          }
          const be = boardEntry(j.board);
          if (be && !isQA) {
            const { error: bErr } = await admin.from("quick_ref").upsert({ student_id: user.id, ...be, source: "ananya" },
              { onConflict: "student_id,title", ignoreDuplicates: true });
            if (bErr) console.error("board save failed:", bErr.message);
          }
          if (warmupDue && WARMUP_DONE.test(String(j.say)) && !isQA) {
            const melToday = new Date().toLocaleDateString("en-CA", { timeZone: "Australia/Melbourne" });
            await admin.from("warmup_days").upsert({ student_id: user.id, day: melToday }, { onConflict: "student_id,day", ignoreDuplicates: true }).then(() => {}, () => {});
          }
          let start: any = j.start && typeof j.start === "object" && j.start.action ? j.start : fallbackStart();
          // her words are about the warm-up but the button would open a topic: the warm-up it is
          if (start && start.action !== "warmup" && warmupDue && saidYes && (WARM_WORDS.test(String(j.say ?? "")) && /warm-?\s?up|tables?/i.test(String(j.say ?? "")) || warmupFromTalk()))
            start = { action: "warmup", chapter: null };
          // he said yes to writing: the button opens the writing page, whatever topic the reply named
          if (start && start.action === "quest" && saidYes && writingFromTalk()) start = { action: "writing", chapter: writingFromTalk() };
          if (start && start.action === "writing") {
            const n = Number(start.chapter);
            if (!topicMap[n] || topicMap[n].subject !== "writing") start = { action: "quest", chapter: null };
          }
          if (start && start.action === "quest" && topicMap[Number(start.chapter)]?.subject === "writing") {
            start = { ...start, action: "writing" };   // a writing topic is written, never served as questions
          }
          if (start && start.action === "quest" && !Number(start.chapter)) {
            start = { ...start, chapter: topicFromTalk() ?? weakestTopic() };
          }
          if (start && start.action === "quest") {
            const n = Number(start.chapter);
            // a chapter that is not an official topic (or a stale plan number) is never put on his button
            if (!topicMap[n] && !paperChapters.has(n)) start = { ...start, chapter: null };
          }
          if (start?.chapter && (topicMap[Number(start.chapter)] || paperTitle[Number(start.chapter)])) {
            const t = topicMap[Number(start.chapter)];
            start = { ...start, title: t ? t.title : paperTitle[Number(start.chapter)], exam: t?.exam ?? null };
          }
          return json({ reply: String(j.say).replace(/\\n/g, "\n"), logged: !!j.log, start });
        }
      }
    }

    // the decision comes back as JSON: hand the app both the instruction and the words
    if (mode === "decide") {
      {
        const j = looseParse(reply);
        const action = ["quest", "drill", "quiz", "paper", "mock", "placement", "rest"].includes(j.action) ? j.action : "quest";
        const plan = {
          action,
          chapter: Number.isFinite(j.chapter) ? j.chapter : (c.chapter ?? null),
          minutes: Number.isFinite(j.minutes) ? j.minutes : 30,
        };
        const say = String(j.say ?? "").trim() || "Let's get going.";
        // 23 Dec: dozens of bare "Let's get going." lines filled his chat history — an empty answer is not kept
        if (String(j.say ?? "").trim()) await write("chat_messages").insert({
          student_id: user.id, role: "coach", body: say, thread: "child",
          meta: { mode, track, plan },
        });
        return json({ reply: cleanSay(say), plan });
      }
    }

    // a reply to a parent was saved twice — once here into HIS thread, once by the app into the parent's — so she read
    // her own notes to Mum as part of his conversation ("where we are", the review, the opening) (23 Dec). The app keeps
    // a parent's conversation; a weekly report goes to the parent's thread; only his conversation goes to his.
    const parentFacing = isParentTurn || mode === "weekly" || mode === "parent-weekly";
    if (!isParentTurn) await write("chat_messages").insert({
      student_id: user.id, role: "coach", body: reply, thread: parentFacing ? "parent" : "child",
      meta: { mode, track, chapter: chapter ?? c.chapter ?? null },
    });

    if (mode === "weekly" || mode === "parent-weekly") {
      const { data: prof } = await admin.from("profiles").select("student_id").eq("student_id", user.id).single();
      if (prof) {
        const d = new Date();
        const monday = new Date(d.setDate(d.getDate() - ((d.getDay() + 6) % 7)));
        await write("weekly_reports").upsert({
          student_id: user.id,
          week_start: monday.toISOString().slice(0, 10),
          body: reply,
        }, { onConflict: "student_id,week_start" });
      }
    }

    if (reply.trim().startsWith("{")) {
      const j = looseParse(reply);
      if (j.say) reply = String(j.say).trim();
      if (!reply) reply = "Sorry — I lost that one. Say it again, a little slower.";
      else reply = reply.replace(/^\{|\}$/g, "").replace(/"(say|log)"\s*:\s*/g, "").replace(/"/g, "").trim();
    }
    let title = "";
    if (reply.trim().startsWith("{")) {
      const j = looseParse(reply);
      if (j.title) title = String(j.title).slice(0, 80);
    }
    if (newSitting && hello && !/^\s*(hi|hello|hey|good (morning|afternoon|evening)|hello again)\b/i.test(reply)) reply = `${hello} ${reply}`;
    if (toParent) reply = await boardTokens(reply);
    return json({ reply: cleanSay(reply), title, start: fallbackStart() });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { ...CORS, "content-type": "application/json" },
  });
}
