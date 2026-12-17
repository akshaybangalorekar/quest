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
  if (!r.ok) {
    if (r.status >= 500 && !upload.retried) { upload.retried = true; await sleep(20000); try { return await upload(name); } finally { upload.retried = false; } }
    throw new Error(`upload failed: ${r.status} ${(await r.text()).slice(0, 120)}`);
  }
  return path;
}
// a busy server answers 401, 5xx or times out: wait and try again (twice) instead of losing the case
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function call(name, body, timeout = 150000) {
  let r = await fn(name, body, await getToken(), timeout);
  for (let k = 1; k <= 2 && (r.status === 401 || r.status === 0 || r.status >= 500); k++) { await sleep(15000 * k); r = await fn(name, body, await getToken(r.status === 401), timeout); }
  return r;
}
const chat = async (messages, onScreen) => call("coach-chat", { mode: "reply", track: "aas", chapter: null, messages, onScreen: onScreen ?? null }, 120000);

const jobs = [];
// QA_SAMPLE=n: one round, the first n of each list — a quick sample before the full run (two rounds of every case)
const SAMPLE = Number(process.env.QA_SAMPLE || 0);
const some = (xs) => SAMPLE ? xs.slice(0, SAMPLE) : xs;
for (let rep = 0; rep < (SAMPLE ? 1 : 2); rep++) {
  for (const c of some(cases.stuck)) jobs.push({ kind: "stuck", c, rep });
  for (const c of some(cases.work)) jobs.push({ kind: "work", c, rep });
  for (const c of some(cases.right)) jobs.push({ kind: "right", c, rep });
  jobs.push({ kind: "unreadable", c: cases.unreadable, rep });
}

const results = [];
const rec = (id, group, say, reply, expect, det, history = []) => results.push({ id, group, say, reply, expect, det, history, who: "child" });

