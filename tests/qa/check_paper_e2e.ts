// End-to-end test of check-paper: the real function, a fake database (PostgREST + storage + auth) and a fake AI.
// Run: tests/qa/check_paper_e2e.sh (it puts this next to a copy of check-paper and its _shared files, then runs it)
const KEY = "ADADCBCCBEBDABBBBEBC".split("");          // Numerical Reasoning Practice Test 1, solved by hand
const HIS = "ADADCBCCBEADABBBBEEC".split("");          // his sheet
const OPTS: string[][] = [["4000","5","3004","4004","4400"],["3","8","2","5","0"],["33","34","35","36","37"],["10","3","50","30","80"],["38","15","81","18","90"],
  ["48","40","45","47","49"],["24","30","32","36","42"],["4","5","6","7","8"],["15","16","17","18","19"],["2","3","4","0","1"],["9","12","15","18","10"],
  ["20","16","17","15","13"],["5","6","7","4","8"],["3.3","4","2","3","5"],["200 cm","100 cm","50 cm","150 cm","175 cm"],["4","3","2","5","6"],
  ["$20","$40","$10","$2","none of these"],["Basketball","Netball","Beach ball","Tennis ball","Cannon ball"],
  ["Three shoes weigh the same as one coat.","One coat weighs the same as four shirts.","Two shirts plus three shoes weigh the same as half a coat.","Three shoes and two shirts weigh more than one coat.","One coat weighs the same as 5 shirts."],
  ["18, 1","9, 2","3, 6","10, 8","2, 8"]];
const letterVal = (q: number, l: string) => OPTS[q - 1]["ABCDE".indexOf(l)];
const UID = "11111111-1111-1111-1111-111111111111";

type Scenario = { name: string; keys: Record<number, string>; sameBroken?: boolean; solver: (n: number) => { answer: string; sure: boolean };
  readings?: [Record<string, string>, Record<string, string>]; body: Record<string, unknown>; history?: Array<{ right_: number; total: number }> };

let S: Scenario;
let inserted: any = null, submitted: any[] = [];
// questions: paper 99 holds 18 (no Q9, no Q19); paper 67 (the first upload) holds Q9 and Q19
const problems = Array.from({ length: 20 }, (_, i) => ({ chapter: 500, idx: i + 1, paper_id: [9, 19].includes(i + 1) ? 67 : 99, paper_page: Math.floor(i / 3) + 1,
  prompt: `Question text ${i + 1}`, source_ref: `Numerical Reasoning Practice Test 1 · Q${i + 1}`, options: OPTS[i].map((o, k) => `${"ABCDE"[k]} ${o}`),
  diagram_box: [8, 9, 10, 11, 12].includes(i + 1) ? { x: 0, y: 0, w: 1, h: 1 } : null, diagram_svg: null }));

const meaning = (q: number, t: string) => {
  const s = String(t ?? "").trim();
  const m = s.match(/^\(?([A-Ea-e])\)?\.?$/);
  if (m) return OPTS[q - 1]["ABCDE".indexOf(m[1].toUpperCase())] ?? s;
  return s.replace(/^\(?[A-E]\)?[\s.):-]+/i, "");
};
const norm = (t: string) => String(t ?? "").toLowerCase().replace(/\s+/g, " ").trim();
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });

function chat(content: string) { return json({ choices: [{ message: { content } }], usage: { prompt_tokens: 10, completion_tokens: 10 } }); }

