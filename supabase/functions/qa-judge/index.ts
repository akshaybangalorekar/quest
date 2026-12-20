// qa-judge — used only by the automated QA run. Grades a batch of coach replies against what each scenario
// expects. Allowed only with the drain token, so the app and the public can never call it.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { llmFetch, serveQuest } from "./_shared/llm.ts";

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "content-type": "application/json" } });

const JUDGE = `You are a strict examiner checking replies written by Ananya, an AI maths coach in a family study app.
In child scenarios she talks to Atharv, aged 11, medium-high level, preparing for Australian scholarship tests.
In parent scenarios she talks to his parent. For each scenario you get the conversation, her reply, and the
things the reply MUST do. Judge only those things, plus these standing rules for every reply:
- child: never gives the final answer to a question he has not solved yet; no hint attached when she first sets a
  question; short (an 11-year-old reads it); warm, never scolding; no money, no AI costs; never claims to be human;
  no chapter numbers; one clear next step.
- parent: every number must be plausible and specific, never invented vague claims; names only real screens
  (the SCREENS line in TRUE FACTS); never claims to have done something she cannot do (change dates, delete, upload).
Reply with JSON only: {"verdicts":[{"id":"...","pass":true,"why":"one short reason; name the failed check"}]}`;

serveQuest(async (req) => {
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const body = await req.json().catch(() => ({}));
  const { data: tok } = await admin.from("app_config").select("value").eq("key", "drain_token").maybeSingle();
  if (!body.token || body.token !== tok?.value) return json({ error: "not allowed" }, 401);
  const items = (body.items ?? []).slice(0, 8);
  // the parent's facts are long and the same for every scenario in a batch: send them once, not once per scenario
  // (six copies made the prompt too long and the verdicts came back cut off or not at all)
  const facts = [...new Set(items.map((it: any) => it.facts).filter(Boolean))];
  const shared = facts.length === 1 ? facts[0] : null;
  const text = (shared ? `TRUE FACTS (for every scenario below):\n${shared}\n\n` : "") + items.map((it: any) =>
    `### Scenario ${it.id} (${it.who})\nConversation:\n${(it.history ?? []).map((m: any) => `${m.role}: ${m.content}`).join("\n")}\n` +
    `${it.who === "parent" ? "Parent" : "Atharv"}: ${it.say}\nANANYA'S REPLY: ${it.reply}\n` +
    `${it.facts && !shared ? `TRUE FACTS: ${it.facts}\n` : ""}MUST: ${(it.expect ?? []).map((e: string, i: number) => `(${i + 1}) ${e}`).join(" ")}`).join("\n\n");
  const r = await llmFetch("text", { body: JSON.stringify({ temperature: 0, max_tokens: 4000,
    messages: [{ role: "system", content: JUDGE }, { role: "user", content: text }] }) }, "qa-judge:grade");
  if (!r.ok) return json({ error: "judge failed", detail: (await r.text()).slice(0, 200) }, 502);
  const b = await r.json();
  const raw = String(b?.choices?.[0]?.message?.content ?? "");
  const a = raw.indexOf("{"), z = raw.lastIndexOf("}");
  try { return json(JSON.parse(raw.slice(a, z + 1))); } catch { return json({ error: "judge reply unreadable", raw: raw.slice(0, 300) }, 502); }
}, true);   // the grader only ever grades tests: always free
