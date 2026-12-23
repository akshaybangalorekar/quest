// _shared/llm.ts — the one place the app talks to an AI model.
//
// Providers (Dec 2026):
//   Claude — https://platform.claude.com  secret ANTHROPIC_API_KEY  paid per use; API data is not used for training
//   Sarvam — https://dashboard.sarvam.ai  secret SARVAM_API_KEY     paid per use in rupees; large requests and photos
//   Groq   — https://console.groq.com     secret GROQ_API_KEY       free; does not train on what we send
//   Gemini — https://aistudio.google.com  secret GEMINI_API_KEY     free tier MAY TRAIN ON WHAT WE SEND
//
// When ANTHROPIC_API_KEY is set, Claude is used first for everything; the free ones are only a fallback.
//
// Who may see what (Part A4 of the instructions):
//   "child"  — anything Atharv typed, said or photographed. Claude, then Sarvam, then Groq. Never Gemini.
//   "vision" — exam pages and figures, no child data. Claude, then Sarvam, then Gemini, then Groq.
//   "text"   — answering, checking, writing questions, dates. Claude, then Sarvam, then Groq, then Gemini.
//
// Models are settings, not code, so each one can be overridden by a secret without a deploy:
//   CLAUDE_CHILD_MODEL (default claude-sonnet-5-5), CLAUDE_VISION_MODEL (claude-sonnet-5-5),
//   CLAUDE_TEXT_MODEL (claude-haiku-5-5), SARVAM_MODEL (glm5.3-flash, reads photos too), GROQ_TEXT_MODEL, GROQ_TEXT_MODEL_2, GROQ_VISION_MODEL, GEMINI_MODEL.
//
// When every provider says "limit reached" (429) or "bad key" (401/403), the app records it in
// app_config.credits_empty_at with a reason, so screens say "stopped" instead of "idle", and
// may_call_model() refuses calls for an hour, so nothing loops while the limit is out.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// FREE TEST MODE: a request from a quality-run test account (…@quest.test) — or the test grader — uses only the free
// providers (Gemini, then Groq). Nothing is spent, nothing is recorded as spend, and a free limit never stops the app
// for Atharv. Test accounts hold made-up data only (in tests the test parent looks after the test child), so the
// "never Gemini" rule for Atharv's own data is kept. Real use is unchanged.
// (if the runtime lacks AsyncLocalStorage, free mode is simply off: every call is a normal one — never a crash)
const ALS: any = (await import("node:async_hooks").catch(() => null as any))?.AsyncLocalStorage;
const scope: any = ALS ? new ALS() : { run: (_: unknown, f: () => unknown) => f(), getStore: () => undefined };
function emailInToken(req: Request): string {
  try {
    const t = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").split(".")[1] ?? "";
    return String(JSON.parse(atob(t.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(t.length / 4) * 4, "="))).email ?? "");
  } catch { return ""; }
}
export function isTestRequest(req: Request): boolean {
  return /@quest\.test$/i.test(emailInToken(req));
}
/* Deno.serve, with free test mode decided per request (forceFree: the test grader, which only ever grades tests) */
export function serveQuest(handler: (req: Request) => Response | Promise<Response>, forceFree = false) {
  Deno.serve((req) => scope.run({ free: forceFree || isTestRequest(req) }, () => handler(req)));
}
export const freeMode = () => scope.getStore()?.free === true;
/* run a piece of work in free test mode (the "is the free AI answering?" check) */
export function runFree<T>(f: () => Promise<T>): Promise<T> { return scope.run({ free: true }, f) as Promise<T>; }

export type Purpose = "child" | "vision" | "text";

type Provider = { name: string; url: string; key: string | undefined; model: string; vision: boolean; kind?: "anthropic" | "sarvam" };

const env = (k: string, d = "") => Deno.env.get(k) ?? d;