globalThis.fetch = (async (input: Request | string | URL, init?: RequestInit) => {
  const req = input instanceof Request ? input : new Request(String(input), init);
  const u = new URL(req.url);
  const body = req.method !== "GET" && req.method !== "HEAD" ? await req.clone().text() : "";
  // ---- the AI ----
  if (/sarvam|groq|anthropic|googleapis/.test(u.host)) {
    const b = JSON.parse(body);
    const sys = String(b.messages?.find((m: any) => m.role === "system")?.content ?? "");
    const user = b.messages?.filter((m: any) => m.role === "user").map((m: any) => typeof m.content === "string" ? m.content : m.content.map((c: any) => c.text ?? "").join(" ")).join(" ");
    if (/Solve each question below yourself/.test(sys)) {
      const ns = [...user.matchAll(/Q(\d+):/g)].map((x: any) => Number(x[1]));
      return chat(JSON.stringify({ answers: ns.map((n) => ({ n: String(n), ...S.solver(n) })) }));
    }
    if (/got these questions wrong/.test(sys)) {
      const ns = [...user.matchAll(/Q(\d+):/g)].map((x: any) => x[1]);
      return chat(JSON.stringify({ items: ns.map((n) => ({ n, slip_kind: "a slip", slip_family: "other", look_at: "look again", probe: "what does it ask?", fix: "fix", check_question: "new one" })) }));
    }
    if (/answer sheet/.test(sys)) {
      const second = /a second time/.test(user);
      const r = S.readings ? S.readings[second ? 1 : 0] : Object.fromEntries(HIS.map((h, i) => [String(i + 1), h]));
      return chat(JSON.stringify({ answers: Object.entries(r).map(([n, his]) => ({ n, his, unreadable: his === "", page: 1 })) }));
    }
    return chat("{}");
  }
  // ---- auth ----
  if (u.pathname.startsWith("/auth/v1/user")) return json({ id: UID, email: "atharv@example.com", aud: "authenticated", role: "authenticated" });
  // ---- storage ----
  if (u.pathname.startsWith("/storage/v1/object")) return new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/jpeg" } });
  // ---- rpc ----
  if (u.pathname.startsWith("/rest/v1/rpc/")) {
    const fn = u.pathname.split("/").pop();
    const a = body ? JSON.parse(body) : {};
    if (fn === "viewing_student") return json(null);
    if (fn === "is_parent") return json(false);
    if (fn === "same_answer_q") {
      if (S.sameBroken) return json(false);
      return json(!!a.a && !!a.b && (norm(meaning(a.p_chapter === 500 ? a.p_idx : 0, a.a)) === norm(meaning(a.p_idx, a.b))));
    }
    if (fn === "submit_answer") { submitted.push(a); return json({ correct: null }); }
    if (fn === "slip_of") return json("other");
    return json(null);
  }
  // ---- tables ----
  const table = u.pathname.replace("/rest/v1/", "");
  const params = u.searchParams;
  const want = req.headers.get("accept")?.includes("vnd.pgrst.object") ;
  if (table === "papers") {
    const all = [{ id: 99, title: "Numerical Reasoning Practice Test 1.pdf", role: null }, { id: 67, title: "Numerical_Reasoning_Practice_Test_1 (1).pdf", role: null }, { id: 5, title: "AAS Maths.pdf", role: null }];
    const id = params.get("id");
    if (id) { const p = all.find((x) => `eq.${x.id}` === id); return want ? json(p ?? null) : json(p ? [p] : []); }
    return json(all);
  }
  if (table === "problems") {
    const pid = params.get("paper_id");
    if (pid?.startsWith("in.")) { const ids = pid.slice(4, -1).split(",").map(Number); return json(problems.filter((p) => ids.includes(p.paper_id))); }
    const ch = params.get("chapter"), ix = params.get("idx");
    if (ch && ix) { const p = problems.find((q) => `eq.${q.chapter}` === ch && `eq.${q.idx}` === ix); return want ? json(p ?? null) : json(p ? [p] : []); }
    return json([]);
  }
  if (table === "problem_answers") return json(problems.map((p) => ({ chapter: p.chapter, idx: p.idx, answer_key: S.keys[p.idx] ?? letterVal(p.idx, KEY[p.idx - 1]), answer: "", method: "m" })));
  if (table === "paper_checks") {
    if (req.method === "POST") { inserted = JSON.parse(body); return want ? json({ id: 7 }) : json([{ id: 7 }]); }
    return json(S.history ?? []);
  }
  if (table === "working_reviews") { const rows = JSON.parse(body); return json(rows.map((_: any, i: number) => ({ id: 100 + i }))); }
  return json([]);
}) as typeof fetch;

Deno.env.set("SUPABASE_URL", "http://db.local"); Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "svc"); Deno.env.set("SUPABASE_ANON_KEY", "anon");
Deno.env.set("SARVAM_API_KEY", "k");
let handler: ((r: Request) => Promise<Response>) | null = null;
(Deno as any).serve = (h: any) => { handler = h; return { finished: Promise.resolve(), shutdown() {} }; };
await import("./index.ts");

const jwt = "x." + btoa(JSON.stringify({ email: "atharv@example.com", sub: UID })) + ".y";
async function run(sc: Scenario) {
  S = sc; inserted = null; submitted = [];
  const r = await handler!(new Request("http://fn.local", { method: "POST", headers: { Authorization: `Bearer ${jwt}`, "content-type": "application/json" },
    body: JSON.stringify({ pages: [`${UID}/paper-1.jpg`], paper_id: 99, ...sc.body }) }));
  return { status: r.status, out: await r.json() };
}

let pass = 0, fail = 0;
const check = (name: string, ok: boolean, got: unknown = "") => { if (ok) pass++; else { fail++; console.log(`FAIL  ${name}\n      ${JSON.stringify(got).slice(0, 600)}`); } };
const confirmed = HIS.map((h, i) => ({ n: String(i + 1), his: h }));
const goodSolver = (n: number) => [8, 9, 10, 11, 12].includes(n) ? { answer: "", sure: false } : { answer: KEY[n - 1], sure: true };
const solverKnowsGrid = (n: number) => ({ answer: KEY[n - 1], sure: true });

