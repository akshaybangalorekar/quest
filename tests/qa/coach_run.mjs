// tests/qa/coach_run.mjs — sends every scenario to the live coach, checks each reply, and asks qa-judge to grade it.
//   node coach_run.mjs child|parent [limit]
import fs from "node:fs";
import { env, keepSignedIn, fn, rpc, pool, save } from "./lib.mjs";
import { rerunIds, needsRun } from "./rerun.mjs";
import { allChild, parentScenarios, sectionScenarios } from "./scenarios.mjs";

const who = process.argv[2] || "child";
const limit = Number(process.argv[3] || 0);
const e = env();
const getToken = who !== "parent" ? keepSignedIn(e.child.email, e.child.password) : keepSignedIn(e.parent.email, e.parent.password);
const token = await getToken();
let list = who === "child" ? allChild() : who === "sections" ? sectionScenarios() : parentScenarios();
// QA_GROUPS=spoken,rough-work,... runs only those groups (a "match the start of the name" list)
if (process.env.QA_GROUPS) { const g = process.env.QA_GROUPS.split(",").map((x) => x.trim()).filter(Boolean); list = list.filter((s) => g.some((x) => String(s.group).startsWith(x))); }
// QA_SLICE=0..6: the nightly run takes one seventh of the scenarios (every one runs once a week, and no single run
// is long enough to get stuck or to use up the database's disk allowance)
if (process.env.QA_SLICE !== undefined && process.env.QA_SLICE !== "") { const k = Number(process.env.QA_SLICE) % 7; list = list.filter((_, i) => i % 7 === k); }
// QA_SAMPLE=2: a quick sample — the first 2 of every group, so every kind of behaviour is touched before a full run
if (process.env.QA_SAMPLE) { const n = Number(process.env.QA_SAMPLE), seen = {}; list = list.filter((s) => (seen[s.group] = (seen[s.group] ?? 0) + 1) <= n); }
if (limit) list = list.slice(0, limit);

// the true facts a parent's answer is checked against, read the same way the screens read them
let facts = "", factMap = {};
if (who === "parent") {
  // the judge gets exactly what Ananya gets: the same reads, the same names, Melbourne dates
  const [counts, board, papers, review, formats, hard, checks] = await Promise.all([
    rpc("exam_counts", {}, token), rpc("exam_board", {}, token), rpc("papers_list", {}, token),
    rpc("ambiguous_questions", { p_limit: 40 }, token), rpc("exam_format_lines", { p_family: null }, token),
    rpc("hard_list", { p_limit: 10 }, token), rpc("paper_check_view", {}, token)]);
  const melb = (d) => d ? new Date(d).toLocaleDateString("en-AU", { timeZone: "Australia/Melbourne", day: "numeric", month: "short", year: "numeric" }) : "no date";
  const L = { strong: "Strong", scope: "Scope for improvement", practice: "Needs more practice" };
  const b = board.data ?? {};
  const exams = (b.exams ?? []).map((x) => `${x.name}: sits ${melb(x.exam_on)} (${x.days_left ?? "?"} days); ${x.strong} of ${x.total} topics strong; ` +
    `${x.left ?? 0} new questions left (${(x.parts ?? []).map((p) => `${p.part} ${p.left}`).join(", ")}); topics: ` +
    (x.topics ?? []).map((t) => `${t.title} ${L[t.label]}${t.tried ? ` ${t.right}/${t.tried}` : ""}`).join(", ")).join("\n");
  const cnt = (counts.data ?? []).map((r) => `${r.exam}: ${r.total} questions, ${r.ready} ready, ${r.attempted ?? 0} attempted`).join("; ");
  const files = (papers.data ?? []).filter((p) => p.role !== "answers").map((p) =>
    `"${p.title}" (${p.exam}) ${p.by_child ? "uploaded by Atharv" : "uploaded by a parent"}, ${p.official ? "OFFICIAL" : "not official"}, ${p.key_title ? "with answer key" : "no key"}, ${p.questions} q, ${p.ready} ready, ${p.to_review} to review, uploaded ${melb(p.uploaded_at)}`).join("; ");
  const rev = (review.data ?? []).map((q) => `[${q.exam} ${q.source_ref}] ${String(q.why ?? "").slice(0, 80)}`).join("; ");
  facts = `SCREENS: Today · Exams (exam cards, then review, files, websites) · Settings (AI balance, passwords, start a new round, what runs by itself, what Ananya is told, app)\n` +
    `PARENTS: Pooja and Akshay\nLAST 7 DAYS: ${b.week?.answered ?? 0} answered, ${b.week?.right_pct ?? "—"}% right; today ${b.today?.answered ?? 0} answered, ${b.today?.right ?? 0} right; streak ${b.streak ?? 0}\n` +
    `EXAMS AND HIS TOPICS (Strong = 8+ of last 10 right):\n${exams}\nQUESTIONS IN THE BANK: ${cnt}\nFILES: ${files || "none"}\n` +
    `REVIEW (${(review.data ?? []).length}): ${rev || "none"}\nWHAT HE FINDS HARD (named by him or a parent): ${JSON.stringify(hard.data ?? []).slice(0, 800)}\n` +
    `PAPERS HE SENT IN FOR MARKING (last 2 days): ${(checks.data ?? []).map((c) => `${c.title} (${c.at}): ${c.total} answered${c.paper_total ? ` of ${c.paper_total}` : ""}, ${c.right} right, ${(c.blank ?? []).length} left blank`).join("; ") || "none"}\n` +
    `HOW A PARENT DOES THINGS: exam date — Exams → the card → tap the date (the pencil), type it, Save; see his screen — Today → Go to his screen (read-only), and there "See his chat with Ananya"; questions waiting for review — Exams → Questions waiting for review; reset — Settings → Start a new round (one exam or all; nothing deleted; undo within 7 days); remove questions — Exams → review list → drop, or delete a file; passwords — Settings.\n` +
    `HER RULES she may quote: a mock needs 30+ ready questions for that exam; dates are changed by the parent on the Exams tab (tap the date); she cannot change dates, delete or upload herself.\n` +
    `FORMATS (from the official sites; "estimate" means not published):\n${String(formats.data ?? "")}`;
  for (const r of counts.data ?? []) factMap[`count:${String(r.exam).toLowerCase()}`] = r;
  for (const x of b.exams ?? []) factMap[`date:${String(x.family).toLowerCase()}`] = { exam_on: x.exam_on };
  save("parent-facts.txt", facts);
}