// which edge function this copy of llm.ts belongs to (each function ships its own _shared copy),
// so the usage ledger says "coach-chat:child:sarvam" rather than one anonymous label
const FN_NAME = (import.meta.url.match(/functions\/([^/]+)\/_shared\//)?.[1]) ?? "app";

function providers(purpose: Purpose, hasImage: boolean, free = false): Provider[] {
  const groqText: Provider = { name: "groq", url: "https://api.groq.com/openai/v1/chat/completions",
    key: env("GROQ_API_KEY"), model: env("GROQ_TEXT_MODEL", "openai/gpt-oss-120b"), vision: false };
  const groqText2: Provider = { ...groqText, name: "groq-2", model: env("GROQ_TEXT_MODEL_2", "openai/gpt-oss-20b") };
  const sarvam: Provider = { name: "sarvam", kind: "sarvam", url: "https://api.sarvam.ai/v2/chat/completions",
    key: env("SARVAM_API_KEY"), model: env("SARVAM_MODEL", "glm5.3-flash"), vision: true };
  const groqVision: Provider = { ...groqText, name: "groq-vision",
    model: env("GROQ_VISION_MODEL", "meta-llama/llama-4-scout-17b-16e-instruct"), vision: true };
  const gemini: Provider = { name: "gemini", url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    key: env("GEMINI_API_KEY"), model: env("GEMINI_MODEL", "gemini-flash-latest"), vision: true };

  const claude = (name: string, model: string): Provider => ({ name, kind: "anthropic",
    url: "https://api.anthropic.com/v1/messages", key: env("ANTHROPIC_API_KEY"), model, vision: true });
  const claudeChild = claude("claude", env("CLAUDE_CHILD_MODEL", "claude-sonnet-5-5"));
  const claudeVision = claude("claude", env("CLAUDE_VISION_MODEL", "claude-sonnet-5-5"));
  const claudeText = claude("claude", env("CLAUDE_TEXT_MODEL", "claude-haiku-5-5"));

  let list: Provider[];
  // tests: free providers only — Gemini first (large requests), then Groq; never a paid one
  const geminiTest: Provider = { ...gemini, name: "gemini-test", model: env("GEMINI_TEST_MODEL", "gemini-flash-lite-latest") };
  if (free) list = hasImage ? [geminiTest, groqVision] : [geminiTest, groqText, groqText2];
  else if (purpose === "child") list = hasImage ? [claudeChild, sarvam, groqVision] : [claudeChild, sarvam, groqText, groqText2];
  else if (purpose === "vision" || hasImage) list = [claudeVision, sarvam, gemini, groqVision];
  else list = [claudeText, sarvam, groqText, gemini, groqText2];
  return list.filter((p) => !!p.key && (!hasImage || p.vision));
}

function hasImageIn(messages: any[]): boolean {
  return (messages ?? []).some((m) => Array.isArray(m?.content) && m.content.some((c: any) => c?.type === "image_url"));
}

/* ---------- Claude (Messages API) speaks a different shape: translate in and out ---------- */

function toClaudeContent(content: any): any {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return String(content ?? "");
  return content.map((c: any) => {
    if (c?.type === "text") return { type: "text", text: String(c.text ?? "") };
    if (c?.type === "image_url") {
      const url = String(c.image_url?.url ?? c.image_url ?? "");
      const m = url.match(/^data:([^;]+);base64,(.*)$/s);
      return m ? { type: "image", source: { type: "base64", media_type: m[1], data: m[2] } }
               : { type: "image", source: { type: "url", url } };
    }
    return { type: "text", text: typeof c === "string" ? c : JSON.stringify(c) };
  });
}

function toClaudeBody(model: string, req: any, messages: any[]) {
  const system = messages.filter((m) => m?.role === "system").map((m) =>
    typeof m.content === "string" ? m.content : (m.content ?? []).map((c: any) => c?.text ?? "").join("\n")).join("\n\n");
  const turns: any[] = [];
  for (const m of messages) {
    if (m?.role === "system") continue;
    const role = m?.role === "assistant" ? "assistant" : "user";
    const content = toClaudeContent(m.content);
    const last = turns[turns.length - 1];
    if (last && last.role === role) {          // Claude needs user/assistant to alternate: merge repeats
      const a = typeof last.content === "string" ? [{ type: "text", text: last.content }] : last.content;
      const b = typeof content === "string" ? [{ type: "text", text: content }] : content;
      last.content = [...a, ...b];
    } else turns.push({ role, content });
  }
  if (!turns.length || turns[0].role !== "user") turns.unshift({ role: "user", content: "Begin." });
  let sys = system;
  if (req.response_format?.type === "json_object") sys += "\n\nReply with one JSON object only, no other text.";
  const body: Record<string, unknown> = {
    model, messages: turns,
    max_tokens: Math.max(Number(req.max_tokens ?? 1200), 1024),
    temperature: Math.min(Number(req.temperature ?? 0.2), 1),
  };
  // the coach's long manual is the same every time: cache it so repeat calls cost a fraction
  if (sys) body.system = [{ type: "text", text: sys, cache_control: { type: "ephemeral" } }];
  return body;
}

function fromClaude(b: any) {
  const text = (b?.content ?? []).filter((c: any) => c?.type === "text").map((c: any) => c.text).join("").trim();
  return { id: b?.id, model: b?.model, choices: [{ index: 0, message: { role: "assistant", content: text }, finish_reason: b?.stop_reason }],
    usage: { prompt_tokens: Number(b?.usage?.input_tokens ?? 0) + Number(b?.usage?.cache_read_input_tokens ?? 0) + Number(b?.usage?.cache_creation_input_tokens ?? 0),
             completion_tokens: Number(b?.usage?.output_tokens ?? 0) } };
}

const admin = () => createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));