// 1. the real paper, confirmed answers, the twin copy holds Q9 and Q19; Q11 is a grid the solver cannot see → held
let r = await run({ name: "real", keys: {}, solver: goodSolver, body: { answers: confirmed } });
const st = (o: any, n: string) => { const it = o.items?.find((x: any) => x.n === n); return it?.right === true ? "right" : it?.right === false ? "wrong" : it ? "held" : "missing"; };
check("1 status 200", r.status === 200, r);
check("1 all 20 questions found (twin copy fills Q9, Q19)", r.out.paper_total === 20 && r.out.items?.length === 20, r.out);
check("1 eighteen right", r.out.right === 18, r.out);
check("1 Q19 wrong (solver agrees with the key)", st(r.out, "19") === "wrong", r.out.items);
check("1 Q11 held: a grid the solver could not see is never called wrong", st(r.out, "11") === "held", r.out.items);
check("1 held reason is kept for the parent", /could not be confirmed/.test(String(inserted?.items?.find((x: any) => x.n === "11")?.held_reason)), inserted?.items);
check("1 only confirmed answers go on his record (19 of 20, not the held Q11)", submitted.length === 19 && !submitted.some((s) => s.p_idx === 11), submitted.map((s) => s.p_idx));

// 2. same, the solver can read the grid → Q11 confirmed wrong too: exactly 18 right, Q11 and Q19 wrong
r = await run({ name: "grid-ok", keys: {}, solver: solverKnowsGrid, body: { answers: confirmed } });
check("2 Q11 and Q19 wrong", ["11", "19"].every((n) => st(r.out, n) === "wrong") && r.out.right === 18, r.out.items);
check("2 nothing held", !r.out.items.some((x: any) => x.right === null), r.out.items);

// 3. a WRONG KEY on Q12 (Quest says 20, the paper says 15; he wrote D = 15) → held, never wrong
r = await run({ name: "wrong-key", keys: { 12: "20" }, solver: solverKnowsGrid, body: { answers: confirmed } });
check("3 wrong key: Q12 held, not wrong", st(r.out, "12") === "held", r.out.items);
check("3 the reason says the key may be wrong", /key may be wrong/.test(String(inserted?.items?.find((x: any) => x.n === "12")?.held_reason)), inserted?.items);

// 4. 22 Dec: marking broken (nothing matches) → whole paper held, NOT ONE wrong, he is told nothing is wrong
r = await run({ name: "broken", keys: {}, sameBroken: true, solver: solverKnowsGrid, body: { answers: confirmed } });
check("4 broken marking: no answer called wrong", !r.out.items.some((x: any) => x.right === false), r.out.items);
check("4 broken marking: flagged to the screen", r.out.suspect === true, r.out);
check("4 broken marking: nothing put on his record", submitted.length === 0, submitted.length);

// 5. the solver is down (fails) → mismatches held, not wrong
r = await run({ name: "solver-down", keys: {}, solver: () => { throw new Error("down"); }, body: { answers: confirmed } });
check("5 solver failing: Q19 held, not wrong", st(r.out, "19") === "held" || r.status !== 200, { status: r.status, items: r.out.items });

// 6. reading twice: the two readings disagree on Q6 and one misses Q14 → the card asks him about exactly those
const rd1 = Object.fromEntries(HIS.map((h, i) => [String(i + 1), h])); const rd2 = { ...rd1, "6": "D" }; delete (rd2 as any)["14"];
r = await run({ name: "read", keys: {}, solver: goodSolver, readings: [rd1, rd2], body: { read_only: true } });
const row = (n: string) => r.out.rows?.find((x: any) => x.n === n);
check("6 read: 20 rows", r.out.rows?.length === 20, r.out);
check("6 read: Q6 asked, both readings shown", row("6")?.unsure === true && row("6")?.also === "D", row("6"));
check("6 read: Q14 read once → asked", row("14")?.unsure === true && row("14")?.his === "B", row("14"));
check("6 read: Q1 agreed → not asked", row("1")?.unsure === false, row("1"));
check("6 read: nothing marked or saved", inserted === null && submitted.length === 0);

// 7. a sudden drop far below his usual (he usually gets 90%) → wrongs held for a parent
const halfWrong = HIS.map((h, i) => ({ n: String(i + 1), his: i < 9 ? h : (h === "A" ? "B" : "A") }));
r = await run({ name: "drop", keys: {}, solver: solverKnowsGrid, body: { answers: halfWrong }, history: [{ right_: 18, total: 20 }, { right_: 19, total: 20 }, { right_: 17, total: 20 }] });
check("7 far below his usual: no answer called wrong", !r.out.items.some((x: any) => x.right === false), r.out.items.map((x: any) => [x.n, x.right]));

console.log(`check-paper end to end: ${pass} passed, ${fail} failed`);
Deno.exit(fail ? 1 : 0);
