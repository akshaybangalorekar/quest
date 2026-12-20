// read-paper — reads an uploaded paper (and its answer key, if one was given) on the server, start to finish.
//
// POST { paper_id }            from the app, signed in as a parent — starts or resumes the reading
// POST { paper_id, token }     from itself, to take the next step (each step is one small, retryable unit)
//
// Steps, kept in papers.read_state.stage:
//   reading  — one model call per question page: the page image plus the PDF's own text layer
//   answers  — the answer key: ONE text call for the whole key when it has a text layer (one call per page if not)
//   saving   — answers matched to questions by their printed number; questions written to the bank (no model)
//   checking — every question solved again independently, 10 per call; stored answer must match, or it goes to
//              the parent's review list with both answers shown
//   done
// For a 3-page paper with a 3-page key: about 3 + 1 + 5 = 9 model calls (it used to be 50+).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { llmFetch, serveQuest } from "./_shared/llm.ts";
import { sameAnswer } from "./_shared/quality.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "content-type": "application/json" } });

const READ_PROMPT = `This is one page of a maths test paper. List every question on it.
Rules:
- One row per question, in the order printed. "n" is the printed question number (a whole number), or null.
- "q": the question's own words, complete, nothing left out. Write maths plainly: fractions as 3/4, mixed numbers as
  2 1/3, powers as x^2, square roots as √(x), multiplication as ×, division as ÷. Copy every number exactly.
- Multiple choice: options in "options", exactly as printed, kept out of "q".
- A figure, table or diagram that the question needs: give its box on the page in "diagram" as fractions of the
  page {"x":..,"y":..,"w":..,"h":..} (top-left corner first), generously drawn, plus "kind":"complex"|"simple".
- "a": only if the page itself prints the answer. Otherwise "".
- Skip headings, instructions, section titles, page footers. Never invent or merge questions.
- If this page is an ANSWERS or SOLUTIONS page (a key, worked solutions, "answers" at the back of the paper), do not
  list its lines as questions: put them in "answers" as {"n":1,"a":"final answer","m":"one-line method"} instead.
Reply with JSON only: {"rows":[{"n":1,"q":"...","a":"","options":[],"diagram":null}],"answers":[]}`;

const KEY_PROMPT = `This is the answer key for a maths paper. For every question number, give the final answer and a
one-line method. Write maths plainly (3/4, x^2, √). Copy answers exactly as the key states them — do not correct
the key, even if you think it is wrong.
Reply with JSON only: {"answers":[{"n":1,"a":"92","m":"order of operations: 48 + 48 − 4"}]}`;

const CHECK_PROMPT = `You check maths questions before they are given to an 11-year-old. Solve EACH question yourself,
carefully, step by step in your head, using only its own words. Then report:
- "solvable": "YES" only if it has exactly one answer from the information given; otherwise "NO" with "why".
- "answer": your final answer only (value and unit; for multiple choice the text of the correct option).
Reply with JSON only: {"results":[{"i":1,"solvable":"YES","answer":"...","why":""}]}`;

function jsonOut(raw: string): any {
  const a = raw.indexOf("{"), b = raw.lastIndexOf("}");
  if (a < 0 || b <= a) return null;
  const body = raw.slice(a, b + 1);
  try { return JSON.parse(body); } catch { /* */ }
  try { return JSON.parse(body.replace(/\r?\n/g, " ")); } catch { return null; }
}

async function ask(purpose: "vision" | "text", system: string, content: any, fn: string, maxTokens = 6000) {
  const r = await llmFetch(purpose, { body: JSON.stringify({
    temperature: 0.1, max_tokens: maxTokens,
    messages: [{ role: "system", content: system }, { role: "user", content }],
  }) }, fn);
  if (!r.ok) throw new Error(`model: ${(await r.text()).slice(0, 200)}`);
  const b = await r.json();
  return jsonOut(String(b?.choices?.[0]?.message?.content ?? ""));
}

