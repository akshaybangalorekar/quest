// tests/qa/lib.mjs — small helpers for the live QA run (GitHub Actions only; never in the app).
import fs from "node:fs";

export const URL = process.env.SUPA_URL;
export const ANON = process.env.SUPA_ANON;
export const SERVICE = process.env.SUPA_SERVICE;
export const OUT = process.env.QA_OUT || "qa-out";
fs.mkdirSync(OUT, { recursive: true });

export const env = () => JSON.parse(fs.readFileSync(`${OUT}/env.json`, "utf8"));
export const save = (name, data) => fs.writeFileSync(`${OUT}/${name}`, typeof data === "string" ? data : JSON.stringify(data, null, 2));

export async function signIn(email, password) {
  return (await signInFull(email, password)).access_token;
}

/* the auth server limits sign-ins per hour: wait and try again rather than fail the whole step */
async function signInFull(email, password, grant = "password", refresh = null) {
  for (let attempt = 1; attempt <= 10; attempt++) {
    const r = await fetch(`${URL}/auth/v1/token?grant_type=${grant}`, {
      method: "POST", headers: { apikey: ANON, "content-type": "application/json" },
      body: JSON.stringify(grant === "refresh_token" ? { refresh_token: refresh } : { email, password }),
    });
    const j = await r.json().catch(() => ({}));
    if (j.access_token) return j;
    if (r.status === 429 || r.status >= 500 || r.status === 0) { await new Promise((ok) => setTimeout(ok, Math.min(120000, attempt * 30000))); continue; }
    if (grant === "refresh_token") return signInFull(email, password);   // a refresh that fails: sign in again
    throw new Error(`sign-in failed for ${email}: ${JSON.stringify(j).slice(0, 200)}`);
  }
  throw new Error(`sign-in for ${email} kept being refused (rate limit)`);
}

/* a sign-in that renews itself: a run lasts hours and a login lasts one. One renewal at a time (many parallel
   requests used to sign in again each, which hit the auth server's hourly limit and stopped every later step);
   renewals use the refresh token, not the password. */
export function keepSignedIn(email, password) {
  let s = null, at = 0, pending = null;
  return async (force = false) => {
    // a 401 from a busy server is not an expired login: only renew a login older than 10 minutes when forced
    const old = !s || Date.now() - at > 40 * 60 * 1000 || (force && Date.now() - at > 10 * 60 * 1000);
    if (!old) return s.access_token;
    if (!pending) pending = (s ? signInFull(email, password, "refresh_token", s.refresh_token) : signInFull(email, password))
      .then((j) => { s = j; at = Date.now(); return j; }).finally(() => { pending = null; });
    try { return (await pending).access_token; }
    catch (e) { if (s) { at = Date.now() - 30 * 60 * 1000; return s.access_token; } throw e; }   // keep going on the old login; try again in 10 min
  };
}

export async function fn(name, body, token, timeoutMs = 120000) {
  const t0 = Date.now();
  try {
    const r = await fetch(`${URL}/functions/v1/${name}`, {
      method: "POST", signal: AbortSignal.timeout(timeoutMs),
      headers: { apikey: ANON, authorization: `Bearer ${token ?? ANON}`, "content-type": "application/json" },
      body: JSON.stringify(body ?? {}),
    });
    const text = await r.text();
    let json = null; try { json = JSON.parse(text); } catch { /* not json */ }
    return { status: r.status, json, text, ms: Date.now() - t0 };
  } catch (e) {
    return { status: 0, json: null, text: String(e?.message ?? e), ms: Date.now() - t0 };
  }
}

export async function rpc(name, args, token) {
  const r = await fetch(`${URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: ANON, authorization: `Bearer ${token ?? ANON}`, "content-type": "application/json" },
    body: JSON.stringify(args ?? {}),
  });
  const text = await r.text();
  try { return { status: r.status, data: JSON.parse(text) }; } catch { return { status: r.status, data: text }; }
}

export async function adminApi(path, method = "GET", body) {
  const r = await fetch(`${URL}/auth/v1/admin/${path}`, {
    method, headers: { apikey: SERVICE, authorization: `Bearer ${SERVICE}`, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  try { return JSON.parse(text); } catch { return text; }
}

/* run items with n workers in parallel */
/* n at a time, with a pause after each one (QA_DELAY_MS, default 600) so the database is never overloaded.
   A worker that throws is recorded as a failure of that one item, never the end of the run. */
export async function pool(items, n, worker, delayMs = Number(process.env.QA_DELAY_MS ?? 600)) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (next < items.length) {
      const i = next++;
      try { out[i] = await worker(items[i], i); } catch (e) { out[i] = { error: String(e?.message ?? e).slice(0, 300) }; }
      if (delayMs > 0) await new Promise((ok) => setTimeout(ok, delayMs));
    }
  }));
  return out;
}
