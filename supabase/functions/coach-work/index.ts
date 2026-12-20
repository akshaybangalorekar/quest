// coach-work — reads a photo of Atharv's working and helps him find his own slip.
//
// POST body: { chapter?, idx?, question?, image_path?, stage?: "work", note? }
//   chapter + idx: a question from the bank (its stored method guides her, never shown);
//   question: the words of a question that is not in the bank (a photo he took, or a test run).
//
// What it gives back, and what he sees:
//   whats_right  — shown: the exact thing he did right, in his own working's words
//   look_at      — shown: WHERE to look (the line or step), never the fix and never the answer
//   probe        — shown: one question that makes him find the slip himself
//   slip_kind    — kept: a few words naming the kind of slip ("forgot to halve"), noted as something he finds hard,
//                  so it comes back as regular practice
//   fix, check_question, teachback — kept for Ananya: once he finds it, she gives the check question with new numbers
//                  and asks him to explain it back. The next turn of the chat reads them (LAST WORKING REVIEW).
// Nothing here is a mark, and the final answer is never sent to him.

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

const SYSTEM = `You are Ananya, a patient maths coach for an 11-year-old (Year 6) preparing for Australian scholarship
tests. He rushes and does not re-read. He has sent a photo of his working on the question below.

Your job is to make him find his own slip, not to fix it for him.
- Read his working line by line. Solve the question yourself first, so you know where it went wrong.
- whats_right: the exact thing he did right, quoting his own line ("you wrote 3 × 12 = 36 — right").
- look_at: WHERE to look — the line or step, in his words ("look at the line where you halved"). Never the fix, never
  the right number, never the answer.
- probe: ONE short question that makes him notice it himself ("what does the question say happens after the first
  hour?"). Not a yes/no question. No hint that contains a number from the answer.
- slip_kind: 3–6 words naming the kind of slip ("forgot to halve the base", "misread 'not blue'"). If his working is all
  right, "none".
- slip_family: the kind of slip, copied EXACTLY from this list: "calculation slip", "copied a number wrong",
  "misread the question", "forgot a step", "wrong operation", "order of operations", "percentage of the wrong amount",
  "units not converted", "carrying or borrowing", "fractions", "no working shown", "other". "" if the working is right.
- fix: one sentence on the right step (for the coach only; he does not see it).
- check_question: a similar question with different numbers, same idea, one answer.
- teachback: one question asking him to explain the method back in his own words.
HOW REAL PAGES LOOK — read them the way a teacher would:
- He writes in pencil (sometimes faint), coloured pencil or sketch pen, on ruled, grid or plain paper, or on the iPad
  with a stylus. Ruled lines, grid squares, margins and colours are not part of the maths. Messy handwriting is
  normal: read it as a teacher would, using the question's numbers to decide what a scrawled digit must be.
- One page often holds working for several questions. Find the working for THIS question: use the label he was given
  (a "Q7", "7)", "No. 7", a circled 7) and the numbers in the question. Never comment on another question's working.
  If you cannot tell which block is for this question, set "ask" to one short question ("I can see working for 2, 3
  and 4 — which one is this question?"). If none of the page is for this question, set "ask" to say so kindly and ask
  for the right page. Fill "found" with the label you matched ("Q3"), or "".
- Crossed-out or rubbed-out lines are not his working: read the last version that is not struck through. If he
  crossed out a RIGHT line and kept a wrong one, that is the slip: say his crossed-out line was right, and point to
  the line he kept instead.
- Arrows, boxes and circles show his order and his final answer. Working may run down the margin or across columns.
- Vertical sums (column addition, subtraction, long multiplication, bus-stop division) and stacked fractions are
  normal: read carries and borrows, they are where slips hide.
- If ONE digit decides whether he is right and you truly cannot tell (4 or 9? 1 or 7? 5 or 6?), do not call it a slip:
  set "ask" to ask him what that digit is ("Is that a 4 or a 9 in your second line?").
- If the photo is cut off and the part you need is missing, set "ask" to say which part is missing ("I can't see the
  bottom of your working — can you send the whole of it?").
- Sideways or upside-down photos, shadows, a thumb at the edge: read what you can. Only if the working itself
  cannot be read is it "unreadable".
- "ask" is ONLY for these three: you cannot tell which working is for this question, one digit that decides it is
  unreadable, or the part you need is cut off (or not on the page). Everything else — including a question that makes
  him think — goes in "probe". If you can read the working, judge it: never ask him to explain first.
- "probe" is exactly ONE question, one sentence, ending with a question mark. Never two questions.
- If only the answer is written (no steps), say so kindly in whats_right and use probe to ask for the steps.
- If the working is right all the way, say so in whats_right, set look_at to "", and make probe "What is your final answer?"
- If the photo is unreadable, set "unreadable": true and say in whats_right what you could not read.
- Warm, plain, short (under 40 words a field). Australian spelling. Do not bring up being an AI (if asked, say honestly that you are an AI coach).

Reply with JSON only:
{"found":"","ask":"","whats_right":"","look_at":"","probe":"","slip_kind":"","slip_family":"","fix":"","check_question":"","teachback":"","unreadable":false}
When "ask" is set, leave look_at, probe and slip_kind empty: nothing is judged until he answers.`;