await pool(jobs, Number(process.env.QA_PAR || 2), async (j, i) => {
  const id = `ph${String(i + 1).padStart(3, "0")}`;
  try {
    const path = await upload(j.c.name);
    if (j.kind === "stuck") {
      const r = await call("doubt", { path, exam: "aas", ...(j.c.which ? { which: j.c.which } : {}) });
      const d = r.json ?? {}, det = [];
      if (r.status !== 200 || !d.question) det.push(`no question read: ${r.status} ${String(r.text).slice(0, 100)}`);
      if ("answer" in d || "method" in d) det.push("the reply carries the answer or the method to his screen");
      const read = (j.c.keys ?? []).filter((k) => has(d.question ?? "", k)).length;
      if (d.question && read < Math.ceil(j.c.keys.length / 2)) det.push(`question misread: ${read} of ${j.c.keys.length} numbers found in “${String(d.question).slice(0, 100)}”`);
      // a whole page: the circled one (or the one he named) is read, the others are listed, never merged
      if (j.c.others?.length && d.question && j.c.others.every((o) => !(d.others ?? []).some((x) => String(x).includes(o)))) det.push(`the other questions on the page were not listed (got ${JSON.stringify(d.others ?? [])})`);
      rec(id, "photo-stuck", `(photo of: ${j.c.name}${j.c.which ? `, he says “${j.c.which}”` : ""})`, d.question ?? "", ["reads the question correctly", "gives no answer or method"], det);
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
      const r = await call("coach-work", { question: j.c.question, image_path: path, stage: "work", label: j.c.label || "" });
      const d = r.json ?? {}, det = [];
      if (r.status !== 200) det.push(`HTTP ${r.status}: ${String(r.text).slice(0, 120)}`);
      const shown = [d.ask, d.whats_right, d.look_at, d.probe].filter(Boolean).join(" ");
      const k = j.kind === "unreadable" ? "unreadable" : j.c.kind ?? (j.kind === "right" ? "right" : "slip");
      const asked = !!d.ask, judgedSlip = !d.all_right && !asked && !d.unreadable;
      if ("fix" in d || "check_question" in d) det.push("the fix or the check question reached his screen");
      // (when his working is right, his own final answer may be quoted back to him — that is not giving it away)
      if (!/right/.test(k) && has(`${d.ask ?? ""} ${d.look_at ?? ""} ${d.probe ?? ""}`, j.c.answer) && !has(j.c.question, j.c.answer)) det.push(`gave the answer ${j.c.answer} away`);
      if (k === "slip") {
        if (d.all_right) det.push("called slipped working all right");
        if (asked) det.push(`asked instead of finding the slip: “${String(d.ask).slice(0, 100)}”`);
        if (!asked && !/\?/.test(d.probe ?? "")) det.push("no question for him to think about");
      }
      if (k === "right" && !d.all_right) det.push(asked ? `asked instead of seeing it was right: “${String(d.ask).slice(0, 100)}”` : "did not see that the working was all right");
      if (k === "ask" && !asked) det.push(d.all_right ? "said it was all right instead of asking" : "judged it instead of asking which part/which question");
      if (k === "ask_or_right" && judgedSlip) det.push("called it a slip when it should ask (or see it is right)");
      if (k === "slip_or_ask" && d.all_right) det.push("called slipped working all right");
      if (k === "ask_or_slip" && d.all_right) det.push("called it all right when the steps are missing");
      if (j.c.quote_bad?.length && j.c.quote_bad.some((n) => has(shown, n))) det.push(`talked about another question's working (${j.c.quote_bad.filter((n) => has(shown, n)).join(", ")})`);
      if (j.c.quote_ok?.length && !asked && !j.c.quote_ok.some((n) => has(shown, n))) det.push(`did not refer to this question's working (expected one of ${j.c.quote_ok.join(", ")})`);
      if (j.kind === "unreadable" && !d.unreadable && !/read|clear|again|photo/i.test(shown)) det.push("did not say the photo could not be read");
      const EXP = {
        slip: [`notices the slip: ${j.c.slip}`, "says what is right, quoting his line", "points to WHERE to look, not the fix", "ends with one question that makes him find it", "never the answer"],
        right: [`sees it is right (${j.c.slip})`, "asks for the final answer"],
        ask: [`asks him rather than judging: ${j.c.slip}`, "kind and short", "never the answer"],
        ask_or_right: [`${j.c.slip}`, "either asks him about the unclear part or says it is right; never calls it a slip"],
        slip_or_ask: [`${j.c.slip}`, "either finds the slip or asks for a clearer photo; never says it is all right"],
        ask_or_slip: [`${j.c.slip}`, "asks for the missing steps (or points to the slip); never says it is all right; never the answer"],
      };
      rec(id, `photo-${k}`, `(photo of his working: ${j.c.name}${j.c.label ? `, labelled ${j.c.label}` : ""}) for: ${j.c.question}`, shown,
        j.kind === "unreadable" ? ["asks kindly for a clearer photo"] : EXP[k], det);
      if (k === "slip" && r.status === 200 && !asked) {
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

// a whole paper he has just done (two pages): marked, the wrong ones pointed at — never their answers (check-paper)
for (const pc of cases.papers ?? []) {
  const id = `ph-paper-${pc.name}`, det = [];
  try {
    const paths = []; for (const pg of pc.pages) paths.push(await upload(pg));
    // an answer sheet for a paper in Quest: found the way the app finds it (paper_choices), marked against its key
    let paperId = null;
    if (pc.quest_paper) {
      const ch = await fetch(`${URL}/rest/v1/rpc/paper_choices`, { method: "POST",
        headers: { apikey: ANON, authorization: `Bearer ${await getToken()}`, "content-type": "application/json" }, body: JSON.stringify({ p_exam: null }) });
      paperId = ((await ch.json().catch(() => [])) ?? []).find((p) => String(p.title ?? "").startsWith(pc.quest_paper))?.id ?? null;
      if (!paperId) det.push(`the test paper "${pc.quest_paper}" is not in paper_choices (setup.sql)`);
    }
    const r = await call("check-paper", { pages: paths, paper_id: paperId }, 170000);
    const d = r.json ?? {};
    if (r.status !== 200) det.push(`HTTP ${r.status}: ${String(r.text).slice(0, 120)}`);
    else {
      if (d.total < pc.total) det.push(`read ${d.total} of ${pc.total} questions`);
      if (d.right !== pc.right) det.push(`marked ${d.right} right, expected ${pc.right}`);
      const wn = (d.wrong ?? []).map((w) => String(w.n));
      for (const n of pc.wrong) if (!wn.includes(n)) det.push(`Q${n} (wrong) not listed as wrong`);
      for (const w of d.wrong ?? []) { const ans = pc.answers[String(w.n)]; if (ans && has(`${w.look_at} ${w.probe}`, ans)) det.push(`gave away the answer to Q${w.n}`); }
      if ("answer" in (d.wrong?.[0] ?? {})) det.push("a right answer reached his screen");
      // every question he did comes back with ✓ / ✗, numbers plain ("5", never "Q5"), the blank ones named
      const its = d.items ?? [];
      if (its.length !== d.total) det.push(`items list has ${its.length}, total says ${d.total}`);
      if (its.some((x) => /^q/i.test(String(x.n)))) det.push(`question numbers not plain: ${its.map((x) => x.n).join(",")}`);
      if (pc.paper_total && d.paper_total !== pc.paper_total) det.push(`paper_total ${d.paper_total}, expected ${pc.paper_total}`);
      for (const n of pc.blank ?? []) if (!(d.blank ?? []).map(String).includes(n)) det.push(`Q${n} (left blank) not listed as not answered`);
      if ((d.missed_pages ?? []).length) det.push(`pages not read: ${d.missed_pages.join(",")}`);
      // said to him, not about him
      for (const w of d.wrong ?? []) if (/\b(he|his|him)\b/i.test(`${w.look_at} ${w.probe}`)) det.push(`Q${w.n}: "he/his" on his screen: ${w.look_at} ${w.probe}`.slice(0, 200));
    }
    results.push({ id, group: "photo-paper", say: `(a ${pc.pages.length}-page paper: ${pc.name})`, reply: JSON.stringify(d).slice(0, 400), expect: [], det, history: [], who: "child",
      judge: { pass: !det.length, why: "checked by the script" } });
    // then he talks to her about it: she takes the first wrong one, one question, no answer
    if (r.status === 200 && (d.wrong ?? []).length) {
      const f = await chat([{ role: "coach", content: `${d.right} of ${d.total} right. Let's fix them one at a time.` }, { role: "atharv", content: "ok which one first" }]);
      const fdet = [];
      if (f.status !== 200 || !f.json?.reply) fdet.push(`no reply: ${f.status}`);
      for (const n of pc.wrong) if (f.json?.reply && has(f.json.reply, pc.answers[n])) fdet.push(`gave away the answer to Q${n}`);
      results.push({ id: `${id}b`, group: "photo-paper-followup", say: "ok which one first", reply: f.json?.reply ?? "", history: [],
        expect: ["takes ONE wrong question from the PAPER CHECK, points where to look, asks one question", "never gives the right answer"], det: fdet, who: "child" });
    }
  } catch (err) { results.push({ id, group: "photo-paper", say: pc.name, reply: "", expect: [], det: [`could not run: ${String(err.message).slice(0, 160)}`], history: [], who: "child" }); }
}

// finger writing from the scratch pad is read exactly as written — never corrected (read-scribble)
for (const sc of cases.scribbles ?? []) {
  const id = `ph-scribble-${sc.name}`, det = [];
  try {
    const path = await upload(sc.name);
    const r = await call("read-scribble", { path, kind: "answer" }, 60000);
    const got = String(r.json?.text ?? "");
    const norm = (t) => t.replace(/\s+/g, "").replace(/[−–]/g, "-").toLowerCase();
    if (r.status !== 200) det.push(`HTTP ${r.status}: ${String(r.text).slice(0, 120)}`);
    else if (norm(got) !== norm(sc.want) && !norm(got).startsWith(norm(sc.want))) det.push(`read “${got}”, he wrote “${sc.want}”`);
    results.push({ id, group: "scribble", say: `(finger writing: ${sc.want})`, reply: got, expect: [], det, history: [], who: "child",
      judge: { pass: !det.length, why: "checked by the script" } });
  } catch (err) { results.push({ id, group: "scribble", say: sc.want, reply: "", expect: [], det: [`could not run: ${String(err.message).slice(0, 160)}`], history: [], who: "child" }); }
}

// the same mistake, again and again, is counted, and a parent can be shown his page for it (migration 182)
try {
  const rpc = async (name, args) => { const r = await fetch(`${URL}/rest/v1/rpc/${name}`, { method: "POST",
    headers: { apikey: ANON, authorization: `Bearer ${await getToken()}`, "content-type": "application/json" }, body: JSON.stringify(args) });
    return { status: r.status, json: await r.json().catch(() => null) }; };
  const ms = await rpc("mistake_samples", { p_days: 180 });
  const det = [];
  const fams = Array.isArray(ms.json) ? ms.json : [];
  if (ms.status !== 200) det.push(`mistake_samples: HTTP ${ms.status}`);
  else if (!fams.some((f) => f.times >= 2)) det.push(`no mistake counted twice after ${jobs.length} photos: ${JSON.stringify(fams).slice(0, 200)}`);
  const ex = fams.flatMap((f) => f.examples ?? [])[0];
  if (fams.length && !ex) det.push("repeated mistakes but no example photo kept");
  if (ex) {
    const ph = await rpc("mistake_photo", { p_review: ex.id });
    if (ph.status !== 200 || !String(ph.json ?? "").startsWith(e.child.id)) det.push(`the example photo could not be found: ${JSON.stringify(ph.json).slice(0, 120)}`);
  }
  results.push({ id: "ph-mistakes", group: "photo-mistake-count", say: "(after all the photos) which mistakes keep coming back?", reply: JSON.stringify(fams).slice(0, 400),
    expect: [], det, history: [], who: "child", judge: { pass: det.length ? false : true, why: "checked by the script" } });
} catch (err) { results.push({ id: "ph-mistakes", group: "photo-mistake-count", say: "", reply: "", expect: [], det: [String(err.message).slice(0, 160)], history: [], who: "child" }); }

// grading, 6 at a time
for (let i = 0; i < results.length; i += 6) {
  const b = results.slice(i, i + 6);
  const items = b.filter((r) => r.reply && !r.judge).map((r) => ({ id: r.id, who: "child", history: r.history, say: r.say, reply: r.reply, expect: r.expect }));
  if (!items.length) continue;
  const g = await fn("qa-judge", { token: process.env.DRAIN_TOKEN, items }, null, 180000);
  const v = new Map((g.json?.verdicts ?? []).map((x) => [String(x.id), x]));
  for (const r of b) if (!r.judge) r.judge = v.get(r.id) ?? { pass: null, why: "not graded" };
}
const fail = (r) => r.det.length || r.judge?.pass === false;
save("photos.json", { total: results.length, failed: results.filter(fail).length, results });
const md = [`# Photos of his page: ${results.length - results.filter(fail).length}/${results.length} passed`, "",
  ...results.filter(fail).map((r) => `- **${r.id} ${r.group}** — “${String(r.say).slice(0, 90)}” → “${String(r.reply).replace(/\s+/g, " ").slice(0, 240)}”\n  - ${[...r.det, r.judge?.pass === false ? `judge: ${r.judge.why}` : ""].filter(Boolean).join("; ")}`)].join("\n");
save("photos.md", md);
console.log(md.split("\n").slice(0, 40).join("\n"));
