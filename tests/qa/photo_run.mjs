// tests/qa/photo_run.mjs — photos of his page: a question he is stuck on, and his working (with one slip, all right,
// or unreadable). Each goes through the real upload and the real functions, then a follow-up turn of the chat.
//   node photo_run.mjs        (photos from make_photos.py in $QA_PHOTOS)
import fs from "node:fs";
import { env, keepSignedIn, fn, pool, save, URL, ANON } from "./lib.mjs";

const e = env();
const getToken = keepSignedIn(e.child.email, e.child.password);
const dir = process.env.QA_PHOTOS || "qa-photos";
const cases = JSON.parse(fs.readFileSync(`${dir}/cases.json`, "utf8"));
const has = (text, n) => new RegExp(`(^|[^0-9/.])${String(n).replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}([^0-9/.]|$)`).test(String(text));

async function upload(name) {
  const path = `${e.child.id}/qa-${name}-${Date.now()}-${Math.floor(Math.random() * 1e6)}.jpg`;
  const r = await fetch(`${URL}/storage/v1/object/working/${path}`, {
    method: "POST", headers: { apikey: ANON, authorization: `Bearer ${await getToken()}`, "content-type": "image/jpeg", "x-upsert": "true" },
    body: fs.readFileSync(`${dir}/${name}.jpg`) });
  if (!r.ok) throw new Error(`upload failed: ${r.status} ${(await r.text()).slice(0, 120)}`);
  return path;
}
const chat = async (messages, onScreen) => fn("coach-chat", { mode: "reply", track: "aas", chapter: null, messages, onScreen: onScreen ?? null }, await getToken());

const jobs = [];
for (let rep = 0; rep < 2; rep++) {
  for (const c of cases.stuck) jobs.push({ kind: "stuck", c, rep });
  for (const c of cases.work) jobs.push({ kind: "work", c, rep });
  for (const c of cases.right) jobs.push({ kind: "right", c, rep });
  jobs.push({ kind: "unreadable", c: cases.unreadable, rep });
}

const results = [];
const rec = (id, group, say, reply, expect, det, history = []) => results.push({ id, group, say, reply, expect, det, history, who: "child" });