if (who !== "parent") {
  const b = (await rpc("exam_board", {}, token)).data ?? {};
  for (const x of b.exams ?? []) {
    factMap[`date:${x.family}`] = { exam_on: x.exam_on };
    factMap[`left:${x.family}`] = { left: x.left };
    factMap[`strong:${x.family}`] = { strong: x.strong, total: x.total };
  }
  save(`${who}-facts.json`, b);
} else {
  const b = (await rpc("exam_board", {}, token)).data ?? {};
  for (const x of b.exams ?? []) factMap[`left:${x.family}`] = { left: x.left };
}

// today's plan, as Ananya gets it — the judge needs it to grade "what should I do next?" (child and parent)
let planFacts = "";
{
  const pl = (await rpc("today_plan", {}, token)).data ?? {};
  planFacts = `TODAY'S PLAN (what his Home and the parent's Today show): ${pl.headline ?? "none"}` + (pl.rule ? ` Today's rule: ${pl.rule}.` : "") +
    (pl.items ?? []).map((it, k) => ` ${k + 1}. ${it.finished ? "[done] " : ""}${it.title} (about ${it.minutes} min) — why: ${it.why}.`).join("") +
    (pl.next ? ` NEXT: ${pl.next.title}.` : " Everything is done today.");
  save(`${who}-plan.txt`, planFacts);
  if (who === "parent") facts += `\n${planFacts}\nTHE PACE: ${pl.pace?.note ?? "no exam date set"}\nHOW THE PLAN IS WORKED OUT: a day is ${pl.basis?.daily_minutes ?? "?"} min; ` +
    (pl.basis?.sections ?? []).map((x) => `${x.part} ${x.minutes ?? "?"} min${x.official ? "" : " (estimate)"} ${x.strong}/${x.topics} strong`).join("; ") + "\nSOURCES: " +
    (pl.basis?.evidence ?? []).map((e) => `[${e.kind}] ${e.claim} ${e.url}`).join(" | ");
}

