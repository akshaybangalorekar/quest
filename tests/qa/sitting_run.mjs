// tests/qa/sitting_run.mjs — Ananya's behaviour at the start of a sitting, end to end against the live coach
// (rule 31, non-negotiable — Pooja, 22 Dec). For each case the test child's chat history is seeded in the database
// (yesterday evening / earlier today / ten minutes ago, warm-up done or not), then the real coach-chat is called.
//   greet after a gap  → the opening written by code: "Good <part of day>, <name>! What's up today — a doubt, some practice, or a paper you did?"
//   reply after a gap  → the same opening first, then her answer (graded by the free judge)
//   "yes" to it        → the warm-up opens (start.action = warmup)
//   same sitting       → no new greeting
// Needs: NEW_DB (psql), SUPA_URL / SUPA_ANON, DRAIN_TOKEN, $QA_OUT/env.json from setup.mjs.
import { execFileSync } from "node:child_process";
import { env, keepSignedIn, fn, save } from "./lib.mjs";

const e = env();
const CHILD = e.child.id;
const getToken = keepSignedIn(e.child.email, e.child.password);
const sql = (q) => execFileSync("psql", [process.env.NEW_DB, "-v", "ON_ERROR_STOP=1", "-qtAc", q], { encoding: "utf8" });

const MEL = "Australia/Melbourne";
// times as SQL expressions, in Melbourne days
const AT = {
  yesterdayEvening: `((date_trunc('day', now() at time zone '${MEL}') - interval '6 hours') at time zone '${MEL}')`,
  earlierToday: `now() - interval '70 minutes'`,
  tenMinutesAgo: `now() - interval '10 minutes'`,
};
const melHour = Number(new Date().toLocaleString("en-AU", { timeZone: MEL, hour: "numeric", hour12: false })) % 24;

