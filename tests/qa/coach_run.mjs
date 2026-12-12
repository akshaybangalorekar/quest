// tests/qa/coach_run.mjs — sends every scenario to the live coach, checks each reply, and asks qa-judge to grade it.
//   node coach_run.mjs child|parent [limit]
import { env, signIn, fn, rpc, pool, save } from "./lib.mjs";
import { allChild, parentScenarios, sectionScenarios } from "./scenarios.mjs";

const who = process.argv[2] || "child";
const limit = Number(process.argv[3] || 0);
const e = env();
const token = who !== "parent" ? await signIn(e.child.email, e.child.password) : await signIn(e.parent.email, e.parent.password);
let list = who === "child" ? allChild() : who === "sections" ? sectionScenarios() : parentScenarios();
if (limit) list = list.slice(0, limit);

// the true facts a parent's answer is checked against, read the same way the screens read them
let facts = "", factMap = {};
if (who === "parent") {
  const [counts, truth, papers, review, formats] = await Promise.all([
    rpc("exam_counts", {}, token), rpc("truth", {}, token), rpc("papers_list", {}, token),
    rpc("ambiguous_questions", { p_limit: 40 }, token), rpc("exam_format_lines", { p_family: null }, token)]);
  const fam = (truth.data?.families ?? []).map((f) => `${f.label}: ${f.exam_on ?? "no date"} (${f.days_left ?? "?"} days)`).join("; ");
  const cnt = (counts.data ?? []).map((r) => `${r.exam}: ${r.total} questions, ${r.ready} ready, ${r.attempted ?? 0} attempted`).join("; ");
  const files = (papers.data ?? []).filter((p) => p.role !== "answers").map((p) =>
    `"${p.title}" ${p.official ? "OFFICIAL" : "not official"}, ${p.key_title ? "with answer key" : "no key"}, ${p.questions} q, ${p.ready} ready, ${p.to_review} to review, uploaded ${String(p.uploaded_at ?? "").slice(0, 10)}`).join("; ");
  const rev = (review.data ?? []).map((q) => `[${q.exam} ${q.source_ref}] ${String(q.why ?? "").slice(0, 80)}`).join("; ");
  const st = truth.data?.student ?? {};
  facts = `EXAM DATES: ${fam}\nQUESTIONS: ${cnt}\nFILES: ${files || "none"}\nREVIEW (${(review.data ?? []).length}): ${rev || "none"}\n` +
    `CHILD: ${JSON.stringify(st).slice(0, 300)}\nFORMATS: ${String(formats.data ?? "").slice(0, 1500)}`;
  for (const r of counts.data ?? []) factMap[`count:${String(r.exam).toLowerCase()}`] = r;
  for (const f of truth.data?.families ?? []) factMap[`date:${String(f.family ?? f.label).toLowerCase()}`] = f;
  save("parent-facts.txt", facts);
}

const DAYS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function deterministic(s, res) {
  const fails = [];
  const reply = String(res.json?.reply ?? "");
  if (res.status !== 200) fails.push(`HTTP ${res.status}: ${String(res.text).slice(0, 120)}`);
  if (!reply.trim()) fails.push("empty reply");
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
  if (s.who === "parent" && s.factKey?.startsWith("date:") && /^(when|what date)/i.test(s.say)) {
    const f = factMap[s.factKey];
    if (f?.exam_on) { const d = new Date(f.exam_on); const day = d.getUTCDate(), mon = DAYS[d.getUTCMonth()];
      if (!new RegExp(`\\b${day}\\b[^.]{0,6}${mon}|${mon}[a-z]*\\.? ${day}\\b`, "i").test(reply)) fails.push(`date ${day} ${mon} not in the reply`); }
  }
  return fails;
}

const t0 = Date.now();
const results = await pool(list, Number(process.env.QA_PAR || 6), async (s, i) => {
  const messages = [...(s.history ?? []).map((m) => ({ role: m.role === "coach" ? "coach" : "atharv", content: m.content })),
                    ...(s.say ? [{ role: "atharv", content: s.say }] : [])];
  const body = who !== "parent"
    ? { mode: s.mode ?? "reply", track: s.track ?? "aas", chapter: null, messages, onScreen: null }
    : { mode: "parent", messages: [{ role: "atharv", content: s.say }] };
  let res = await fn("coach-chat", body, token);
  if (res.status === 0 || res.status >= 500) res = await fn("coach-chat", body, token);   // one retry on a network fault
  if (i % 50 === 0) console.log(`${who} ${i}/${list.length} · ${Math.round((Date.now() - t0) / 1000)}s`);
  return { id: s.id, group: s.group, say: s.say, history: s.history, expect: s.expect, reply: res.json?.reply ?? "",
           start: res.json?.start ?? null, status: res.status, ms: res.ms, det: deterministic(s, res), who: s.who };
});

// grading, 6 replies per call
const batches = [];
for (let i = 0; i < results.length; i += 6) batches.push(results.slice(i, i + 6));
await pool(batches, Number(process.env.QA_PAR || 6), async (b) => {
  const items = b.filter((r) => r.reply).map((r) => ({ id: r.id, who: r.who, history: r.history, say: r.say || "(new session — he has not spoken yet)",
    reply: r.reply, expect: r.expect, facts: who === "parent" ? facts : undefined }));
  if (!items.length) return;
  let g = await fn("qa-judge", { token: process.env.DRAIN_TOKEN, items }, null, 180000);
  if (g.status !== 200) g = await fn("qa-judge", { token: process.env.DRAIN_TOKEN, items }, null, 180000);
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