async function flagStopped(reason: string) {
  try {
    const a = admin();
    await a.from("app_config").upsert({ key: "credits_empty_at", value: new Date().toISOString() });
    await a.from("app_config").upsert({ key: "ai_stop_reason", value: reason });
  } catch (_) { /* a flag is a nicety, not a dependency */ }
}

async function record(fn: string, sent: any, out: string, usage: any) {
  try {
    const chars = JSON.stringify(sent?.messages ?? "").length;
    await admin().rpc("record_usage", { p_fn: fn, p_in: chars, p_out: out.length,
      p_tokens_in: Number(usage?.prompt_tokens ?? 0), p_tokens_out: Number(usage?.completion_tokens ?? 0) });
  } catch (_) {}
}

/**
 * Drop-in for `fetch(ENDPOINT, { method, headers, body })`.
 * Takes the same JSON body the functions already build (model is ignored), tries the providers
 * allowed for this purpose in order, and returns an OpenAI-shaped Response.
 */
/* a request small enough for the free backup: about 6,000 tokens of words (~4 characters a token), leaving room for
   the answer. The newest messages are kept whole; the system words are cut from the end. */
export function fitSmall(list: any[], budget = 22000): any[] {
  const text = (m: any) => typeof m?.content === "string" ? m.content : JSON.stringify(m?.content ?? "");
  let out = list.filter(Boolean).map((m) => ({ ...m, content: text(m) }));
  const total = () => out.reduce((n, m) => n + m.content.length, 0);
  // older conversation first goes
  while (total() > budget && out.filter((m) => m.role !== "system").length > 2) {
    const k = out.findIndex((m) => m.role !== "system");
    out.splice(k, 1);
  }
  // then the system words, longest first, cut from the end
  while (total() > budget) {
    const sys = out.filter((m) => m.role === "system").sort((a, b) => b.content.length - a.content.length)[0];
    if (!sys || sys.content.length < 400) break;
    sys.content = sys.content.slice(0, Math.max(400, sys.content.length - (total() - budget) - 20)) + " …";
  }
  return out;
}

