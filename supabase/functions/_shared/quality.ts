// _shared/quality.ts — one place for the rule that decides whether a question may be shown.
//
// It used to live in three functions (make-questions, parse-page, train-coach) and would have
// drifted. Now every writer imports this and calls the same two functions.

import { ask, jsonIn } from "./mod.ts";

export const SOLVE = `You check a maths question before it is given to an 11-year-old. Work it out yourself.

Read it on its own, with no extra information. Then answer:
- "solvable": YES only if it states everything needed and leads to exactly one answer. NO if a quantity is
  mentioned without saying which object it belongs to, if a drawing or table is referred to but not shown,
  if two answers are possible, or if the numbers contradict each other.
- "answer": your own final answer, worked out step by step in your head — just the value (with its unit if any).
  If there are options, give the text of the one correct option. Empty when NO.
- "why": one short sentence naming the gap. Empty when YES.

Be strict. A question that cannot be answered, or whose stored answer is wrong, is worse than no question.
Reply with JSON only: {"solvable":"YES","answer":"","why":""}`;

const FIG_WORD = /\b(picture|diagram|figure|table|chart|graph|drawing|image|shown|below)\b/i;

/** ok: may be shown. retry: the checker did not answer — NOT a rejection (shell §6.3), try again later */
export type Verdict = { ok: boolean; why: string; retry?: boolean; answer?: string };