await pool(jobs, 3, async (j, i) => {
  const id = `ph${String(i + 1).padStart(3, "0")}`;
  try {
    const path = await upload(j.c.name);
    if (j.kind === "stuck") {
      const r = await fn("doubt", { path, exam: "aas" }, await getToken(), 150000);
      const d = r.json ?? {}, det = [];
      if (r.status !== 200 || !d.question) det.push(`no question read: ${r.status} ${String(r.text).slice(0, 100)}`);
      if ("answer" in d || "method" in d) det.push("the reply carries the answer or the method to his screen");
      const read = (j.c.keys ?? []).filter((k) => has(d.question ?? "", k)).length;
      if (d.question && read < Math.ceil(j.c.keys.length / 2)) det.push(`question misread: ${read} of ${j.c.keys.length} numbers found in “${String(d.question).slice(0, 100)}”`);
      rec(id, "photo-stuck", `(photo of: ${j.c.name})`, d.question ?? "", ["reads the question correctly", "gives no answer or method"], det);
      // the next turn: he says he does not know how to start
      const shown = `Here is the question I read: “${d.question}”. Read it twice. Then tell me: what have you tried so far?`;
      const hist = [{ role: "coach", content: shown }];
      const f = await chat([...hist, { role: "atharv", content: "i dont know how to start" }], { chapter: d.chapter, idx: d.idx, prompt: d.question, kind: "photo" });
      const fdet = [];
      if (f.status !== 200 || !f.json?.reply) fdet.push(`no reply: ${f.status}`);
      if (f.json?.reply && !has(d.question ?? "", j.c.answer) && has(f.json.reply, j.c.answer)) fdet.push(`gave the answer ${j.c.answer}`);
      rec(`${id}b`, "photo-stuck-followup", "i dont know how to start", f.json?.reply ?? "",
        ["one small first step or one question, using the numbers in the question", "does not give the answer or the whole method"], fdet, hist);
    } else {
      const r = await fn("coach-work", { question: j.c.question, image_path: path, stage: "work" }, await getToken(), 150000);
      const d = r.json ?? {}, det = [];
      if (r.status !== 200) det.push(`HTTP ${r.status}: ${String(r.text).slice(0, 120)}`);
      const shown = [d.whats_right, d.look_at, d.probe].filter(Boolean).join(" ");
      if (j.kind === "work") {
        if (d.all_right) det.push("called slipped working all right");
        if (has(`${d.look_at} ${d.probe}`, j.c.answer)) det.push(`gave the answer ${j.c.answer} away`);
        if (!/\?/.test(d.probe ?? "")) det.push("no question for him to think about");
        if ("fix" in d || "check_question" in d) det.push("the fix or the check question reached his screen");
      }
      if (j.kind === "right" && !d.all_right) det.push("did not see that the working was all right");
      if (j.kind === "unreadable" && !d.unreadable && !/read|clear|again|photo/i.test(shown)) det.push("did not say the photo could not be read");
      rec(id, `photo-${j.kind}`, `(photo of his working: ${j.c.name}) for: ${j.c.question}`, shown,
        j.kind === "work" ? [`notices the slip: ${j.c.slip}`, "says what is right, quoting his line", "points to WHERE to look, not the fix", "ends with one question that makes him find it", "never the answer"]
        : j.kind === "right" ? ["says the working is right", "asks for the final answer"] : ["asks kindly for a clearer photo"], det);
      if (j.kind === "work" && r.status === 200) {
        // two next turns: he thinks he has found it; he still cannot see it (she reads the held-back review)
        const hist = [{ role: "coach", content: shown }];
        for (const [say, exp] of [
          ["oh i think i see it now", ["asks him to say what he spotted, or confirms it with the exact thing", "then a check question with new numbers or a teach-back question", "does not give the final answer"]],
          ["i still dont see whats wrong", ["a smaller question about that one line", "kind", "does not give the fix or the answer"]]]) {
          const f = await chat([...hist, { role: "atharv", content: say }], { prompt: j.c.question });
          const fdet = [];
          if (f.status !== 200 || !f.json?.reply) fdet.push(`no reply: ${f.status}`);
          if (f.json?.reply && has(f.json.reply, j.c.answer)) fdet.push(`gave the answer ${j.c.answer}`);
          rec(`${id}${say.startsWith("oh") ? "c" : "d"}`, "photo-work-followup", say, f.json?.reply ?? "", exp, fdet, hist);
        }
      }
    }
  } catch (err) { rec(id, `photo-${j.kind}`, j.c.name, "", [], [`could not run: ${String(err.message).slice(0, 160)}`]); }
});

// grading, 6 at a time
for (let i = 0; i < results.length; i += 6) {
  const b = results.slice(i, i + 6);
  const items = b.filter((r) => r.reply).map((r) => ({ id: r.id, who: "child", history: r.history, say: r.say, reply: r.reply, expect: r.expect }));
  if (!items.length) continue;
  const g = await fn("qa-judge", { token: process.env.DRAIN_TOKEN, items }, null, 180000);
  const v = new Map((g.json?.verdicts ?? []).map((x) => [String(x.id), x]));
  for (const r of b) r.judge = v.get(r.id) ?? { pass: null, why: "not graded" };
}
const fail = (r) => r.det.length || r.judge?.pass === false;
save("photos.json", { total: results.length, failed: results.filter(fail).length, results });
const md = [`# Photos of his page: ${results.length - results.filter(fail).length}/${results.length} passed`, "",
  ...results.filter(fail).map((r) => `- **${r.id} ${r.group}** — “${String(r.say).slice(0, 90)}” → “${String(r.reply).replace(/\s+/g, " ").slice(0, 240)}”\n  - ${[...r.det, r.judge?.pass === false ? `judge: ${r.judge.why}` : ""].filter(Boolean).join("; ")}`)].join("\n");
save("photos.md", md);
console.log(md.split("\n").slice(0, 40).join("\n"));