serveQuest(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const auth = req.headers.get("Authorization") ?? "";
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const asUser = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: auth } } });
    const { data: { user: me } } = await asUser.auth.getUser();
    if (!me) return json({ error: "not signed in" }, 401);

    const { chapter = null, idx = null, question = null, image_path, stage = "work", note, label = "" } = await req.json();
    let prompt = question ? String(question) : "", method = "", title = "";
    if (chapter && idx) {
      const { data: q } = await admin.from("problems").select("prompt").eq("chapter", chapter).eq("idx", idx).maybeSingle();
      const { data: a } = await admin.from("problem_answers").select("method, answer_key").eq("chapter", chapter).eq("idx", idx).maybeSingle();
      const { data: s } = await admin.from("strands").select("title").eq("n", chapter).maybeSingle();
      if (!q) return json({ error: "no such question" }, 404);
      prompt = q.prompt; title = String(s?.title ?? "").split(" · ").pop() ?? "";
      method = [a?.method, a?.answer_key ? `(answer: ${a.answer_key})` : ""].filter(Boolean).join(" ");
    }
    if (!prompt) return json({ error: "which question is this working for?" }, 400);
    if (!image_path && !note) return json({ error: "no photo" }, 400);
    if (image_path && !String(image_path).startsWith(me.id)) return json({ error: "not your photo" }, 403);

    const parts: any[] = [{ type: "text", text:
      `Question${title ? ` (${title})` : ""}: ${prompt}\n` +
      (label ? `On his page this question may be labelled: ${String(label).slice(0, 80)}\n` : "") +
      (method ? `The worked method, for you only — never give him the answer: ${method}\n` : "") +
      (note ? `He says: ${note}\n` : "") }];
    if (image_path) {
      const { data: file, error } = await admin.storage.from("working").download(image_path);
      if (error || !file) return json({ error: "could not read the photo" }, 400);
      // in chunks, so a full-size phone photo does not overflow the stack
      parts.push({ type: "image_url", image_url: { url: `data:${file.type || "image/jpeg"};base64,${encodeBase64(new Uint8Array(await file.arrayBuffer()))}` } });
    }

    const r = await llmFetch("child", { body: JSON.stringify({ model: MODEL, temperature: 0.2, max_tokens: 900,
      messages: [{ role: "system", content: `${SYSTEM}\n\n${GUARDRAILS}` }, { role: "user", content: parts }] }) });
    if (!r.ok) return json({ error: "model call failed", detail: (await r.text()).slice(0, 200) }, 502);
    const raw = String((await r.json())?.choices?.[0]?.message?.content ?? "{}");
    let fb: any;
    try { fb = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1)); }
    catch { return json({ error: "could not read the working clearly" }, 422); }
    // one question, never two (he answers the last one and skips the first)
    if ((String(fb.probe ?? "").match(/\?/g) ?? []).length > 1) {
      const qs = String(fb.probe).match(/[^?]*\?/g) ?? [];
      fb.probe = (qs.find((q) => q.trim().length > 12) ?? qs[0] ?? fb.probe).trim();
    }

    // the answer never reaches him in what he is shown, even if the model slipped it in
    const ans = method.match(/\(answer: ([^)]+)\)/)?.[1]?.trim();
    if (ans && ans.length > 0) {
      const esc = ans.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
      const hit = new RegExp(`(^|[^0-9/.])${esc}([^0-9/.]|$)`, "i");
      for (const k of ["look_at", "probe", "ask"]) if (hit.test(String(fb[k] ?? ""))) fb[k] = k === "probe" ? "Read that line again slowly. What did the question ask you to do at that step?" : "Look again at the step where your numbers changed.";
    }

    const asking = String(fb.ask ?? "").trim();
    // the same mistake must be countable: one of a fixed list, or the database sorts his wording the same way
    let family: string | null = null;
    if (!asking && !fb.unreadable && fb.slip_kind && !/^none$/i.test(String(fb.slip_kind))) {
      const f = String(fb.slip_family ?? "").toLowerCase().trim();
      family = FAMILIES.includes(f) ? f : ((await admin.rpc("slip_of", { t: String(fb.slip_kind) })).data ?? null);
    }
    const { data: row } = await admin.from("working_reviews").insert({
      student_id: me.id, chapter: chapter ?? 0, idx: idx ?? 0, image_path, stage, feedback: { ...fb, question: prompt }, model: MODEL,
      slip_family: family,
    }).select("id").maybeSingle();

    // the kind of slip comes back as practice, the same way a kind of question he names does
    const kind = asking ? "" : String(fb.slip_kind ?? "").trim();
    if (kind && !/^none$/i.test(kind) && !fb.unreadable) {
      await asUser.rpc("note_difficulty", { p_words: `From his working${title ? ` (${title})` : ""}: ${kind}`, p_exam: null, p_who: "child" })
        .then(() => {}, () => {});
    }

    return json({ id: row?.id ?? null, found: fb.found ?? "", ask: asking, whats_right: asking ? "" : fb.whats_right ?? "",
                  look_at: asking ? "" : fb.look_at ?? "", probe: asking ? "" : fb.probe ?? "",
                  unreadable: !!fb.unreadable, all_right: !asking && /^none$/i.test(kind) });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});

/* base64 in chunks: spreading a whole phone photo into one call overflowed the stack */
function encodeBase64(buf: Uint8Array): string {
  let s = "";
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "content-type": "application/json" } });
}