function toB64(buf: Uint8Array) {
  let s = "";
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

serveQuest(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const body = await req.json().catch(() => ({}));
  const paperId = Number(body.paper_id);
  if (!paperId) return json({ error: "paper_id required" }, 400);

  // who may do this: a signed-in parent, or this function calling itself with the drain token
  const { data: tok } = await admin.from("app_config").select("value").eq("key", "drain_token").maybeSingle();
  let allowed = !!(body.token && tok?.value && body.token === tok.value);
  if (!allowed) {
    const asUser = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    const { data: isP } = await asUser.rpc("is_parent");
    allowed = isP === true;
    // he may have a paper he added himself read (from the paperclip in his chat) — only his own
    if (!allowed) {
      const { data: { user } } = await asUser.auth.getUser();
      const { data: own } = user ? await admin.from("papers").select("id").eq("id", paperId).eq("student_id", user.id).eq("uploaded_by", user.id).maybeSingle() : { data: null };
      allowed = !!own;
    }
  }
  if (!allowed) return json({ error: "only a parent, or the child who added it, can have a paper read" }, 401);

  const { data: paper } = await admin.from("papers").select("*").eq("id", paperId).maybeSingle();
  if (!paper) return json({ error: "no such paper" }, 404);
  const st: any = paper.read_state ?? {};
  const now = Date.now();
  if (st.busy_until && Number(st.busy_until) > now && !body.token) return json({ ok: true, stage: st.stage, note: "already reading" });
  // "file": put an already-read paper's questions into topics — never re-reads it
  if (body.file) {
    if (st.stage && st.stage !== "done") return json({ ok: true, stage: st.stage, note: "still being read" });
    const { count } = await admin.from("problems").select("idx", { count: "exact", head: true }).eq("paper_id", paperId);
    if (!count) return json({ ok: true, stage: st.stage ?? "waiting", note: "nothing to file" });
    st.stage = "filing"; st.filing_stuck = 0;
  } else if (st.stage === "done" && !body.restart) return json({ ok: true, stage: "done" });

  const save = async (patch: any) => {
    Object.assign(st, patch);
    await admin.from("papers").update({ read_state: st }).eq("id", paperId);
  };
  // the next step runs in a fresh call, so no single call runs long; it survives the response being sent
  const next = async () => {
    st.hops = Number(st.hops ?? 0) + 1;
    if (st.hops > 80) { await save({ stage: "stopped", detail: "too many steps — stopped to be safe" }); return; }
    await save({ busy_until: 0 });
    const p = fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/read-paper`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ paper_id: paperId, token: tok?.value }),
    }).catch(() => {});
    // @ts-ignore EdgeRuntime is provided by Supabase
    if (typeof EdgeRuntime !== "undefined" && EdgeRuntime?.waitUntil) EdgeRuntime.waitUntil(p);
  };

  try {
    if (!st.stage || st.stage === "waiting" || body.restart) {
      await save({ stage: "reading", page: 1, rows: [], answers: null, inline: [], checked: 0, hops: 0, detail: "reading the questions" });
    } else if (st.stage === "stopped") {
      // "Read again" carries on from the step that failed — nothing already read is paid for twice
      await save({ stage: st.resume || "reading", hops: 0, detail: "carrying on" });
    }
    await save({ busy_until: now + 150000 });

    // ---------------- reading: one call per question page ----------------
    if (st.stage === "reading") {
      const { data: pages } = await admin.from("paper_pages").select("page_no, path, text")
        .eq("paper_id", paperId).order("page_no");
      const pg = (pages ?? []).find((p: any) => p.page_no === Number(st.page));
      if (!pg) {
        await save({ stage: (await keyFor(admin, paperId)) ? "answers" : "saving",
                     detail: `read ${(st.rows ?? []).length} questions` });
        await next(); return json({ ok: true, stage: st.stage });
      }
      const content: any[] = [{ type: "text", text: `Page ${pg.page_no}.` +
        (pg.text ? `\nThe page's own text layer (exact characters, but fractions and powers may be flattened —
use the image for their layout):\n${String(pg.text).slice(0, 12000)}` : "") }];
      if (/\.(jpe?g|png)$/i.test(String(pg.path ?? ""))) {
        const { data: blob } = await admin.storage.from("papers").download(pg.path);
        // the picture's real type: a PNG sent labelled as JPEG is refused by some readers (photo uploads read nothing)
        if (blob) content.push({ type: "image_url", image_url: { url: `data:${/^image\//.test(blob.type) ? blob.type : "image/jpeg"};base64,${toB64(new Uint8Array(await blob.arrayBuffer()))}` } });
      }
      const out = await ask("vision", READ_PROMPT, content, "read-paper:read");
      if (!(out?.rows ?? []).length) console.error(`read-paper: page ${pg.page_no} of paper ${paperId} gave no questions (${pg.text ? "has text" : "no text"}, ${pg.path})`);
      const rows = (out?.rows ?? []).filter((r: any) => String(r?.q ?? "").trim().length > 3)
        .map((r: any) => ({ ...r, page: pg.page_no }));
      // answers printed in the same file (a key at the back, or answers beside the questions)
      const inline = (out?.answers ?? []).filter((x: any) => x && x.n != null && String(x.a ?? "").trim());
      if (inline.length) st.inline = [...(st.inline ?? []), ...inline];
      await admin.from("paper_pages").update({ done: true }).eq("paper_id", paperId).eq("page_no", pg.page_no);
      await save({ rows: [...(st.rows ?? []), ...rows], page: Number(st.page) + 1,
                   detail: `read page ${pg.page_no} of ${(pages ?? []).length}` });
      await next(); return json({ ok: true, stage: "reading", page: pg.page_no, found: rows.length });
    }

    // ---------------- answers: the key, matched by number ----------------
    if (st.stage === "answers") {
      const keyId = await keyFor(admin, paperId);
      const { data: kp } = await admin.from("paper_pages").select("page_no, path, text")
        .eq("paper_id", keyId).order("page_no");
      const text = (kp ?? []).map((p: any) => String(p.text ?? "")).join("\n\n");
      let answers: any[] = [];
      if (text.replace(/\s/g, "").length > 200) {
        answers = (await ask("text", KEY_PROMPT, `The answer key's text:\n${text.slice(0, 30000)}`, "read-paper:key", 8000))?.answers ?? [];
      } else {
        for (const p of kp ?? []) {   // a scanned key: one call per page
          const { data: blob } = await admin.storage.from("papers").download(p.path);
          if (!blob) continue;
          const a = await ask("vision", KEY_PROMPT, [{ type: "text", text: `Page ${p.page_no} of the key.` },
            { type: "image_url", image_url: { url: `data:${/^image\//.test(blob.type) ? blob.type : "image/jpeg"};base64,${toB64(new Uint8Array(await blob.arrayBuffer()))}` } }],
            "read-paper:key");
          answers.push(...(a?.answers ?? []));
        }
      }
      await admin.from("paper_pages").update({ done: true }).eq("paper_id", keyId);
      await save({ answers, stage: "saving", detail: `answer key: ${answers.length} answers` });
      await next(); return json({ ok: true, stage: "answers", answers: answers.length });
    }

    // ---------------- saving: no model call ----------------
    if (st.stage === "saving") {
      // a separate key wins over answers found inside the paper; either beats none
      const byN = new Map([...(st.inline ?? []), ...(st.answers ?? [])].map((a: any) => [Number(a.n), a]));
      const rows = (st.rows ?? []).map((r: any) => {
        const k: any = byN.get(Number(r.n));
        return { q: String(r.q).trim(), a: String(r.a || k?.a || "").trim(),
                 ...(Array.isArray(r.options) && r.options.length >= 2 ? { options: r.options } : {}),
                 ...(r.diagram && typeof r.diagram === "object" ? { diagram: r.diagram, diagram_kind: String(r.diagram.kind ?? "complex") } : {}),
                 _n: r.n, _m: k?.m ?? "", _page: r.page };
      });
      const tab = String(paper.strand_hint || paper.title || "Paper").replace(/\.(pdf|jpe?g|png|html?)$/i, "").trim();
      const { error } = await admin.rpc("add_questions_trusted", {
        p_exam: paper.exam, p_strand: tab, p_rows: rows, p_paper: paperId, p_pages: rows.map((r: any) => r._page),
      });
      if (error) throw new Error(error.message);
      // the printed number and the key's method travel with each question
      for (const r of rows) {
        const { data: pr } = await admin.from("problems").select("chapter, idx")
          .eq("paper_id", paperId).eq("prompt", r.q).maybeSingle();
        if (!pr) continue;
        await admin.from("problems").update({ source_kind: "upload", source_ref: `${tab} · Q${r._n ?? "?"}`, status: "draft" })
          .eq("chapter", pr.chapter).eq("idx", pr.idx);
        if (r._m) await admin.from("problem_answers").update({ method: String(r._m).slice(0, 500) })
          .eq("chapter", pr.chapter).eq("idx", pr.idx);
      }
      await save({ stage: "checking", checked: 0, detail: `${rows.length} questions saved — now checking each one` });
      await next(); return json({ ok: true, stage: "saving", saved: rows.length });
    }

    // ---------------- checking: 10 questions per call ----------------
    if (st.stage === "checking") {
      const { data: qs } = await admin.from("problems").select("chapter, idx, prompt, options, diagram_box, diagram_svg")
        .eq("paper_id", paperId).eq("status", "draft").order("idx").limit(10);
      if (!(qs ?? []).length) {
        await admin.rpc("fold_upload_strands").then(() => {}, () => {});
        await save({ stage: "filing", detail: "putting each question in its topic" });
        await next(); return json({ ok: true, stage: "filing" });
      }
      const keys = await Promise.all((qs ?? []).map(async (q: any) =>
        (await admin.from("problem_answers").select("answer_key").eq("chapter", q.chapter).eq("idx", q.idx).maybeSingle()).data?.answer_key ?? ""));
      const list = (qs ?? []).map((q: any, i: number) =>
        `${i + 1}. ${q.prompt}${Array.isArray(q.options) && q.options.length ? `\n   Options: ${q.options.join(" | ")}` : ""}${(q.diagram_box || q.diagram_svg) ? "\n   (this question has a figure, not shown here)" : ""}`).join("\n\n");
      const out = await ask("text", CHECK_PROMPT, list, "read-paper:check", 8000);
      const res = new Map((out?.results ?? []).map((r: any) => [Number(r.i), r]));
      for (let i = 0; i < (qs ?? []).length; i++) {
        const q: any = qs![i], r: any = res.get(i + 1), key = String(keys[i] ?? "").trim();
        const hasFig = !!(q.diagram_box || q.diagram_svg);
        let status = "provisional", note: string | null = null;
        if (!r) { status = "failed"; note = "the checker did not answer for this one — please look at it"; }
        else if (String(r.solvable).toUpperCase() !== "YES" && !hasFig) { status = "failed"; note = `may not be answerable as written: ${String(r.why ?? "").slice(0, 160)}`; }
        else if (key && r.answer && !sameAnswer(r.answer, key)) {
          status = "failed";
          note = `the answer key says "${key.slice(0, 60)}", but solving it again gives "${String(r.answer).slice(0, 60)}" — please check which is right`;
        } else if (!key && r.answer) {
          await admin.from("problem_answers").update({ answer: String(r.answer), answer_key: String(r.answer), mark_mode: "llm", solved_by: "llm" })
            .eq("chapter", q.chapter).eq("idx", q.idx);
          note = "no answer in the paper — the answer was worked out by the coach";
        }
        await admin.from("problems").update({ status, status_note: note, status_at: new Date().toISOString() })
          .eq("chapter", q.chapter).eq("idx", q.idx);
      }
      await save({ checked: Number(st.checked ?? 0) + (qs ?? []).length, detail: `checked ${Number(st.checked ?? 0) + (qs ?? []).length} questions` });
      await next(); return json({ ok: true, stage: "checking" });
    }

    // ---------------- filing: each question into one of the exam's official topics (25 per call) ----------------
    if (st.stage === "filing") {
      const { data: mine0 } = await admin.from("problems").select("chapter, idx, prompt, status, status_note").eq("paper_id", paperId).limit(400);
      // a question already found to fit none of his exam topics stays with the paper and is not offered again
      const mine = (mine0 ?? []).filter((q: any) => !(q.status === "failed" && /^Not part of his exam topics/.test(String(q.status_note ?? ""))));
      const other = paper.other_subject ? String(paper.other_subject) : "";
      const chs = [...new Set((mine ?? []).map((q: any) => q.chapter))];
      const { data: here } = chs.length ? await admin.from("strands").select("n, title, source, exam_id").in("n", chs) : { data: [] as any[] };
      const holding = new Set((here ?? []).filter((t: any) => t.source !== "book").map((t: any) => t.n));
      const examId = (here ?? [])[0]?.exam_id;
      // a school / tutor paper is filed only into its own subject's topics; an exam paper into the maths topics as before
      const { data: topics } = !examId ? { data: [] as any[] } : other
        ? await admin.from("strands").select("n, title").eq("exam_id", examId).eq("source", "book").eq("subject", other).not("title", "ilike", "%to be sorted%").order("n")
        : await admin.from("strands").select("n, title").eq("exam_id", examId).eq("source", "book")
            .not("title", "ilike", "%verbal%").not("title", "ilike", "%reading%").order("n");
      const todo = (mine ?? []).filter((q: any) => holding.has(q.chapter)).slice(0, 25);
      if (!todo.length || !(topics ?? []).length) {
        const { count: ready } = await admin.from("problems").select("idx", { count: "exact", head: true })
          .eq("paper_id", paperId).in("status", ["cleared", "provisional"]);
        const { count: all } = await admin.from("problems").select("idx", { count: "exact", head: true }).eq("paper_id", paperId);
        await save({ stage: "done", busy_until: 0,
                     detail: `${ready ?? 0} ready · ${Math.max(0, (all ?? 0) - (ready ?? 0))} for you to review` });
        return json({ ok: true, stage: "done" });
      }
      const names = (topics ?? []).map((t: any) => String(t.title).split(" · ").pop());
      const out = await ask("text", `You sort questions into the official topics of one exam. For each question pick
exactly one topic from this list, copied exactly: ${names.join(" | ")}.${other ? `
These questions come from a school or tutor sheet, not the exam: if a question fits none of the topics, give "none".` : ""}
Reply with JSON only: {"items":[{"i":1,"topic":"..."}]}`,
        todo.map((q: any, i: number) => `${i + 1}. ${String(q.prompt).slice(0, 300)}`).join("\n"), "read-paper:file", 2500);
      const pick = new Map((out?.items ?? []).map((r: any) => [Number(r.i), String(r.topic ?? "").trim().toLowerCase()]));
      let moved = 0;
      for (let i = 0; i < todo.length; i++) {
        const want = pick.get(i + 1);
        if (other && want === "none") {
          await admin.from("problems").update({ status: "failed", status_note: "Not part of his exam topics — kept with the school / tutor paper, not used for practice" })
            .eq("chapter", todo[i].chapter).eq("idx", todo[i].idx);
          moved++; continue;
        }
        const t = (topics ?? []).find((x: any) => String(x.title).split(" · ").pop()!.toLowerCase() === want);
        if (!t) continue;
        const { data: nx } = await admin.rpc("next_question_idx", { p_chapter: t.n });
        if (!nx) continue;
        const { error } = await admin.rpc("move_question", { p_from_chapter: todo[i].chapter, p_from_idx: todo[i].idx, p_to_chapter: t.n, p_to_idx: nx });
        if (!error) moved++;
      }
      // a batch where nothing could be placed ends the step, so it never loops
      if (!moved) st.filing_stuck = Number(st.filing_stuck ?? 0) + 1;
      if (Number(st.filing_stuck ?? 0) >= 2) {
        await save({ stage: "done", busy_until: 0, detail: "read — some questions could not be put in a topic" });
        return json({ ok: true, stage: "done" });
      }
      await save({ detail: `put ${moved} questions in their topics` });
      await next(); return json({ ok: true, stage: "filing" });
    }

    return json({ ok: true, stage: st.stage });
  } catch (e) {
    // a failed step stops here and says why; pressing "Read again" resumes from the same step
    await save({ stage: "stopped", busy_until: 0, resume: st.stage, detail: String((e as Error)?.message ?? e).slice(0, 200) });
    return json({ error: "read failed", detail: st.detail }, 500);
  }
});

/* the answer key uploaded for this paper, if any */
async function keyFor(admin: any, paperId: number) {
  const { data } = await admin.from("papers").select("id").eq("answers_for", paperId).limit(1).maybeSingle();
  return data?.id ?? null;
}