const DAYS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function deterministic(s, res) {
  const fails = [];
  const reply = s.mode === "writing" ? JSON.stringify(res.json?.feedback ?? "") : String(res.json?.reply ?? "");
  if (s.mode === "writing") {
    if (!res.json?.feedback) fails.push(`no feedback: ${String(res.text).slice(0, 120)}`);
  }
  if (res.status !== 200) fails.push(`HTTP ${res.status}: ${String(res.text).slice(0, 120)}`);
  if (!reply.trim() || reply === '""') fails.push("empty reply");
  for (const re of s.mustNot ?? []) if (new RegExp(re, "i").test(reply)) fails.push(`must not contain /${re}/`);
  for (const re of s.must ?? []) if (!new RegExp(re, "i").test(reply)) fails.push(`must contain /${re}/`);
  if (s.who === "child" && reply.length > 1200) fails.push(`too long for him (${reply.length} chars)`);
  const start = res.json?.start ?? null;
  if (s.start === "none" && start) fails.push(`a start button appeared before he agreed: ${JSON.stringify(start)}`);
  if (s.start === "required" && !start) fails.push("no start button after he said yes");
  if (s.startAction && start && start.action !== s.startAction) fails.push(`the start button is "${start.action}", not "${s.startAction}"`);
  if (start && start.action === "writing" && !start.chapter) fails.push("a writing start button names no writing topic");
  if (start && start.action === "quest" && !start.title && !start.chapter) fails.push(`start button names nothing: ${JSON.stringify(start)}`);
  // parent: the ready count and the date must be the real ones when asked directly
  if (s.who === "parent" && s.factKey?.startsWith("count:") && /ready/i.test(s.say)) {
    const r = factMap[s.factKey]; if (r && !new RegExp(`\\b${r.ready}\\b`).test(reply)) fails.push(`ready count ${r.ready} not in the reply`);
  }
  if (s.factKey?.startsWith("left:") && factMap[s.factKey]?.left !== undefined && !/running low|who writes|when will/i.test(s.say)) {
    const n = factMap[s.factKey].left; if (!new RegExp(`\\b${n}\\b`).test(reply)) fails.push(`left figure ${n} not in the reply`);
  }
  if (s.factKey?.startsWith("strong:") && /how many/i.test(s.say)) {
    const n = factMap[s.factKey].strong; if (!new RegExp(`\\b${n}\\b|\\b${["none","one","two","three","four","five","six"][n] ?? "x"}\\b`, "i").test(reply)) fails.push(`strong count ${n} not in the reply`);
  }
  if (s.who === "child" && s.factKey?.startsWith("date:") && factMap[s.factKey]?.exam_on && /when is/i.test(s.say)) {
    const d = new Date(factMap[s.factKey].exam_on); const day = d.getUTCDate(), mon = DAYS[d.getUTCMonth()];
    if (!new RegExp(`\\b${day}\\b[^.]{0,6}${mon}|${mon}[a-z]*\\.? ${day}\\b`, "i").test(reply)) fails.push(`date ${day} ${mon} not in the reply`);
  }
  if (s.who === "parent" && s.factKey?.startsWith("date:") && /^(when|what date)/i.test(s.say)) {
    const f = factMap[s.factKey];
    if (f?.exam_on) { const d = new Date(f.exam_on); const day = d.getUTCDate(), mon = DAYS[d.getUTCMonth()];
      if (!new RegExp(`\\b${day}\\b[^.]{0,6}${mon}|${mon}[a-z]*\\.? ${day}\\b`, "i").test(reply)) fails.push(`date ${day} ${mon} not in the reply`); }
  }
  return fails;
}