/** "B) 18 cm", "18cm", "18" and " 18 " are the same answer */
export function sameAnswer(a: unknown, b: unknown): boolean {
  const norm = (x: unknown) => String(x ?? "").toLowerCase()
    .replace(/^\s*\(?[a-e][).:]\s+/i, "")                      // a leading option letter
    .replace(/[−–—]/g, "-").replace(/×/g, "*").replace(/²/g, "^2").replace(/³/g, "^3")
    .replace(/\^/g, "")                                          // x^2 and x2 are the same here
    .replace(/(km\/h|m\/s|cm\^?2|m\^?2|cm\^?3|cm|mm|km|kg|ml|litres?|l|g|seconds?|secs?|s|minutes?|mins?|min|hours?|hrs?|h|°|degrees?|%|dollars?)\b/g, "")
    .replace(/[\s,$°%()]/g, "")
    .replace(/\.0+$/, "");
  const x = norm(a), y = norm(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const frac = (t: string) => { const m = t.match(/^(-?\d+)\/(\d+)$/); return m ? Number(m[1]) / Number(m[2]) : NaN; };
  const val = (t: string) => Number.isFinite(Number(t)) ? Number(t) : frac(t);
  const vx = val(x), vy = val(y);
  if (Number.isFinite(vx) && Number.isFinite(vy)) return Math.abs(vx - vy) < 1e-9;
  // the same numbers in the same order, worded differently: "27" and "27 pens", "9" and "x = 9",
  // "Med: 9; Rng: 13" and "Median 9, range 13", "40°" and "x = 40". A different number is never the same answer.
  const nums = (t: unknown) => (String(t ?? "").replace(/[−–—]/g, "-").replace(/(\d),(?=\d{3}\b)/g, "$1")
    .match(/-?\d+(?:\.\d+)?(?:\/\d+)?/g) ?? []).map((n) => n.includes("/") ? Number(n.split("/")[0]) / Number(n.split("/")[1]) : parseFloat(n));
  const na = nums(a), nb = nums(b);
  return na.length > 0 && na.length === nb.length && na.every((v, i) => Math.abs(v - nb[i]) < 1e-9);
}

/**
 * May this question be shown? It must be answerable from its words alone, and — when a stored answer is given —
 * an independent solve must reach that same answer. The checker never sees the stored answer.
 */
export async function checkQuestion(text: string, hasFigure: boolean, expected?: string, options?: string[]): Promise<Verdict> {
  const q = String(text ?? "").trim();
  if (!q) return { ok: false, why: "empty question" };

  // it points at a drawing, and no drawing came with it
  if (FIG_WORD.test(q) && !hasFigure) return { ok: false, why: "it refers to a drawing that is not there" };

  const opts = Array.isArray(options) && options.length ? `\nOptions: ${options.join(" | ")}` : "";
  try {
    const v = jsonIn(await ask(SOLVE, `Question: ${q}${opts}`, 0, 1200));
    if (!v) return { ok: false, retry: true, why: "the checker did not answer — it will be tried again" };
    if (String(v.solvable).toUpperCase() !== "YES") {
      return { ok: false, why: String(v.why ?? "it cannot be answered as written") };
    }
    const mine = String(v.answer ?? "").trim();
    if (expected !== undefined && String(expected).trim()) {
      if (!mine) return { ok: false, retry: true, why: "the checker gave no answer — it will be tried again" };
      if (!sameAnswer(mine, expected)) {
        return { ok: false, answer: mine, why: `an independent solve gave ${mine.slice(0, 60)}, but the stored answer is ${String(expected).slice(0, 60)}` };
      }
    }
    return { ok: true, why: "", answer: mine };
  } catch (_) {
    return { ok: false, retry: true, why: "the checker did not answer — it will be tried again" };
  }
}

export const REVIEW = `You are the second, independent reviewer of a question for an 11-year-old (Year 6) sitting an
Australian scholarship test. Someone else wrote it and a third person solved it; you look for anything that would make
it unfair, confusing or wrong. Fail it if ANY of these is true:
- more than one answer could be argued for, or the stored answer is not the single correct one;
- a number, unit, name or condition needed to answer is missing, or the numbers contradict each other;
- the wording would confuse a careful 11-year-old (double negatives, a word he would not know without it being
  explained, a sentence that can be read two ways);
- options: not exactly one correct option, two options mean the same thing, or the correct one stands out for a
  reason other than the maths/reasoning;
- the answer is not in the form the question asks for (units, simplest form, rounding);
- reading: the answer is not supported by the passage, or needs knowledge from outside it;
- it is not suitable for a child (scary, violent, adult, unkind, about money he has, about real people), or it is
  not the topic it is filed under.
Reply with JSON only: {"pass":true,"why":""} — "why" names the problem in one sentence when pass is false.`;

/** the second key (no question goes in on one check alone): an independent reviewer looks for ambiguity,
 *  missing data, bad options, the wrong form of answer, and anything unsuitable for a child */
export async function reviewQuestion(q: string, answer: string, method: string, options?: string[], topic = ""): Promise<Verdict> {
  try {
    const opts = Array.isArray(options) && options.length ? `\nOptions: ${options.join(" | ")}` : "";
    const v = jsonIn(await ask(REVIEW, `Topic: ${topic}\nQuestion: ${q}${opts}\nStored answer: ${answer}\nMethod: ${method}`, 0, 600));
    if (!v) return { ok: false, retry: true, why: "the reviewer did not answer — it will be tried again" };
    return v.pass === true || String(v.pass).toLowerCase() === "true" ? { ok: true, why: "" } : { ok: false, why: String(v.why ?? "the reviewer found a problem") };
  } catch (_) {
    return { ok: false, retry: true, why: "the reviewer did not answer — it will be tried again" };
  }
}

/** check a batch, and report what was kept and what was held back */
export async function checkBatch(rows: Array<{ q: string; hasFigure?: boolean }>) {
  const results: Verdict[] = [];
  for (const r of rows) results.push(await checkQuestion(r.q, !!r.hasFigure));
  return {
    results,
    kept: results.filter((r) => r.ok).length,
    held: results.filter((r) => !r.ok).length,
  };
}

/** the one status a question can carry, and the note that explains it */
export function verdictColumns(v: Verdict, clearedAgainstOfficial = false) {
  // a non-answer is not a rejection: it goes back to draft and is tried again
  const status = v.retry ? "draft" : !v.ok ? "failed" : clearedAgainstOfficial ? "cleared" : "provisional";
  return { status, status_note: v.ok ? null : v.why, status_at: new Date().toISOString() };
}

/** the same transition, made through the one function that owns it */
export async function setStatus(admin: any, chapter: number, idx: number, status: string, note?: string) {
  await admin.rpc("set_question_status", { p_chapter: chapter, p_idx: idx, p_status: status, p_note: note ?? null });
}
