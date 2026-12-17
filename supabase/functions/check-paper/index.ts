// check-paper — he (or a parent) sends photos or a PDF of a paper he has just done; Ananya marks it.
//
// POST { pages: ["<uid>/paper-....jpg", ...], paper_id?: number, exam?: "aas" }
//   paper_id: a paper that is in Quest — his answers are read from his pages and marked against its answer key
//             (marked_by "key": the database's marking rule, the same as the answer box)
//   no paper_id: the questions are read from his pages too, and solved here (marked_by "coach": said so to him)
//
// What comes back, and what he sees: the score, and for each wrong one where to look and one question — never the
// right answer. Each question's detail is kept as a working_reviews row (stage "paper"), so the same kind of slip is
// counted and a parent can see his page for it; the paper is kept in paper_checks for Ananya to go through.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { llmFetch } from "./_shared/llm.ts";
import { GUARDRAILS } from "./_shared/ananya.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const MODEL = "glm5.3-flash";
const FAMILIES = ["calculation slip", "copied a number wrong", "misread the question", "forgot a step", "wrong operation",
  "order of operations", "percentage of the wrong amount", "units not converted", "carrying or borrowing", "fractions",
  "no working shown", "other"];

const READ_ANSWERS = `These are photos of an 11-year-old's answers to a paper he has just done (one or more pages, in order).
Read every answer he wrote. Use the question numbers as he wrote them (1, 2, 3 … or Q1, 1), a), b) …). For a
multiple-choice answer give the letter or the option he chose. If an answer is crossed out, take the one he kept.
If you cannot read an answer, give "" and set "unreadable": true for it. Never guess. Never invent a question number.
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

const REVIEW_WRONG = `An 11-year-old got these questions wrong on a paper (his answer, and his page, are below). For each: name
the slip without giving the right answer. Reply with JSON only:
{"items":[{"n":"","slip_kind":"3–6 words","slip_family":"one of ${FAMILIES.join(" | ")}","look_at":"where to look — never the fix or the number","probe":"ONE question","fix":"one sentence, coach only","check_question":"similar, new numbers"}]}`;

Deno.serve(async (req) => {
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

    const { pages = [], paper_id = null } = await req.json();
    const list = (Array.isArray(pages) ? pages : []).map(String).slice(0, 12);
    if (!list.length) return json({ error: "no pages" }, 400);
    if (list.some((p) => !p.startsWith(me.id))) return json({ error: "not your pages" }, 403);

    const images: any[] = [];
    for (const p of list) {
      const { data: f, error } = await admin.storage.from("working").download(p);
      if (error || !f) return json({ error: "could not read a page" }, 400);
      images.push({ type: "image_url", image_url: { url: `data:${f.type || "image/jpeg"};base64,${b64(new Uint8Array(await f.arrayBuffer()))}` } });
    }
    const ask = async (system: string, text: string, withImages = true, max = 3500) => {
      const r = await llmFetch("child", { body: JSON.stringify({ model: MODEL, temperature: 0.1, max_tokens: max,
        messages: [{ role: "system", content: `${system}\n\n${GUARDRAILS}` },
                   { role: "user", content: [{ type: "text", text }, ...(withImages ? images : [])] }] }) });
      if (!r.ok) throw new Error(`model call failed: ${r.status}`);
      const raw = String((await r.json())?.choices?.[0]?.message?.content ?? "");
      return JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
    };

    let items: any[] = [], title = "", markedBy: "key" | "coach" = "coach";
    if (paper_id) {
      // a paper in Quest: his answers against the answer key, with the database's own marking rule
      const { data: paper } = await admin.from("papers").select("id, title").eq("id", paper_id).maybeSingle();
      if (!paper) return json({ error: "no such paper" }, 404);
      title = String(paper.title ?? "").replace(/\.[a-z0-9]+$/i, "");
      const { data: qs } = await admin.from("problems").select("chapter, idx, prompt, source_ref, paper_page").eq("paper_id", paper_id).order("paper_page").order("idx");
      const { data: keys } = await admin.from("problem_answers").select("chapter, idx, answer_key, answer, method")
        .in("chapter", [...new Set(((qs ?? []) as any[]).map((q) => q.chapter))]);
      const keyOf = new Map(((keys ?? []) as any[]).map((k) => [`${k.chapter}/${k.idx}`, k]));
      const num = (s: string) => (String(s ?? "").match(/\d+/)?.[0] ?? "");
      const byNum = new Map(((qs ?? []) as any[]).map((q, i) => [num(q.source_ref) || String(i + 1), q]));
      const read = await ask(READ_ANSWERS, `Paper: ${title}. ${byNum.size} questions.`);
      markedBy = "key";
      for (const a of (read.answers ?? []) as any[]) {
        const q = byNum.get(num(a.n));
        if (!q) continue;
        const k = keyOf.get(`${q.chapter}/${q.idx}`);
        const key = String(k?.answer_key ?? k?.answer ?? "").trim();
        let right: boolean | null = null;
        if (!a.unreadable && key && String(a.his ?? "").trim()) right = !!(await admin.rpc("same_answer", { a: String(a.his), b: key })).data;
        items.push({ n: num(a.n), question: q.prompt, his: String(a.his ?? ""), right, chapter: q.chapter, idx: q.idx, method: k?.method ?? "", key });
      }
      // what he got wrong: where to look and one question, from his page (never the answer)
      const wrong = items.filter((x) => x.right === false);
      if (wrong.length) {
        try {
          const rv = await ask(REVIEW_WRONG, wrong.map((x) => `Q${x.n}: ${x.question}\nHis answer: ${x.his}\nThe method (coach only): ${x.method} (answer: ${x.key})`).join("\n\n"));
          for (const r of (rv.items ?? []) as any[]) Object.assign(items.find((x) => x.n === num(r.n) && x.right === false) ?? {}, r);
        } catch (e) { console.error("review of wrong answers failed:", e); }
      }
      // his answers count on his record, exactly as if he had typed them (only when he sent it himself)
      if (!isParent) for (const x of items) if (x.right !== null) {
        await asUser.rpc("submit_answer", { p_chapter: x.chapter, p_idx: x.idx, p_answer: x.his, p_hints: 0, p_working: true,
          p_mode: "paper", p_seconds: null, p_exam_id: null }).then(() => {}, () => {});
      }
    } else {
      // not in Quest: read the questions from his pages and mark them here — said so to him ("coach's marking")
      const read = await ask(READ_AND_MARK, "Mark this paper.", true, 6000);
      title = String(read.title ?? "");
      items = ((read.items ?? []) as any[]).slice(0, 60).map((x) => ({ ...x, n: String(x.n ?? ""), his: String(x.his ?? ""),
        right: x.right === true ? true : x.right === false ? false : null }));
    }

    // never send the right answer of a wrong one to his screen, even if the model put it in a hint
    const leaks = (t: string, a: string) => a && a.length < 25 && new RegExp(`(^|[^0-9a-z/.])${a.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}([^0-9a-z/.%]|$)`, "i").test(t);
    for (const x of items) if (x.right === false) {
      const a = String(x.key ?? x.answer ?? "");
      for (const f of ["look_at", "probe"]) if (leaks(String(x[f] ?? ""), a)) x[f] = f === "probe" ? "Read that question again slowly — what does it ask you to find?" : "Look again at your working for this one.";
      if ((String(x.probe ?? "").match(/\?/g) ?? []).length > 1) x.probe = (String(x.probe).match(/[^?]*\?/) ?? [x.probe])[0].trim();
    }

    // each question's detail is kept like a photo of his working, so repeated slips are counted and shown to a parent
    for (const x of items) {
      const fam = x.right === false ? (FAMILIES.includes(String(x.slip_family ?? "").toLowerCase()) ? String(x.slip_family).toLowerCase()
        : (await admin.rpc("slip_of", { t: String(x.slip_kind ?? "") })).data ?? null) : null;
      const { data: row } = await admin.from("working_reviews").insert({
        student_id: student, chapter: x.chapter ?? 0, idx: x.idx ?? 0, image_path: list[Math.max(0, Math.min(list.length - 1, Number(x.page ?? 1) - 1))],
        stage: "paper", model: MODEL, slip_family: fam,
        feedback: { question: x.question ?? "", his: x.his, right: x.right, whats_right: "", look_at: x.look_at ?? "", probe: x.probe ?? "",
                    slip_kind: x.slip_kind ?? (x.right === false ? "" : "none"), fix: x.fix ?? "", check_question: x.check_question ?? "", n: x.n },
      }).select("id").maybeSingle();
      x.review_id = row?.id ?? null;
    }
    const kept = items.map((x) => ({ n: x.n, question: String(x.question ?? "").slice(0, 300), his: x.his, right: x.right, review_id: x.review_id }));
    const right = items.filter((x) => x.right === true).length;
    const { data: chk } = await admin.from("paper_checks").insert({ student_id: student, sent_by: me.id, by_parent: !!isParent,
      paper_id: paper_id ?? null, title: title || null, pages: list, total: items.length, right_: right, marked_by: markedBy, items: kept })
      .select("id").maybeSingle();

    // what the screen gets: the score, and where to look for each wrong one — never a right answer
    return json({ id: chk?.id ?? null, title, total: items.length, right, marked_by: markedBy,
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
