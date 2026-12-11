// learn-exams — reads each exam's official pages and keeps exam_profiles true to them.
//
// POST { token }              weekly, from the database timer (drain token)
// POST { family? }            from the app, signed in as a parent ("Check the official sites now")
//
// Cost rule: a page that has not changed since last time costs nothing — no AI call. Only a changed page is read,
// with ONE AI call per exam, and a difference is kept only when the AI quotes the exact words from the page.
// Nothing is changed by itself: a difference waits for a parent to say "use it" or "keep ours".
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { llmFetch } from "./_shared/llm.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "content-type": "application/json" } });

const READ = `You compare what an exam provider's own web page says with what a family's study app believes about the
exam. You only report a DIFFERENCE that the page states plainly. Never guess, never use outside knowledge.

Fields you may report:
- "sections": the whole list of sections, each {"part","minutes","questions","answers","calculator","practised","from"}
  (keep "practised" and "bank" as they were; set "from":"official" for anything the page states; keep unknown numbers null)
- "paper": which paper or division (one short line)
- "style": how the questions and marking work (two or three sentences)
- "topics": list of topics, if the page lists them

For each difference give "quote": the exact words from the page (copied character for character, 5 to 30 words)
that prove it. No quote, no difference.

Reply with JSON only: {"changes":[{"field":"sections","value":[...],"quote":"...","why":"one short line"}]}
If the page agrees with the app, or says nothing about these things: {"changes":[]}`;

function pageText(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ").replace(/<(br|\/p|\/li|\/h\d|\/tr|\/div)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#8211;|&ndash;/g, "–")
    .replace(/&#8217;|&rsquo;/g, "’").replace(/&[a-z]+;|&#\d+;/gi, " ")
    .replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
}
const squash = (s: string) => s.toLowerCase().replace(/[’']/g, "'").replace(/[–—-]/g, "-").replace(/\s+/g, " ").trim();

async function sha(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function jsonOut(raw: string): any {
  const a = raw.indexOf("{"), b = raw.lastIndexOf("}");
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(raw.slice(a, b + 1)); } catch { return null; }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const body = await req.json().catch(() => ({}));

  const { data: tok } = await admin.from("app_config").select("value").eq("key", "drain_token").maybeSingle();
  let allowed = !!(body.token && tok?.value && body.token === tok.value);
  if (!allowed) {
    const asUser = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    const { data: isP } = await asUser.rpc("is_parent");
    allowed = isP === true;
  }
  if (!allowed) return json({ error: "only a parent can do this" }, 401);

  let q = admin.from("exam_profiles").select("*").order("family");
  if (body.family) q = q.eq("family", String(body.family));
  const { data: profiles, error } = await q;
  if (error) return json({ error: error.message }, 500);

  const report: any[] = [];
  for (const p of profiles ?? []) {
    const hashes: Record<string, string> = { ...(p.page_hashes ?? {}) };
    const changed: { url: string; text: string }[] = [];
    const unreachable: string[] = [];
    for (const src of (p.sources ?? []) as any[]) {
      if (!src?.official || !/^https:\/\//.test(String(src.url ?? ""))) continue;
      try {
        const r = await fetch(src.url, {
          headers: { "user-agent": "QuestStudy/1.0 (family study app; reads exam format pages weekly)" },
          signal: AbortSignal.timeout(15000),
        });
        if (!r.ok) { unreachable.push(`${src.url} (${r.status})`); continue; }
        if (!/html|text/i.test(r.headers.get("content-type") ?? "")) continue;   // PDFs etc. are not read here
        const text = pageText(await r.text()).slice(0, 40000);
        if (text.length < 200) { unreachable.push(`${src.url} (empty page)`); continue; }
        const h = await sha(text);
        if (hashes[src.url] !== h) changed.push({ url: src.url, text });
        hashes[src.url] = h;
      } catch (e) {
        unreachable.push(`${src.url} (${String((e as Error)?.message ?? e).slice(0, 60)})`);
      }
    }

    const firstLook = !p.checked_at;   // the first read only records the pages; the seed facts came from them
    let note = unreachable.length ? `could not open ${unreachable.join(", ")}` : "";
    let kept: any[] = [];

    if (changed.length && !firstLook) {
      const current = { paper: p.paper, sections: p.sections, style: p.style, topics: p.topics };
      const pages = changed.map((c) => `PAGE ${c.url}\n${c.text.slice(0, 9000)}`).join("\n\n").slice(0, 18000);
      try {
        const r = await llmFetch("text", { body: JSON.stringify({
          temperature: 0, max_tokens: 1800,
          messages: [
            { role: "system", content: READ },
            { role: "user", content: `EXAM: ${p.name} — ${p.provider ?? ""}, ${p.paper ?? ""}\n\nWHAT THE APP BELIEVES:\n${JSON.stringify(current)}\n\n${pages}` },
          ],
        }) }, "learn-exams:read");
        if (r.ok) {
          const b = await r.json();
          const out = jsonOut(String(b?.choices?.[0]?.message?.content ?? ""));
          const all = squash(changed.map((c) => c.text).join("\n"));
          // the guard: a difference is kept only if its quote really is on the page
          kept = ((out?.changes ?? []) as any[]).filter((c) =>
            ["sections", "paper", "style", "topics"].includes(String(c?.field)) &&
            String(c?.quote ?? "").trim().length >= 12 && all.includes(squash(String(c.quote))))
            .map((c) => ({ ...c, url: changed.find((x) => squash(x.text).includes(squash(String(c.quote))))?.url ?? changed[0].url }));
          note = [note, kept.length ? `${kept.length} change${kept.length === 1 ? "" : "s"} found on the site — waiting for you`
                                    : "the page changed, but not the exam format"].filter(Boolean).join(" · ");
        } else {
          note = [note, "the page changed but could not be read just now — it will be tried next week"].filter(Boolean).join(" · ");
          for (const c of changed) delete hashes[c.url];   // try again next time
        }
      } catch (e) {
        note = [note, `reading failed: ${String((e as Error)?.message ?? e).slice(0, 80)}`].filter(Boolean).join(" · ");
        for (const c of changed) delete hashes[c.url];
      }
    } else if (!note) {
      note = firstLook ? "official pages recorded" : "no change on the official site";
    }

    const patch: any = { page_hashes: hashes, checked_at: new Date().toISOString(), last_note: note };
    if (kept.length) { patch.pending = { changes: kept, found_at: new Date().toISOString() }; patch.pending_at = patch.pending.found_at; }
    await admin.from("exam_profiles").update(patch).eq("family", p.family);
    report.push({ family: p.family, pages_changed: changed.length, changes: kept.length, note });
  }
  return json({ ok: true, report });
});
