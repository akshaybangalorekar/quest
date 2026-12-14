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
  const r = await fetch(`${URL}/auth/v1/token?grant_type=password`, {
    method: "POST", headers: { apikey: ANON, "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const j = await r.json();
  if (!j.access_token) throw new Error(`sign-in failed for ${email}: ${JSON.stringify(j).slice(0, 200)}`);
  return j.access_token;
}

/* a sign-in that renews itself: a run lasts hours and a login lasts one (the first run lost 1,200 replies to
   "Invalid JWT" after the first hour). get(true) forces a fresh one. */
export function keepSignedIn(email, password) {
  let token = null, at = 0;
  return async (force = false) => {
    if (force || !token || Date.now() - at > 40 * 60 * 1000) { token = await signIn(email, password); at = Date.now(); }
    return token;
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
export async function pool(items, n, worker) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (next < items.length) { const i = next++; out[i] = await worker(items[i], i); }
  }));
  return out;
}
