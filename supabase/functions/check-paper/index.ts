// check-paper — he (or a parent) sends photos or a PDF of a paper he has just done; Ananya marks it.
//
// POST { pages: ["<uid>/paper-....jpg", ...], paper_id?: number, exam?: "aas" }
//   paper_id: a paper that is in Quest — his answers are read from his pages and marked against its answer key
//             (marked_by "key": the database's marking rule, the same as the answer box)
//   no paper_id: the questions are read from his pages too, and solved here (marked_by "coach": said so to him)
//
// What comes back, and what he sees: the score, every question he did with ✓ / ✗, the ones he left blank, and for
// each wrong one where to look and one question — never the right answer. A long sheet is read two pages at a time. Each question's detail is kept as a working_reviews row (stage "paper"), so the same kind of slip is
// counted and a parent can see his page for it; the paper is kept in paper_checks for Ananya to go through.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { llmFetch, serveQuest } from "./_shared/llm.ts";
import { GUARDRAILS } from "./_shared/ananya.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const MODEL = "glm5.3-flash";
const FAMILIES = ["calculation slip", "copied a number wrong", "misread the question", "forgot a step", "wrong operation",
  "order of operations", "percentage of the wrong amount", "units not converted", "carrying or borrowing", "fractions",
  "no working shown", "other"];

const READ_ANSWERS = `These are photos of some pages of an 11-year-old's answer sheet for a paper he has just done (the pages
are in order; the page numbers are given below). The questions are NOT on these pages — only his numbers, working and
answers. Usually he writes the question number at the left margin ("1.", "12", "Q12"), then his working; his final
answer is the one he boxed or circled — if nothing is boxed, it is the last result of his working on that question.
Go down every page and read EVERY question number on it — a page often has 5 to 15 of them. A number with nothing after
it is a question he skipped: leave it out. For a multiple-choice answer give the letter or the option he chose. If an
answer is crossed out, take the one he kept. If you cannot read his final answer, give "" and set "unreadable": true.
Never guess an answer and never invent a question number.
Reply with JSON only: {"answers":[{"n":"1","his":"","unreadable":false,"page":1}]}`;

const READ_AND_MARK = `These are photos of an 11-year-old's work on a paper he has just done (one or more pages, in order): the
questions may be printed on the page, with his answers and working written in. For EVERY question you can see:
- "n": its number as printed (or as he wrote it); "question": the question, as printed (short, enough to recognise it);
- "his": his final answer ("" if he left it blank); "working": a few words on what his working shows, if any;
- solve it yourself, carefully, and check your answer; "answer": your answer; "right": true / false (or null if you
  cannot read the question or his answer well enough to be sure — never guess);
- for a wrong one: "slip_kind" (3–6 words), "slip_family" (exactly one of: ${FAMILIES.map((f) => `"${f}"`).join(", ")}),
  "look_at" (WHERE to look on his page — never the fix, never the right number), "probe" (ONE question, one sentence,
  that makes him find it), "fix" (one sentence, for the coach only), "check_question" (a similar question with new numbers).
Messy handwriting, pencil, colours, crossings-out and ruled lines are normal: read them as a teacher would.
Reply with JSON only: {"title":"","items":[{"n":"","question":"","his":"","working":"","answer":"","right":true,"slip_kind":"","slip_family":"","look_at":"","probe":"","fix":"","check_question":""}]}`;

const REVIEW_WRONG = `An 11-year-old got these questions wrong on a paper (his answer is below). For each: name the slip
without giving the right answer. VOICE for look_at and probe: given below. Reply with JSON only:
{"items":[{"n":"","slip_kind":"3–6 words","slip_family":"one of ${FAMILIES.join(" | ")}","look_at":"where to look — never the fix or the number","probe":"ONE question","fix":"one sentence, coach only","check_question":"similar, new numbers"}]}`;