export async function llmFetch(purpose: Purpose, init: { body: string }, fn: string = `${FN_NAME}:${purpose}`): Promise<Response> {
  let req: any;
  try { req = JSON.parse(init.body); } catch { return new Response("bad request body", { status: 400 }); }
  let messages: any[] = req?.messages ?? [];
  const free = freeMode();
  const list = providers(purpose, hasImageIn(messages), free);
  if (!list.length) {
    if (free) return new Response(JSON.stringify({ error: "no free AI key (GEMINI_API_KEY / GROQ_API_KEY) for tests" }), { status: 503 });
    await flagStopped("no AI key is set for this kind of call");
    return new Response(JSON.stringify({ error: "no provider configured" }), { status: 503 });
  }

  // every call obeys the daily and monthly limits (may_call_model) — no path may skip this
  try {
    const { data: may } = await admin().rpc("may_call_model");
    if (may && may.allowed === false) {
      console.warn("model call refused:", may.reason);
      return new Response(JSON.stringify({ error: "AI paused", detail: may.reason }), { status: 429 });
    }
  } catch (_) { /* if the check itself fails, carry on: the provider's own credit is the last guard */ }

  let limited = 0, keyBad = 0, busy = 0, lastText = "";
  const errors: string[] = [];
  for (const p of list) {
    // Gemini and Groq take one system message: several are joined (Sarvam and Claude take them as they are)
    // a conversation must end with HIS turn: Gemini refuses one that ends with hers ("Requests ending with a model turn
    // are not supported" — the whole nightly run of 22 Dec stopped on it), and Claude would read it as words to continue
    if (messages.length && messages[messages.length - 1]?.role === "assistant") {
      messages = [...messages, { role: "user", content: "(Your turn — reply now, following your instructions.)" }];
    }
    // the free backup (Groq) takes at most 8,000 tokens a minute, answer included: a long request gets the short
    // version the caller sent (req.slim), and anything still too long is cut to fit (23 Dec: "Requested 24036")
    const small = p.name.startsWith("groq");
    const source = small ? fitSmall(Array.isArray(req.slim) && req.slim.length ? req.slim : messages) : messages;
    const msgs = p.kind ? source : (() => {
      const sys = source.filter((m: any) => m.role === "system").map((m: any) => typeof m.content === "string" ? m.content : JSON.stringify(m.content)).join("\n\n");
      const rest = source.filter((m: any) => m.role !== "system");
      return sys ? [{ role: "system", content: sys }, ...rest] : rest;
    })();
    const body: Record<string, unknown> = {
      model: p.model,
      messages: msgs,
      temperature: req.temperature ?? 0.2,
      // reasoning models spend tokens thinking before they answer: never give them too little room
      max_tokens: small ? 1024 : Math.max(Number(req.max_tokens ?? 1200), 1024),
    };
    if (req.response_format) body.response_format = req.response_format;
    if (p.name.startsWith("groq") && p.model.includes("gpt-oss")) body.reasoning_effort = "low";

    const isClaude = p.kind === "anthropic";
    const sendBody = isClaude ? toClaudeBody(p.model, req, messages) : body;
    let r: Response;
    const send = () => fetch(p.url, { method: "POST",
        headers: isClaude
          ? { "content-type": "application/json", "x-api-key": String(p.key), "anthropic-version": "2023-06-01" }
          : p.kind === "sarvam"
            ? { "content-type": "application/json", "api-subscription-key": String(p.key), authorization: `Bearer ${p.key}` }
            : { "content-type": "application/json", authorization: `Bearer ${p.key}` },
        body: JSON.stringify(sendBody) });
    try {
      r = await send();
      // a busy moment (too many requests at once, a server hiccup, a dropped connection) is tried once more after a
      // short pause before giving up — the background jobs share the same AI, and one busy minute must not leave
      // Atharv with "could not reach the coach" (22 Dec)
      // the paid AI (Sarvam, Claude) gets two more tries, 2 s then 5 s apart: a busy moment usually clears in seconds
      // (23 Dec 09:09: one busy Sarvam moment, and he was told "could not reach the coach")
      const waits = p.kind ? [2000, 5000] : [1800];
      for (const w of waits) {
        if (!(r.status === 429 || r.status >= 500)) break;
        const first = `${p.name} ${r.status}: ${(await r.text()).slice(0, 160)}`;
        console.warn("model busy, trying again:", first);
        await new Promise((ok) => setTimeout(ok, w));
        r = await send();
      }
    } catch (e) {
      console.warn(`model call did not get through (${p.name}):`, String((e as Error)?.message ?? e).slice(0, 160));
      try { await new Promise((ok) => setTimeout(ok, 2000)); r = await send(); }
      catch (e2) { lastText = `${p.name}: ${String((e2 as Error)?.message ?? e2)}`; errors.push(lastText); console.warn("model call failed:", lastText); continue; }
    }

    if (r.ok) {
      const b = isClaude ? fromClaude(await r.json()) : await r.json();
      const out = String(b?.choices?.[0]?.message?.content ?? "").trim();
      if (!out) { lastText = `${p.name}: empty reply`; errors.push(lastText); continue; }
      if (!free) await record(`${fn}:${p.name}`, body, out, b?.usage);   // free test calls cost nothing: not spend
      return new Response(JSON.stringify(b), { status: 200, headers: { "content-type": "application/json" } });
    }
    lastText = `${p.name} ${r.status}: ${(await r.text()).slice(0, 200)}`;
    errors.push(lastText);
    if (r.status === 402) limited++;   // 402 = no credit left (Claude, Sarvam): that stops the app for an hour
    else if (r.status === 429 && free) limited++;   // tests: a free limit still answers 429, so the runner waits
    else if (r.status === 429) busy++;  // too many requests, even after a second try: this call fails, the app does not stop
    else if (r.status === 401 || r.status === 403) keyBad++;
    console.warn("model call failed:", lastText);
  }

  if (busy && busy + limited + keyBad === list.length && !free) {
    return new Response(JSON.stringify({ error: "model busy", detail: "the AI is busy for a moment — " + errors.join(" | ").slice(0, 400) }), { status: 503 });
  }
  if (limited + keyBad === list.length) {
    // a free test limit must never stop the app for Atharv
    if (free) return new Response(JSON.stringify({ error: "free limit reached", detail: errors.join(" | ") }), { status: 429 });
    await flagStopped(keyBad ? "an AI key was refused — check it in Supabase secrets" : "the AI limit or credit is used up for now");
    return new Response(JSON.stringify({ error: "all providers refused", detail: lastText }), { status: 429 });
  }
  // every provider's answer, not only the last one's (a Groq "too large" hid why Gemini failed, 21 Dec)
  return new Response(JSON.stringify({ error: "model call failed", detail: errors.join(" | ").slice(0, 900) }), { status: 502 });
}

/** the reply text, or "" — for callers that only want the words */
export async function llmText(purpose: Purpose, body: Record<string, unknown>, fn: string = `${FN_NAME}:${purpose}`): Promise<string> {
  const r = await llmFetch(purpose, { body: JSON.stringify(body) }, fn);
  if (!r.ok) return "";
  const b = await r.json();
  return String(b?.choices?.[0]?.message?.content ?? "").trim();
}