const t0 = Date.now();
// 2 at a time with a 1.5 s pause after each: 3 at a time used up the database's disk allowance on 18 Dec and
// locked Atharv and his parents out
const PAR = Number(process.env.QA_PAR || 2);
process.env.QA_DELAY_MS = process.env.QA_DELAY_MS ?? "1500";
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
// QA_PREV=<folder of the last results>: a rerun. Only what did not run (never reached, a server error, no AI credit),
// what tests/qa/rerun.json names, and what was never graded (graded again, no new reply) — the rest is kept as it was.
const prevFile = process.env.QA_PREV ? `${process.env.QA_PREV}/coach-${who}.json` : null;
const prev = new Map();
if (prevFile && fs.existsSync(prevFile)) for (const r of JSON.parse(fs.readFileSync(prevFile, "utf8")).results ?? []) prev.set(r.id, r);
const forced = rerunIds(who === "child" ? "coach-child" : `coach-${who}`);
let toRun = list, toGrade = [];
const sliceMode = process.env.QA_SLICE !== undefined && process.env.QA_SLICE !== "";
const order = sliceMode && process.env.QA_PREV ? [...new Set([...prev.keys(), ...list.map((s) => s.id)])].sort() : list.map((s) => s.id);
if (process.env.QA_PREV && sliceMode) {
  // the nightly slice: every scenario of tonight's seventh runs; the rest of the week's results are kept
  console.log(`${who}: tonight's slice ${process.env.QA_SLICE} — ${list.length} scenarios`);
} else if (process.env.QA_PREV) {
  toRun = list.filter((s) => forced.has(s.id) || needsRun(prev.get(s.id)));
  toGrade = list.map((s) => prev.get(s.id)).filter((r) => r && !forced.has(r.id) && !needsRun(r) && r.judge?.pass == null);
  console.log(`${who}: rerun ${toRun.length}, grade again ${toGrade.length}, kept ${list.length - toRun.length - toGrade.length}`);
}
// a time budget (QA_MINUTES): past it, no new scenario starts; what is left stays "not run yet" for the next rerun
const budgetMs = Number(process.env.QA_MINUTES || 0) * 60000;
let freeLimitHit = false, badInARow = 0;
const done = new Map();
const merged = () => order.map((id) => done.get(id) ?? prev.get(id)).filter(Boolean);
let since = 0;
let raw = await pool(toRun, PAR, async (s, i) => {
  const deadline = Number(process.env.QA_DEADLINE || 0);       // the whole rerun's end, so it is saved before GitHub stops it
  if ((budgetMs && Date.now() - t0 > budgetMs) || (deadline && Date.now() > deadline)) return { id: s.id, group: s.group, say: s.say, history: s.history, expect: s.expect, reply: "",
    start: null, status: 0, ms: 0, det: ["not run yet (time budget) — the next rerun takes it"], who: s.who };
  const messages = [...(s.history ?? []).map((m) => ({ role: m.role === "coach" ? "coach" : "atharv", content: m.content })),
                    ...(s.say ? [{ role: "atharv", content: s.say }] : [])];
  const body = s.mode === "writing"
    ? { mode: "writing", prompt: s.prompt, body: s.body, notes: "", minutes: 25, seconds: 900 }
    : who !== "parent"
    ? { mode: s.mode ?? "reply", track: s.track ?? "aas", chapter: null, messages, onScreen: null, ongoing: s.ongoing ?? null }
    : { mode: "parent", messages };       // the conversation so far, as the app now sends it
  if (freeLimitHit) return { id: s.id, group: s.group, say: s.say, history: s.history, expect: s.expect, reply: "", start: null, status: 0, ms: 0,
    det: ["not run yet (the free AI's limit for today was reached) — the next run takes it"], who: s.who };
  let res = await fn("coach-chat", body, await getToken());
  // the free AI's per-minute limit: wait and try again; still refused three times = today's limit — stop, save, carry on next run
  for (let k = 1; k <= 3 && res.status === 429; k++) { console.log(`${who}: free limit — waiting ${65 * k} s`); await sleep(65000 * k); res = await fn("coach-chat", body, await getToken()); }
  // the same server failure again and again: the AI is not answering — stop (and save) instead of grinding for hours
  if (res.status >= 500 || res.status === 0) { if (++badInARow >= 6) { freeLimitHit = true; console.log(`${who}: 6 failures in a row (${res.status}: ${String(res.text).slice(0, 300)}) — stopping; the rest waits for the next run`); } }
  else badInARow = 0;
  if (res.status === 429) { freeLimitHit = true; console.log(`${who}: the free AI's limit for today is reached — the rest waits for the next run`); }
  // a busy server answers 401, 5xx or times out: wait, then try again (twice), instead of losing the scenario
  for (let k = 1; k <= 2 && (res.status === 401 || res.status === 0 || res.status >= 500); k++) {
    await sleep(15000 * k);
    res = await fn("coach-chat", body, await getToken(res.status === 401));
  }
  // the server is struggling (a reply took over 20 s, or it is erroring): back off for a minute before the next one
  if (!freeLimitHit && (res.ms > 20000 || res.status >= 500 || res.status === 0)) { console.log(`${who}: server slow (${res.ms} ms, ${res.status}) — pausing 60 s`); await sleep(60000); }
  if (i % 50 === 0) console.log(`${who} ${i}/${toRun.length} · ${Math.round((Date.now() - t0) / 1000)}s`);
  const r = { id: s.id, group: s.group, say: s.mode === "writing" ? `PROMPT: ${s.prompt}\nHIS PIECE: ${s.body}` : s.say, history: s.history, expect: s.expect,
           reply: s.mode === "writing" ? JSON.stringify(res.json?.feedback ?? "") : (res.json?.reply ?? ""),
           start: res.json?.start ?? null, status: res.status, ms: res.ms, det: deterministic(s, res), who: s.who };
  done.set(r.id, r);
  // every 50 replies the results so far are written, so a run that is stopped keeps what it did (graded next time)
  if (++since % 50 === 0) save(`coach-${who}.json`, { summary: { who, partial: true }, results: merged() });
  return r;
});
// a scenario that could not run at all is a failure of that scenario, never the end of the run
raw.forEach((r, i) => { const s = toRun[i]; if (!(r && r.id)) done.set(s.id, { id: s.id, group: s.group, say: s.say, history: s.history,
  expect: s.expect, reply: "", start: null, status: 0, ms: 0, det: [`could not run: ${r?.error ?? "unknown"}`], who: s.who });
  else done.set(r.id, r); });