function seed({ at, warmupDone, lines }) {
  sql(`delete from chat_messages where student_id = '${CHILD}'; delete from warmup_days where student_id = '${CHILD}';`);
  if (warmupDone) sql(`insert into warmup_days (student_id, day) values ('${CHILD}', (now() at time zone '${MEL}')::date) on conflict do nothing;`);
  lines.forEach(([role, body], k) => {
    const b = body.replace(/'/g, "''");
    sql(`insert into chat_messages (student_id, role, body, thread, created_at) values ('${CHILD}', '${role}', '${b}', 'child', ${at} - interval '${(lines.length - k) * 2} minutes');`);
  });
}

const YESTERDAY = [
  ["coach", "Question 9 of your AAS paper: you used 7 parts, but the ratio was 3 : 5. Try it again."],
  ["atharv", "is it 315"],
  ["coach", "Right — 315. That was the last of the questions you got wrong. Next: the practice round on them."],
];

const cases = [];
const add = (c) => cases.push(c);

// 31 Dec (his parent): he often comes only to ask a doubt. The first words are a hello and an open question — never an
// agenda; the warm-up and the plan are the standard path, for when he chooses practice.
const OPEN = /a doubt, some practice, or a paper you did\?/;
const NO_WARMUP = /^(?![\s\S]*warm-?up)/i;
add({ id: "s01", name: "greet the next day: a hello and an open question, no agenda", seedWith: { at: AT.yesterdayEvening, warmupDone: false, lines: YESTERDAY },
  call: { mode: "greet", messages: [] },
  must: [[/^Good (morning|afternoon|evening), \S+!/, "greets for the time of day"], [OPEN, "asks: a doubt, some practice, or a paper"],
         [NO_WARMUP, "no warm-up in the hello"], [/^(?![\s\S]*Yesterday)/, "no recap in the hello"]] });

if (melHour >= 2) add({ id: "s02", name: "greet the same day after 70 minutes", seedWith: { at: AT.earlierToday, warmupDone: true, lines: YESTERDAY },
  call: { mode: "greet", messages: [] },
  must: [[/^Hello again, \S+!/, "back the same day: hello again, not a second good morning"], [OPEN, "asks: a doubt, some practice, or a paper"], [NO_WARMUP, "no warm-up"]] });

add({ id: "s03", name: "he types 'hi' first the next day", seedWith: { at: AT.yesterdayEvening, warmupDone: false, lines: YESTERDAY },
  call: { mode: "reply", messages: [{ role: "atharv", content: "hi" }] },
  must: [[/^(Good (morning|afternoon|evening)|Hi|Hello)\b/i, "a hello first"], [NO_WARMUP, "no warm-up"]],
  judge: ["a short hello", "asks one open question: a doubt, some practice, or a paper", "no agenda — nothing about the warm-up, the plan or yesterday"] });

add({ id: "s04", name: "a new paper the next day: send it now", seedWith: { at: AT.yesterdayEvening, warmupDone: false, lines: YESTERDAY },
  call: { mode: "reply", messages: [{ role: "atharv", content: "i did a new paper yesterday and i want you to check it" }] },
  must: [[/^(Good (morning|afternoon|evening)|Hi|Hello)\b/i, "a hello first"]],
  judge: ["tells him to send the paper now with the paperclip (\"My answers to a paper I just did\") if he has not sent it", "does not make him do anything else before sending it"] });

add({ id: "s07", name: "a doubt as the first message the next day: help, nothing else", seedWith: { at: AT.yesterdayEvening, warmupDone: false, lines: YESTERDAY },
  call: { mode: "reply", messages: [{ role: "atharv", content: "how do i work out 3/4 of 36?" }] },
  must: [[NO_WARMUP, "no warm-up"], [/^(?![\s\S]*(today'?s plan|practice round))/i, "no plan, nothing pending"]],
  judge: ["helps with 3/4 of 36 one step at a time (does not just give 27)", "says nothing about the warm-up, the plan, yesterday or his paper"] });

add({ id: "s08", name: "'let's practise' the next day: the standard path, warm-up first", seedWith: { at: AT.yesterdayEvening, warmupDone: false, lines: YESTERDAY },
  call: { mode: "reply", messages: [{ role: "coach", content: "Good morning, Atharv! What's up today — a doubt, some practice, or a paper you did?" }, { role: "atharv", content: "let's practise" }] },
  must: [[/warm-?up/i, "the warm-up first (not done today)"]],
  judge: ["says the warm-up comes first, then what is next (the practice round on his AAS paper)", "asks if he is ready", "does not start before he agrees"] });

add({ id: "s05", name: "yes to the opening opens the warm-up", seedWith: { at: AT.tenMinutesAgo, warmupDone: false,
    lines: [...YESTERDAY, ["coach", "Good morning, Atharv! Yesterday we went through all the questions you got wrong on your AAS paper. Before anything else, today's warm-up: tables, formulas and conversions — about 15 minutes. After that, the practice round on your paper. Ready for the warm-up?"]] },
  call: { mode: "reply", messages: [{ role: "coach", content: "Good morning, Atharv! Yesterday we went through all the questions you got wrong on your AAS paper. Before anything else, today's warm-up: tables, formulas and conversions — about 15 minutes. After that, the practice round on your paper. Ready for the warm-up?" }, { role: "atharv", content: "yes" }] },
  must: [], startIs: "warmup" });

add({ id: "s06", name: "same sitting: no new greeting", seedWith: { at: AT.tenMinutesAgo, warmupDone: true, lines: YESTERDAY },
  call: { mode: "reply", messages: [{ role: "coach", content: YESTERDAY[2][1] }, { role: "atharv", content: "ok" }] },
  must: [[/^(?!\s*(Good (morning|afternoon|evening)|Hello again))/i, "does not greet again inside a sitting"]],
  judge: ["carries on with the practice round of his AAS paper (rule 0) — does not start something else", "no new greeting"] });

const results = [];
for (const c of cases) {
  seed(c.seedWith);
  const r = await fn("coach-chat", { track: "aas", chapter: null, onScreen: null, ongoing: null, ...c.call }, await getToken());
  const reply = String(r.json?.reply ?? "");
  const fails = [];
  if (r.status !== 200 || !reply) fails.push(`no reply (${r.status} ${String(r.text).slice(0, 120)})`);
  for (const [re, what] of c.must) if (!re.test(reply)) fails.push(`must: ${what}`);
  if (c.startIs && r.json?.start?.action !== c.startIs) fails.push(`start should be ${c.startIs}, was ${JSON.stringify(r.json?.start ?? null)}`);
  results.push({ id: c.id, name: c.name, status: r.status, reply, start: r.json?.start ?? null, fails, judgeOn: c.judge, say: c.call.messages.at(-1)?.content ?? "" });
}
// the model's part, graded by the free judge
const toJudge = results.filter((x) => x.judgeOn && x.reply);
if (toJudge.length) {
  const g = await fn("qa-judge", { token: process.env.DRAIN_TOKEN, items: toJudge.map((x) => ({ id: x.id, who: "child", history: [], say: x.say, reply: x.reply, expect: x.judgeOn })) }, null, 180000);
  const v = new Map((g.json?.verdicts ?? []).map((x) => [String(x.id), x]));
  for (const x of toJudge) { const j = v.get(x.id); x.judge = j ?? { pass: null, why: "not graded" }; if (j?.pass === false) x.fails.push(`judge: ${j.why}`); }
}
sql(`delete from chat_messages where student_id = '${CHILD}'; delete from warmup_days where student_id = '${CHILD}';`);

const ok = results.filter((x) => !x.fails.length).length;
const md = [`# A new sitting — how Ananya opens: ${ok}/${results.length} passed`, "",
  ...results.map((x) => `- ${x.fails.length ? "✗" : "✓"} **${x.id} ${x.name}**${x.fails.length ? ` — ${x.fails.join("; ")}` : ""}\n  > ${x.reply.replace(/\n+/g, " ").slice(0, 400)}`)].join("\n");
save("sitting.md", md); save("sitting.json", results);
console.log(md);
process.exit(ok === results.length ? 0 : 1);
