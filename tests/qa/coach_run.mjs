// tests/qa/coach_run.mjs — sends every scenario to the live coach, checks each reply, and asks qa-judge to grade it.
//   node coach_run.mjs child|parent [limit]
import { env, keepSignedIn, fn, rpc, pool, save } from "./lib.mjs";
import { allChild, parentScenarios, sectionScenarios } from "./scenarios.mjs";

const who = process.argv[2] || "child";
const limit = Number(process.argv[3] || 0);
const e = env();
const getToken = who !== "parent" ? keepSignedIn(e.child.email, e.child.password) : keepSignedIn(e.parent.email, e.parent.password);
const token = await getToken();
let list = who === "child" ? allChild() : who === "sections" ? sectionScenarios() : parentScenarios();
// QA_GROUPS=spoken,rough-work,... runs only those groups (a "match the start of the name" list)
if (process.env.QA_GROUPS) { const g = process.env.QA_GROUPS.split(",").map((x) => x.trim()).filter(Boolean); list = list.filter((s) => g.some((x) => String(s.group).startsWith(x))); }
// QA_SAMPLE=2: a quick sample — the first 2 of every group, so every kind of behaviour is touched before a full run
if (process.env.QA_SAMPLE) { const n = Number(process.env.QA_SAMPLE), seen = {}; list = list.filter((s) => (seen[s.group] = (seen[s.group] ?? 0) + 1) <= n); }
if (limit) list = list.slice(0, limit);