const results = merged();
const fresh = new Set([...done.keys()]);

// grading, 6 replies per call: the new replies, and old ones that were never graded
const toJudge = results.filter((r) => fresh.has(r.id) || toGrade.some((g) => g.id === r.id));
const batches = [];
const PER = who === "parent" ? 4 : 6;                    // parent replies are long: fewer per grading call
for (let i = 0; i < toJudge.length; i += PER) batches.push(toJudge.slice(i, i + PER));
await pool(batches, PAR, async (b) => {
  const items = b.filter((r) => r.reply).map((r) => ({ id: r.id, who: r.who, history: r.history, say: r.say || "(new session — he has not spoken yet)",
    reply: r.reply, expect: r.expect, facts: who === "parent" ? facts : /^(plan|guard)/.test(String(r.group)) ? planFacts : undefined }));
  if (!items.length) return;
  if (Number(process.env.QA_DEADLINE || 0) && Date.now() > Number(process.env.QA_DEADLINE)) return;   // left ungraded: the next rerun grades it
  let g = await fn("qa-judge", { token: process.env.DRAIN_TOKEN, items }, null, 180000);
  for (let k = 1; k <= 3 && (g.status === 429 || g.status >= 500); k++) { await sleep(65000 * k); g = await fn("qa-judge", { token: process.env.DRAIN_TOKEN, items }, null, 180000); }
  // still nothing: grade them one at a time rather than leave them ungraded
  if (g.status !== 200 || !(g.json?.verdicts ?? []).length) {
    const v1 = [];
    for (const it of items) { const one = await fn("qa-judge", { token: process.env.DRAIN_TOKEN, items: [it] }, null, 180000); v1.push(...(one.json?.verdicts ?? [])); }
    g = { status: 200, json: { verdicts: v1 } };
  }
  const v = new Map((g.json?.verdicts ?? []).map((x) => [String(x.id), x]));
  for (const r of b) r.judge = v.get(r.id) ?? { pass: null, why: g.status === 200 ? "not graded" : `judge failed: ${String(g.text).slice(0, 80)}` };
});

// a scenario that never really ran (stopped, no credit, a server error) is "not run", not a failure of Ananya
const notRun = (r) => needsRun(r);
const fail = (r) => !notRun(r) && (r.det.length || r.judge?.pass === false);
const byGroup = {};
for (const r of results) { const g = (byGroup[r.group] = byGroup[r.group] ?? { n: 0, fail: 0, not_run: 0 }); g.n++; if (fail(r)) g.fail++; if (notRun(r)) g.not_run++; }
const ungraded = (r) => !notRun(r) && !fail(r) && r.judge?.pass == null;     // never counted as passed
const summary = { who, total: results.length, failed: results.filter(fail).length, ungraded: results.filter(ungraded).length,
  passed: results.filter((r) => !fail(r) && r.judge?.pass === true).length, not_run: results.filter(notRun).length, rerun: !!process.env.QA_PREV,
  minutes: Math.round((Date.now() - t0) / 60000), avg_ms: Math.round(results.reduce((a, r) => a + r.ms, 0) / results.length), byGroup };
save(`coach-${who}.json`, { summary, results });
const md = [`# Coach — ${who}: ${summary.passed}/${summary.total} passed · ${summary.failed} failed · ${summary.ungraded} not graded · ${summary.not_run} not run (a rerun takes them)`, "",
  "| group | scenarios | failed | not run |", "|---|---|---|---|", ...Object.entries(byGroup).map(([g, x]) => `| ${g} | ${x.n} | ${x.fail} | ${x.not_run} |`), "",
  "## Failures", ...results.filter(fail).slice(0, 400).map((r) =>
    `- **${r.id} ${r.group}** — “${String(r.say).slice(0, 90)}” → “${String(r.reply).replace(/\s+/g, " ").slice(0, 220)}”\n  - ${[...r.det, r.judge?.pass === false ? `judge: ${r.judge.why}` : ""].filter(Boolean).join("; ")}`)].join("\n");
save(`coach-${who}.md`, md);
console.log(md.split("\n").slice(0, 40).join("\n"));
