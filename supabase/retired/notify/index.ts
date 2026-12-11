// notify — the app's two emails to the parents. No AI is used here, so it costs nothing to run.
//   mode "weekly": Sunday evening — questions waiting for review (sent only when some are), plus the week in a line
//   mode "budget": every evening — warns once a month at 80% of the AI budget, and again when it is used up
// Called by pg_cron with the app's drain token; never by the browser.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const APP = "https://akshaybangalorekar.github.io/quest/";
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "content-type": "application/json" } });

async function sendOne(to: string, from: string, subject: string, html: string) {
  const brevo = Deno.env.get("BREVO_API_KEY");
  const resend = Deno.env.get("RESEND_API_KEY");
  if (brevo) {
    const senderEmail = (from.match(/<([^>]+)>/)?.[1] ?? from).trim();
    const senderName = (from.match(/^([^<]+)</)?.[1] ?? "Quest Coach").trim();
    const r = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST", headers: { "content-type": "application/json", "api-key": brevo },
      body: JSON.stringify({ sender: { email: senderEmail, name: senderName }, to: [{ email: to }], subject, htmlContent: html }),
    });
    return { ok: r.ok, detail: r.ok ? null : (await r.text()).slice(0, 200) };
  }
  if (resend) {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${resend}` },
      body: JSON.stringify({ from, to: [to], subject, html }),
    });
    return { ok: r.ok, detail: r.ok ? null : (await r.text()).slice(0, 200) };
  }
  return { ok: false, detail: "no mail key set (BREVO_API_KEY or RESEND_API_KEY)" };
}

const page = (title: string, lines: string[]) => `
<div style="font-family:-apple-system,Segoe UI,Arial,sans-serif;max-width:520px;color:#1F1E1D;line-height:1.55">
  <h2 style="font-weight:600;margin:0 0 12px">${title}</h2>
  ${lines.map((l) => `<p style="margin:0 0 10px">${l}</p>`).join("")}
  <p style="margin:18px 0 0"><a href="${APP}" style="background:#C96442;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">Open Quest</a></p>
  <p style="color:#6B6A63;font-size:13px;margin-top:18px">From Ananya, Atharv's maths coach.</p>
</div>`;

Deno.serve(async (req) => {
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { mode, token } = await req.json().catch(() => ({}));
  const { data: tok } = await admin.from("app_config").select("value").eq("key", "drain_token").maybeSingle();
  if (!token || !tok?.value || token !== tok.value) return json({ error: "not allowed" }, 401);

  const { data: rec } = await admin.from("alert_recipients").select("email");
  const to = (rec ?? []).map((r: any) => String(r.email)).filter(Boolean);
  if (!to.length) return json({ sent: 0, reason: "no addresses in alert_recipients" });
  const from = Deno.env.get("ALERT_FROM") ?? "Quest Coach <quest@example.com>";

  let subject = "", html = "";

  if (mode === "weekly") {
    const { count: waiting } = await admin.from("problems").select("chapter", { count: "exact", head: true })
      .not("status", "in", "(cleared,provisional)");
    if (!waiting) return json({ sent: 0, reason: "nothing waiting for review" });
    const since = new Date(Date.now() - 7 * 864e5).toISOString();
    const { data: att } = await admin.from("attempts").select("ok").gte("created_at", since);
    const n = att?.length ?? 0, right = (att ?? []).filter((a: any) => a.ok).length;
    subject = `Quest: ${waiting} question${waiting === 1 ? "" : "s"} waiting for your review`;
    html = page(subject, [
      `${waiting} question${waiting === 1 ? " is" : "s are"} held back until you look at ${waiting === 1 ? "it" : "them"}. Each one says why — fix it, keep it, or drop it.`,
      n ? `This week Atharv answered ${n} question${n === 1 ? "" : "s"}, ${right} right.` : `Atharv has not answered any questions this week.`,
    ]);
  } else if (mode === "budget") {
    const { data: bal } = await admin.rpc("model_balance");
    const spent = Number(bal?.month?.inr ?? 0) * 1.18, cap = Number(bal?.month_cap_inr ?? 1000);
    const pct = cap > 0 ? spent / cap : 0;
    const level = pct >= 1 ? "100" : pct >= 0.8 ? "80" : "";
    if (!level) return json({ sent: 0, reason: `month at ${Math.round(pct * 100)}%` });
    const key = `budget_mail_${new Date().toISOString().slice(0, 7)}`;
    const { data: prev } = await admin.from("app_config").select("value").eq("key", key).maybeSingle();
    if (prev?.value === level || prev?.value === "100") return json({ sent: 0, reason: "already told this month" });
    await admin.from("app_config").upsert({ key, value: level });
    subject = level === "100" ? "Quest: this month's AI budget is used up" : "Quest: 80% of this month's AI budget is used";
    html = page(subject, [
      `About ₹${Math.round(spent)} of the ₹${Math.round(cap)} monthly budget has been spent.`,
      level === "100" ? "Ananya is paused until the 1st, or until you raise the limit in Settings." : "Nothing is paused yet.",
      `Estimated Sarvam balance left: ₹${Math.round(Number(bal?.estimated_left_inr ?? 0))}.`,
    ]);
  } else {
    return json({ error: "unknown mode" }, 400);
  }

  let sent = 0; const failed: string[] = [];
  for (const addr of to) { const r = await sendOne(addr, from, subject, html); r.ok ? sent++ : failed.push(`${addr}: ${r.detail}`); }
  return json({ sent, failed });
});