serveQuest(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const auth = req.headers.get("Authorization") ?? "";
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const asUser = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: auth } } });
    const { data: { user: me } } = await asUser.auth.getUser();
    if (!me) return json({ error: "not signed in" }, 401);
    // a parent sends it for him: the paper is his, the pages stay in the sender's own folder
    const { data: who } = await asUser.rpc("viewing_student");
    const student = String(who ?? me.id);
    const { data: isParent } = await asUser.rpc("is_parent");

    // read_only: read his sheet and send back what was read, for him (or a parent) to check before anything is marked.
    // answers: the answers as he confirmed them — marked as they are, nothing read again (22 Dec: a child's sheet is
    // misread too often to mark it unseen — "3 could not read", letters taken for numbers)
    const { pages = [], paper_id = null, read_only = false, answers = null } = await req.json();
    const list = (Array.isArray(pages) ? pages : []).map(String).slice(0, 12);
    if (!list.length) return json({ error: "no pages" }, 400);
    if (list.some((p) => !p.startsWith(me.id))) return json({ error: "not your pages" }, 403);

    const num = (s: unknown) => (String(s ?? "").match(/\d+/)?.[0] ?? "");
    const images: any[] = [];
    for (const p of list) {
      const { data: f, error } = await admin.storage.from("working").download(p);
      if (error || !f) return json({ error: "could not read a page" }, 400);
      images.push({ type: "image_url", image_url: { url: `data:${f.type || "image/jpeg"};base64,${b64(new Uint8Array(await f.arrayBuffer()))}` } });
    }
    const ask = async (system: string, text: string, imgs: any[] = [], max = 3500) => {
      const r = await llmFetch("child", { body: JSON.stringify({ model: MODEL, temperature: 0.1, max_tokens: max,
        messages: [{ role: "system", content: `${system}\n\n${GUARDRAILS}` },
                   { role: "user", content: [{ type: "text", text }, ...imgs] }] }) });
      if (!r.ok) throw new Error(`model call failed: ${r.status}`);
      const raw = String((await r.json())?.choices?.[0]?.message?.content ?? "");
      return JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
    };
    // a long answer sheet is read a few pages at a time: one call with nine pages read only the last question
    const PER = 2;
    const batches: { from: number; imgs: any[] }[] = [];
    for (let i = 0; i < images.length; i += PER) batches.push({ from: i + 1, imgs: images.slice(i, i + PER) });
    const missedPages: number[] = [];
    const readAll = async (system: string, text: string, key: string, max: number) => {
      const out = await Promise.all(batches.map(async (b) => {
        const pagesTxt = `These are pages ${b.from}${b.imgs.length > 1 ? `–${b.from + b.imgs.length - 1}` : ""} of ${images.length}.`;
        for (let tries = 0; tries < 2; tries++) {
          try {
            const r = await ask(system, `${text} ${pagesTxt}`, b.imgs, max);
            return ((r?.[key] ?? []) as any[]).map((x) => ({ ...x, page: Math.min(b.from + b.imgs.length - 1, Math.max(b.from, Number(x.page) || b.from)), _title: r?.title }));
          } catch (e) { console.error(`pages from ${b.from}: ${e}`); }
        }
        for (let k = 0; k < b.imgs.length; k++) missedPages.push(b.from + k);
        return [];
      }));
      // one row per question number: a readable answer beats an unreadable one; otherwise the first page it was on
      const seen = new Map<string, any>();
      for (const x of out.flat()) {
        const n = num(x.n) || String(x.n ?? "").trim();
        if (!n) continue;
        const was = seen.get(n);
        const good = (y: any) => !y.unreadable && String(y.his ?? "").trim() !== "";
        if (!was || (!good(was) && good(x))) seen.set(n, { ...x, n });
      }
      return { rows: [...seen.values()], title: String(out.flat().find((x) => x._title)?._title ?? "") };
    };
    // what he reads is said to him ("you"); a parent reads about him
    const voice = isParent ? `about him, for his parent ("he", "his")` : `TO him, as his coach ("you", "your") — never "he" or "his"`;
    const toYou = (t: string) => isParent ? t : String(t ?? "")
      .replace(/\bhe has\b/gi, "you have").replace(/\bhe is\b/gi, "you are").replace(/\bhe was\b/gi, "you were")
      .replace(/\bhe does\b/gi, "you do").replace(/\bhe's\b/gi, "you're").replace(/\bhimself\b/gi, "yourself")
      .replace(/\bhis\b/gi, "your").replace(/\bhim\b/gi, "you").replace(/\bhe\b/gi, "you");

    let items: any[] = [], title = "", markedBy: "key" | "coach" = "coach", paperTotal: number | null = null, blank: string[] = [];
    let byOrder = false, suspect = false;   // the questions in Quest carry no printed numbers: they were paired with his by their order
    if (paper_id) {
      // a paper in Quest: his answers against the answer key, with the database's own marking rule
      const { data: paper } = await admin.from("papers").select("id, title").eq("id", paper_id).maybeSingle();
      if (!paper) return json({ error: "no such paper" }, 404);
      title = String(paper.title ?? "").replace(/\.[a-z0-9]+$/i, "");
      const { data: qs } = await admin.from("problems").select("chapter, idx, prompt, source_ref, paper_page").eq("paper_id", paper_id).order("paper_page").order("idx");
      const { data: keys } = await admin.from("problem_answers").select("chapter, idx, answer_key, answer, method")
        .in("chapter", [...new Set(((qs ?? []) as any[]).map((q) => q.chapter))]);
      const keyOf = new Map(((keys ?? []) as any[]).map((k) => [`${k.chapter}/${k.idx}`, k]));
      // the printed number is the last "Q<n>" of source_ref ("AAS … (50 Questions) · Q41") — the first number in it was
      // the 50 of the title, so every question was "50". If the numbers are not there, the order on the paper is used.
      const qn = (s: unknown) => { const t = String(s ?? ""); return t.match(/Q\s*(\d+)\s*$/i)?.[1] ?? [...t.matchAll(/\bQ\s*(\d+)/gi)].pop()?.[1] ?? ""; };
      let pairs = ((qs ?? []) as any[]).map((q) => [qn(q.source_ref), q] as [string, any]);
      if (new Set(pairs.map((p) => p[0]).filter(Boolean)).size < pairs.length * 0.8) { pairs = ((qs ?? []) as any[]).map((q, i) => [String(i + 1), q]); byOrder = true; }
      const byNum = new Map(pairs);
      paperTotal = byNum.size;
      const confirmed = Array.isArray(answers) ? (answers as any[]).map((a) => ({ n: num(a?.n), his: String(a?.his ?? "").trim().slice(0, 60), unreadable: false, page: Number(a?.page) || 1 }))
        .filter((a) => a.n) : null;
      const read = confirmed ? { rows: confirmed, title: "" }
        : await readAll(READ_ANSWERS, `Paper: ${title}. It has ${byNum.size} questions, numbered 1 to ${byNum.size}. ` +
            `Multiple-choice answers are usually a single letter A–E: read them as letters.`, "answers", 3000);
      if (read_only) {
        // what was read, question by question 1..N (the paper's numbers), with the ones that could not be read marked
        const got = new Map(read.rows.map((a: any) => [num(a.n), a]));
        const top = Math.max(byNum.size, ...read.rows.map((a: any) => Number(num(a.n)) || 0));
        const rows = Array.from({ length: Math.min(top, 80) }, (_, i) => {
          const a: any = got.get(String(i + 1));
          return { n: String(i + 1), his: a && !a.unreadable ? String(a.his ?? "") : "", unsure: !!a?.unreadable, page: a?.page ?? null, inQuest: byNum.has(String(i + 1)) };
        });
        return json({ read_only: true, title, paper_total: byNum.size, rows, missed_pages: missedPages.sort((x, y) => x - y) });
      }
      markedBy = "key";
      for (const a of read.rows) {
        const q = byNum.get(num(a.n));
        if (!q) continue;
        const k = keyOf.get(`${q.chapter}/${q.idx}`);
        const key = String(k?.answer_key ?? k?.answer ?? "").trim();
        let right: boolean | null = null;
        // one marking rule, the database's: a letter means its option ("A" is "4000" when A is 4000 — 22 Dec: every letter
        // he wrote was marked wrong against keys written as the option)
        if (!a.unreadable && key && String(a.his ?? "").trim()) right = !!(await admin.rpc("same_answer_q", { p_chapter: q.chapter, p_idx: q.idx, a: String(a.his), b: key })).data;
        items.push({ n: num(a.n), question: q.prompt, his: String(a.his ?? ""), right, chapter: q.chapter, idx: q.idx, method: k?.method ?? "", key, page: a.page });
      }
      const done = new Set(items.map((x) => x.n));
      blank = [...byNum.keys()].filter((n) => !done.has(n)).sort((a, b) => Number(a) - Number(b));
      // A MARKING THAT LOOKS BROKEN IS NOT TOLD TO HIM, NOR PUT ON HIS RECORD (22 Dec: "everything is wrong" on a paper he
      // had 18 of 20 right). Nearly all wrong against a key, or his sheet going past the paper's last question when they
      // were paired by order, means the key or the numbering is off: the wrong ones are held as "to be checked".
      {
        const markedN = items.filter((x) => x.right !== null).length, rightN = items.filter((x) => x.right === true).length;
        const maxHis = Math.max(0, ...items.map((x) => Number(x.n) || 0), ...read.rows.map((a: any) => Number(num(a.n)) || 0));
        suspect = markedN >= 6 && (rightN / markedN < 0.3 || (byOrder && maxHis > byNum.size));
        if (suspect) {
          console.warn(`check-paper: marking looks wrong (${rightN}/${markedN} right, by order: ${byOrder}, his last ${maxHis} of ${byNum.size}) — held`);
          for (const x of items) if (x.right === false) { x.right = null; x.held = true; }
        }
      }
      // what he got wrong: where to look and one question, from his page (never the answer)
      const wrong = items.filter((x) => x.right === false);
      const groups: any[][] = [];
      for (let i = 0; i < wrong.length; i += 6) groups.push(wrong.slice(i, i + 6));
      await Promise.all(groups.map(async (g) => {
        try {
          const rv = await ask(REVIEW_WRONG, `VOICE: write look_at and probe ${voice}.\n\n` +
            g.map((x) => `Q${x.n}: ${x.question}\nHis answer: ${x.his}\nThe method (coach only): ${x.method} (answer: ${x.key})`).join("\n\n"));
          for (const r of (rv.items ?? []) as any[]) {
            const { n: _n, ...rest } = r;
            Object.assign(items.find((x) => x.n === num(r.n) && x.right === false) ?? {}, rest);
          }
        } catch (e) { console.error("review of wrong answers failed:", e); }
      }));
      // his answers count on his record, exactly as if he had typed them (only when he sent it himself)
      if (!isParent) {
        const marked = items.filter((x) => x.right !== null);
        for (let i = 0; i < marked.length; i += 5) await Promise.all(marked.slice(i, i + 5).map((x) =>
          asUser.rpc("submit_answer", { p_chapter: x.chapter, p_idx: x.idx, p_answer: x.his, p_hints: 0, p_working: true,
            p_mode: "paper", p_seconds: null, p_exam_id: null }).then(() => {}, () => {})));
      }
    } else {
      // not in Quest: read the questions from his pages and mark them here — said so to him ("coach's marking")
      const read = await readAll(READ_AND_MARK, `Mark this paper. VOICE: write look_at and probe ${voice}.`, "items", 6000);
      title = read.title;
      items = read.rows.slice(0, 60).map((x) => ({ ...x, n: String(x.n ?? "").replace(/^q\s*/i, ""), his: String(x.his ?? ""),
        right: x.right === true ? true : x.right === false ? false : null }));
    }

    // never send the right answer of a wrong one to his screen, even if the model put it in a hint
    const leaks = (t: string, a: string) => a && a.length < 25 && new RegExp(`(^|[^0-9a-z/.])${a.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}([^0-9a-z/.%]|$)`, "i").test(t);
    items.sort((a, b) => (Number(num(a.n)) || 999) - (Number(num(b.n)) || 999));
    for (const x of items) if (x.right === false) {
      x.look_at = toYou(String(x.look_at ?? "")); x.probe = toYou(String(x.probe ?? ""));
      const a = String(x.key ?? x.answer ?? "");
      for (const f of ["look_at", "probe"]) if (leaks(String(x[f] ?? ""), a)) x[f] = f === "probe" ? "Read that question again slowly — what does it ask you to find?" : "Look again at your working for this one.";
      if ((String(x.probe ?? "").match(/\?/g) ?? []).length > 1) x.probe = (String(x.probe).match(/[^?]*\?/) ?? [x.probe])[0].trim();
    }

    // each question's detail is kept like a photo of his working, so repeated slips are counted and shown to a parent
    const reviewRows: any[] = [];
    for (const x of items) {
      const fam = x.right === false ? (FAMILIES.includes(String(x.slip_family ?? "").toLowerCase()) ? String(x.slip_family).toLowerCase()
        : (await admin.rpc("slip_of", { t: String(x.slip_kind ?? "") })).data ?? null) : null;
      reviewRows.push({
        student_id: student, chapter: x.chapter ?? 0, idx: x.idx ?? 0, image_path: list[Math.max(0, Math.min(list.length - 1, Number(x.page ?? 1) - 1))],
        stage: "paper", model: MODEL, slip_family: fam,
        feedback: { question: x.question ?? "", his: x.his, right: x.right, whats_right: "", look_at: x.look_at ?? "", probe: x.probe ?? "",
                    slip_kind: x.slip_kind ?? (x.right === false ? "" : "none"), fix: x.fix ?? "", check_question: x.check_question ?? "", n: x.n },
      });
    }
    if (reviewRows.length) {
      const { data: rows, error: rerr } = await admin.from("working_reviews").insert(reviewRows).select("id");
      if (rerr) console.error("working_reviews:", rerr.message);
      (rows ?? []).forEach((r: any, i: number) => { if (items[i]) items[i].review_id = r.id; });
    }
    const kept = items.map((x) => ({ n: x.n, question: String(x.question ?? "").slice(0, 300), his: x.his, right: x.right, review_id: x.review_id, ...(x.held ? { held: true } : {}) }));
    const right = items.filter((x) => x.right === true).length;
    const base = { student_id: student, sent_by: me.id, by_parent: !!isParent,
      paper_id: paper_id ?? null, title: title || null, pages: list, total: items.length, right_: right, marked_by: markedBy, items: kept };
    let { data: chk, error: cerr } = await admin.from("paper_checks").insert({ ...base, paper_total: paperTotal, blank }).select("id").maybeSingle();
    if (cerr) ({ data: chk } = await admin.from("paper_checks").insert(base).select("id").maybeSingle());   // before migration 190

    // what the screen gets: the score, and where to look for each wrong one — never a right answer
    return json({ id: chk?.id ?? null, title, total: items.length, right, marked_by: markedBy, suspect,
      paper_total: paperTotal, blank, missed_pages: missedPages.sort((a, b) => a - b),
      items: items.map((x) => ({ n: x.n, his: x.his, right: x.right })),
      unsure: items.filter((x) => x.right === null).map((x) => x.n),
      wrong: items.filter((x) => x.right === false).map((x) => ({ n: x.n, question: String(x.question ?? "").slice(0, 200), his: x.his,
        look_at: x.look_at ?? "", probe: x.probe ?? "", review_id: x.review_id })) });
  } catch (e) {
    return json({ error: String((e as Error)?.message ?? e) }, 500);
  }
});

function b64(buf: Uint8Array): string {
  let s = "";
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "content-type": "application/json" } });
}