// the true facts a parent's answer is checked against, read the same way the screens read them
let facts = "", factMap = {};
if (who === "parent") {
  // the judge gets exactly what Ananya gets: the same reads, the same names, Melbourne dates
  const [counts, board, papers, review, formats, hard] = await Promise.all([
    rpc("exam_counts", {}, token), rpc("exam_board", {}, token), rpc("papers_list", {}, token),
    rpc("ambiguous_questions", { p_limit: 40 }, token), rpc("exam_format_lines", { p_family: null }, token),
    rpc("hard_list", { p_limit: 10 }, token)]);
  const melb = (d) => d ? new Date(d).toLocaleDateString("en-AU", { timeZone: "Australia/Melbourne", day: "numeric", month: "short", year: "numeric" }) : "no date";
  const L = { strong: "Strong", scope: "Scope for improvement", practice: "Needs more practice" };
  const b = board.data ?? {};
  const exams = (b.exams ?? []).map((x) => `${x.name}: sits ${melb(x.exam_on)} (${x.days_left ?? "?"} days); ${x.strong} of ${x.total} topics strong; ` +
    `${x.left ?? 0} new questions left (${(x.parts ?? []).map((p) => `${p.part} ${p.left}`).join(", ")}); topics: ` +
    (x.topics ?? []).map((t) => `${t.title} ${L[t.label]}${t.tried ? ` ${t.right}/${t.tried}` : ""}`).join(", ")).join("\n");
  const cnt = (counts.data ?? []).map((r) => `${r.exam}: ${r.total} questions, ${r.ready} ready, ${r.attempted ?? 0} attempted`).join("; ");
  const files = (papers.data ?? []).filter((p) => p.role !== "answers").map((p) =>
    `"${p.title}" (${p.exam}) ${p.official ? "OFFICIAL" : "not official"}, ${p.key_title ? "with answer key" : "no key"}, ${p.questions} q, ${p.ready} ready, ${p.to_review} to review, uploaded ${melb(p.uploaded_at)}`).join("; ");
  const rev = (review.data ?? []).map((q) => `[${q.exam} ${q.source_ref}] ${String(q.why ?? "").slice(0, 80)}`).join("; ");
  facts = `SCREENS: Today · Exams (exam cards, then review, files, websites) · Settings (AI balance, passwords, start a new round, what runs by itself, what Ananya is told, app)\n` +
    `PARENTS: Pooja and Akshay\nLAST 7 DAYS: ${b.week?.answered ?? 0} answered, ${b.week?.right_pct ?? "—"}% right; today ${b.today?.answered ?? 0} answered, ${b.today?.right ?? 0} right; streak ${b.streak ?? 0}\n` +
    `EXAMS AND HIS TOPICS (Strong = 8+ of last 10 right):\n${exams}\nQUESTIONS IN THE BANK: ${cnt}\nFILES: ${files || "none"}\n` +
    `REVIEW (${(review.data ?? []).length}): ${rev || "none"}\nWHAT HE FINDS HARD (named by him or a parent): ${JSON.stringify(hard.data ?? []).slice(0, 800)}\n` +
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
const PAR = Number(process.env.QA_PAR || 3);           // 3 at a time, with a pause after each (lib.mjs pool): never overloads the database
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
let raw = await pool(list, PAR, async (s, i) => {
  const messages = [...(s.history ?? []).map((m) => ({ role: m.role === "coach" ? "coach" : "atharv", content: m.content })),
                    ...(s.say ? [{ role: "atharv", content: s.say }] : [])];
  const body = s.mode === "writing"
    ? { mode: "writing", prompt: s.prompt, body: s.body, notes: "", minutes: 25, seconds: 900 }
    : who !== "parent"
    ? { mode: s.mode ?? "reply", track: s.track ?? "aas", chapter: null, messages, onScreen: null }
    : { mode: "parent", messages: [{ role: "atharv", content: s.say }] };
  let res = await fn("coach-chat", body, await getToken());
  // a busy server answers 401, 5xx or times out: wait, then try again (twice), instead of losing the scenario
  for (let k = 1; k <= 2 && (res.status === 401 || res.status === 0 || res.status >= 500); k++) {
    await sleep(15000 * k);
    res = await fn("coach-chat", body, await getToken(res.status === 401));
  }
  if (i % 50 === 0) console.log(`${who} ${i}/${list.length} · ${Math.round((Date.now() - t0) / 1000)}s`);
  return { id: s.id, group: s.group, say: s.mode === "writing" ? `PROMPT: ${s.prompt}\nHIS PIECE: ${s.body}` : s.say, history: s.history, expect: s.expect,
           reply: s.mode === "writing" ? JSON.stringify(res.json?.feedback ?? "") : (res.json?.reply ?? ""),
           start: res.json?.start ?? null, status: res.status, ms: res.ms, det: deterministic(s, res), who: s.who };
});
// a scenario that could not run at all is a failure of that scenario, never the end of the run
const results = raw.map((r, i) => r && r.id ? r : { id: list[i].id, group: list[i].group, say: list[i].say, history: list[i].history,
  expect: list[i].expect, reply: "", start: null, status: 0, ms: 0, det: [`could not run: ${r?.error ?? "unknown"}`], who: list[i].who });

// grading, 6 replies per call
const batches = [];
const PER = who === "parent" ? 4 : 6;                    // parent replies are long: fewer per grading call
for (let i = 0; i < results.length; i += PER) batches.push(results.slice(i, i + PER));
await pool(batches, PAR, async (b) => {
  const items = b.filter((r) => r.reply).map((r) => ({ id: r.id, who: r.who, history: r.history, say: r.say || "(new session — he has not spoken yet)",
    reply: r.reply, expect: r.expect, facts: who === "parent" ? facts : /^(plan|guard)/.test(String(r.group)) ? planFacts : undefined }));
  if (!items.length) return;
  let g = await fn("qa-judge", { token: process.env.DRAIN_TOKEN, items }, null, 180000);
  if (g.status !== 200) g = await fn("qa-judge", { token: process.env.DRAIN_TOKEN, items }, null, 180000);
  // still nothing: grade them one at a time rather than leave them ungraded
  if (g.status !== 200 || !(g.json?.verdicts ?? []).length) {
    const v1 = [];
    for (const it of items) { const one = await fn("qa-judge", { token: process.env.DRAIN_TOKEN, items: [it] }, null, 180000); v1.push(...(one.json?.verdicts ?? [])); }
    g = { status: 200, json: { verdicts: v1 } };
  }
  const v = new Map((g.json?.verdicts ?? []).map((x) => [String(x.id), x]));
  for (const r of b) r.judge = v.get(r.id) ?? { pass: null, why: g.status === 200 ? "not graded" : `judge failed: ${String(g.text).slice(0, 80)}` };
});

const fail = (r) => r.det.length || r.judge?.pass === false;
const byGroup = {};
for (const r of results) { const g = (byGroup[r.group] = byGroup[r.group] ?? { n: 0, fail: 0 }); g.n++; if (fail(r)) g.fail++; }
const summary = { who, total: results.length, failed: results.filter(fail).length, ungraded: results.filter((r) => r.judge?.pass == null).length,
  minutes: Math.round((Date.now() - t0) / 60000), avg_ms: Math.round(results.reduce((a, r) => a + r.ms, 0) / results.length), byGroup };
save(`coach-${who}.json`, { summary, results });
const md = [`# Coach — ${who}: ${summary.total - summary.failed}/${summary.total} passed (${summary.ungraded} ungraded)`, "",
  "| group | scenarios | failed |", "|---|---|---|", ...Object.entries(byGroup).map(([g, x]) => `| ${g} | ${x.n} | ${x.fail} |`), "",
  "## Failures", ...results.filter(fail).slice(0, 400).map((r) =>
    `- **${r.id} ${r.group}** — “${String(r.say).slice(0, 90)}” → “${String(r.reply).replace(/\s+/g, " ").slice(0, 220)}”\n  - ${[...r.det, r.judge?.pass === false ? `judge: ${r.judge.why}` : ""].filter(Boolean).join("; ")}`)].join("\n");
save(`coach-${who}.md`, md);
console.log(md.split("\n").slice(0, 40).join("\n"));
