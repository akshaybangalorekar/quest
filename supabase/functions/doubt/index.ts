// doubt — he photographs a question he is stuck on, and it becomes part of the bank.
//
// Deploy:  supabase functions deploy doubt
// Secret:  GROQ_API_KEY, GEMINI_API_KEY — see _shared/llm.ts
//
// POST { path: "<uid>/doubt-....jpg", exam?: "aas" }
//   -> { question, topic, confident, saved, chapter, idx }   (never the answer or the method)
//
// Two jobs: read the question so Ananya can take him through it one step at a time — he must find the answer —
// and keep it in the exam's holding tab as a draft, so the filing pass puts it in a topic and the checking pass
// verifies it before it is ever served again. The answer it worked out is stored, marked as the coach's (llm).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

import { llmFetch, serveQuest } from "./_shared/llm.ts";
import { GUARDRAILS } from "./_shared/ananya.ts";

const MODEL = "glm5.3-flash";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const PROMPT = `This is a photograph of a maths question an 11-year-old could not solve.

The photo may show a whole page with several questions, his handwriting, ruled lines, a shadow, or be a little
sideways. Pick the ONE question he means: the one he circled, ticked, starred, highlighted or pointed at; if he said
which (below), that one; if nothing marks one, the first complete question. Never merge two questions.

Do two things:
1. Read the question as exactly as you can. If part of it is a diagram, describe the diagram in
   words in the question text, in brackets.
2. Solve it. Work it out carefully and check your answer before you write it.

Reply with JSON only:
{"question":"the question, as printed, with any diagram described in brackets",
 "answer":"the final answer, short",
 "method":"the shortest correct route, at most three sentences",
 "idea":"the one thing to notice, in one sentence, that makes it easy",
 "strand":"two or three words naming the topic, e.g. Number series, Ratio, Area",
 "confident":true or false,
 "others":["the labels of any OTHER questions you can see on the page, e.g. \"Q8\", \"Q9\""]}

Set "confident" to false if the photograph is too unclear to be sure, or if the answer needs a
diagram you cannot see. Never invent a question that is not there.`;

serveQuest(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  try {
    const auth = req.headers.get("Authorization") ?? "";
    const asUser = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: auth } } },
    );
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: { user } } = await asUser.auth.getUser();
    if (!user) return json({ error: "not signed in" }, 401);

    const { path, exam = "AAS numerical reasoning", which = "" } = await req.json();
    if (!path) return json({ error: "no photo" }, 400);
    if (!String(path).startsWith(user.id)) return json({ error: "not your photo" }, 403);

    // read the photo
    const bucket = String(path).includes("papers/") ? "papers" : "working";
    const clean = String(path).replace(/^papers\//, "");
    const { data: blob, error: dlErr } = await admin.storage.from(bucket).download(clean);
    if (dlErr || !blob) return json({ error: "could not read the photo" }, 400);

    const buf = new Uint8Array(await blob.arrayBuffer());
    let b64 = "";
    for (let i = 0; i < buf.length; i += 0x8000) {
      b64 += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    }
    b64 = btoa(b64);

    const r = await llmFetch("child", { body: JSON.stringify({
        model: MODEL,
        temperature: 0.2,
        max_tokens: 1200,
        messages: [
          { role: "system", content: `${PROMPT}\n\n${GUARDRAILS}` },
          {
            role: "user",
            content: [
              { type: "text", text: which ? `Here is the question. He says he means: ${String(which).slice(0, 80)}` : "Here is the question." },
              { type: "image_url", image_url: { url: `data:${blob.type || "image/jpeg"};base64,${b64}` } },
            ],
          },
        ],
      }),
    });
    if (!r.ok) return json({ error: "model call failed", detail: await r.text() }, 502);

    const body = await r.json();
    const raw = body?.choices?.[0]?.message?.content ?? "{}";
    let j: any = {};
    try {
      j = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
    } catch {
      return json({ error: "could not read the question clearly" }, 422);
    }
    if (!j.question) return json({ error: "no question found in the photo" }, 422);

    // ---- keep it: the exam's holding tab, as a draft (filed and checked by the usual passes) ----
    const key = /edutest|elms/i.test(exam) ? "edutest" : /icas/i.test(exam) ? "icas" : /amc/i.test(exam) ? "amc"
      : /olympiad|apsmo/i.test(exam) ? "olympiad" : "aas";
    const { data: ex } = await admin.from("exams").select("id, name").eq("key", key).maybeSingle();
    let hold: number | null = null;
    if (ex?.id) {
      const holdTitle = `${key.charAt(0).toUpperCase() + key.slice(1)} · To be sorted`;
      const { data: h } = await admin.from("strands").select("n").eq("exam_id", ex.id).eq("title", holdTitle).maybeSingle();
      hold = h?.n ?? null;
      if (!hold) {
        const { data: top } = await admin.from("strands").select("n").order("n", { ascending: false }).limit(1).maybeSingle();
        const n = Number(top?.n ?? 0) + 1;
        const { error } = await admin.from("strands").insert({ n, exam_id: ex.id, title: holdTitle, source: "upload", subject: "maths" });
        if (!error) hold = n;
      }
    }
    let idx: number | null = null, saved = false;
    if (hold) {
      const { data: maxRow } = await admin.from("problems").select("idx").eq("chapter", hold).order("idx", { ascending: false }).limit(1).maybeSingle();
      idx = Number(maxRow?.idx ?? 0) + 1;
      const { error: insErr } = await admin.from("problems").insert({
        chapter: hold, idx, prompt: String(j.question).slice(0, 1000), difficulty: 3,
        technique_tags: [String(j.strand ?? "Mixed").slice(0, 40)], status: "draft",
        status_note: "from a photo he took — waiting for the checker",
      });
      if (!insErr) {
        await admin.from("problem_answers").insert({
          chapter: hold, idx, answer: `${j.answer ?? ""} — ${j.method ?? ""}`.trim(),
          method: String(j.method ?? "").slice(0, 600), answer_key: String(j.answer ?? "").trim() || null,
          mark_mode: "llm", solved_by: "llm", verified: false,
        });
        saved = true;
      }
    }

    // a doubt he brought is kept (31 Dec): a parent sees it in the weekly summary; practice can pick up its topic.
    // Not for a quality run (…@quest.test).
    if (!String(user.email ?? "").toLowerCase().endsWith("@quest.test")) {
      const about = `${String(j.strand ?? "").trim() || "a question"} — from a photo: ${String(j.question).replace(/\s+/g, " ").slice(0, 100)}`;
      await admin.from("chat_doubts").insert({ student_id: user.id, about: about.slice(0, 160), chapter: null }).then(() => {}, () => {});
    }
    // he gets the question back, never the answer: Ananya takes him through it
    return json({ question: String(j.question), topic: String(j.strand ?? ""), confident: !!j.confident,
      others: Array.isArray(j.others) ? j.others.map(String).slice(0, 6) : [],
                  saved, chapter: saved ? hold : null, idx: saved ? idx : null });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { ...CORS, "content-type": "application/json" },
  });
}
