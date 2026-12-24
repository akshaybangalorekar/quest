// read-scribble — he writes his answer (or a short message) with his finger on the scratch pad; this reads it.
//
// POST { path: "<uid>/scribble-....png", kind: "answer" | "chat" }
// → { text: "28", sure: true }      text is exactly what he wrote, never corrected or worked out
//
// His writing never goes to Gemini: llmFetch("child") keeps it with Sarvam, like his photos.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { llmFetch, serveQuest } from "./_shared/llm.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const MODEL = "glm5.3-flash";

// a DRAWING he makes to show he understands an idea (a bar model, a number line, a shape with its sides, a table):
// described faithfully, never judged or corrected — Ananya decides what it shows about his understanding (22 Dec)
const DRAW = `This is a diagram an 11-year-old drew with his finger on a tablet, to show his maths coach how he understands a
question (for example a bar model, a number line, a shape with labelled sides, a grid, a table, arrows, groups of dots).
Describe EXACTLY what is drawn, as a careful teacher would to someone who cannot see it: the shapes and how many, how
they are split or grouped, every number, letter, label and sign and where it is, arrows and what they point to, any
working written beside it. Wobbly finger lines are fine — read them sensibly. Never judge it, never correct it, never
work anything out, never add what is not there. If something cannot be read, say so. At most 120 words.
Reply with JSON only: {"text":"the description","sure":true}`;

// a PAGE of writing he did on paper for the written-expression practice (24 Dec): copied word for word, his spelling
// and punctuation exactly as written — the feedback on accuracy needs his real mistakes, never a tidied version
const PAGE = `This is a photo of a page an 11-year-old handwrote on paper: a story or a persuasive piece, practice for a
scholarship test's written-expression section. Copy it out EXACTLY as written, word for word, in order: keep his
spelling mistakes, his punctuation (or missing punctuation) and his capital letters. Paragraphs: a line that simply
reaches the edge of the page carries on in the same paragraph (join it with a space); start a new paragraph (a blank
line) only where he left a gap between lines or indented a new line. Never correct, improve, finish or summarise it, and never add a title he did not write. Crossed-out
words are left out. If a word cannot be read, write [?] in its place. If the photo holds no handwriting, text is "".
Reply with JSON only: {"text":"the whole piece","sure":true}`;

const READ = (kind: string) => kind === "page" ? PAGE : kind === "drawing" ? DRAW : `This is an 11-year-old's handwriting, written with a finger on a tablet: ${kind === "chat"
  ? "a short message to his maths coach (words, numbers and maths signs)."
  : "his answer to one maths question — usually a number, a fraction (3/4), a mixed number (1 1/2), a decimal, a negative, a time (3:45), a ratio (2:3), a letter (A–E) for a multiple-choice question, a short word, or a number with a unit (96 cm², 60 km/h)."}
Write down EXACTLY what he wrote — never correct it, never work anything out, never add anything. Finger writing is
wobbly: read it the way a teacher would. Use plain characters: digits, letters, + - × ÷ = / . : ( ) % ² ³ and spaces.
A fraction written one number over the other with a line between is "a/b". If a character could be two things (1 or 7,
4 or 9, 5 or S, 0 or 6, 2 or Z) and you cannot tell, set "sure": false. If nothing readable is written, text is "".
Reply with JSON only: {"text":"","sure":true}`;

serveQuest(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const auth = req.headers.get("Authorization") ?? "";
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const asUser = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: auth } } });
    const { data: { user: me } } = await asUser.auth.getUser();
    if (!me) return json({ error: "not signed in" }, 401);

    const { path = "", kind = "answer" } = await req.json();
    if (!String(path).startsWith(me.id)) return json({ error: "not your writing" }, 403);
    const { data: f, error } = await admin.storage.from("working").download(String(path));
    if (error || !f) return json({ error: "could not read it" }, 400);
    const url = `data:${f.type || "image/png"};base64,${b64(new Uint8Array(await f.arrayBuffer()))}`;

    let text = "", sure = false;
    for (let tries = 0; tries < 2 && !text; tries++) {
      const r = await llmFetch("child", { body: JSON.stringify({ model: MODEL, temperature: 0, max_tokens: kind === "page" ? 3000 : kind === "drawing" ? 600 : 300,
        messages: [{ role: "system", content: READ(String(kind)) },
                   { role: "user", content: [{ type: "text", text: kind === "drawing" ? "Describe what he drew." : kind === "page" ? "Copy out what he wrote, exactly." : "Read what he wrote." }, { type: "image_url", image_url: { url } }] }] }) });
      if (!r.ok) { if (tries) return json({ error: `could not read it (${r.status})` }, 502); continue; }
      const raw = String((await r.json())?.choices?.[0]?.message?.content ?? "");
      try {
        const j = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
        text = kind === "page"
          ? String(j.text ?? "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, 8000)
          : String(j.text ?? "").replace(/\s+/g, " ").trim().slice(0, kind === "drawing" ? 900 : kind === "chat" ? 400 : 60);
        sure = j.sure !== false;
      } catch (e) { console.error("read-scribble: reply not JSON, trying again:", e); }
    }
    // the writing itself is not kept: it was only needed to read it
    await admin.storage.from("working").remove([String(path)]).then(() => {}, () => {});
    return json({ text, sure: !!text && sure });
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
