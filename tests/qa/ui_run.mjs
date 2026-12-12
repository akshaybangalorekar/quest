// tests/qa/ui_run.mjs — opens the live app as the test child and the test parent on a laptop, an iPad and a phone,
// presses every button on every screen, and records anything broken. Also uploads every kind of file.
//   node ui_run.mjs child|parent|uploads
import { chromium, devices } from "playwright";
import fs from "node:fs";
import { env, save, OUT } from "./lib.mjs";

const APP = process.env.APP_URL || "https://akshaybangalorekar.github.io/quest/";
const who = process.argv[2] || "child";
const e = env();
const VIEWS = [
  { name: "laptop", opts: { viewport: { width: 1366, height: 820 } } },
  { name: "ipad", opts: { ...devices["iPad (gen 7)"] } },
  { name: "phone", opts: { ...devices["iPhone 13"] } },
];
// never pressed by the crawler: they sign out, delete, change passwords, need a microphone or camera, or are
// pressed in their own dedicated test below
const SKIP = new Set(["signOut", "signIn", "wipeHistory", "wipeQuestions", "savePassword", "saveChildPassword", "saveNewPassword",
  "deletePaper", "forgotPassword", "toggleMic", "testMic", "parentDictate", "takePhoto", "freshCopy", "dropAmbiguous",
  "approveAmbiguous", "fixAmbiguous", "decideFormat", "useSystemKeyboard", "uploadPaper", "submitTest", "endSession", "leavePaper"]);
const BAD_TEXT = [
  [/\[object Object\]/, "shows [object Object]"], [/\bundefined\b/, "shows 'undefined'"], [/\bNaN\b/, "shows NaN"],
  [/\\n/, "shows a literal \\n"], [/\{\s*"say"/, "shows raw JSON"], [/Infinity/, "shows Infinity"],
];
const CHILD_TEXT = [[/\bchapter \d{2,}\b/i, "shows a chapter number to the child"], [/₹|Sarvam|AI balance/i, "shows money or AI cost to the child"]];

const results = [];
let n = 0;
const rec = (view, screen, what, issues) => results.push({ id: `${who[0]}u${String(++n).padStart(4, "0")}`, view, screen, what, issues });

async function newPage(browser, view) {
  const ctx = await browser.newContext(view.opts);
  const page = await ctx.newPage();
  page.__errors = [];
  page.on("pageerror", (err) => page.__errors.push(`page error: ${String(err.message).slice(0, 160)}`));
  page.on("console", (m) => { if (m.type() === "error" && !/favicon|ERR_BLOCKED|net::ERR_ABORTED/i.test(m.text())) page.__errors.push(`console: ${m.text().slice(0, 160)}`); });
  page.on("dialog", (d) => d.accept().catch(() => {}));
  return page;
}

async function signIn(page, acc) {
  await page.goto(APP + `?qa=${Date.now()}`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#email", { timeout: 30000 });
  await page.fill("#email", acc.email);
  await page.fill("#pw", acc.password);
  await page.click('[data-action="signIn"]');
  await page.waitForFunction(() => !document.getElementById("signin") || document.getElementById("signin").classList.contains("hidden"), null, { timeout: 45000 });
  await page.waitForTimeout(2500);
}

async function inspect(page, child) {
  const issues = [...page.__errors.splice(0)];
  const info = await page.evaluate(() => {
    const vis = (el) => el && el.offsetParent !== null;
    const fault = document.getElementById("faultBar");
    const main = [...document.querySelectorAll("main")].find((m) => !m.classList.contains("hidden"));
    return { fault: vis(fault) ? fault.textContent : "", text: (main?.innerText ?? "") + "\n" + (document.getElementById("walletBanner")?.innerText ?? ""),
      overflow: document.documentElement.scrollWidth > window.innerWidth + 4 ? document.documentElement.scrollWidth - window.innerWidth : 0,
      screen: main?.id ?? "?" };
  });
  if (info.fault) issues.push(`fault bar: ${info.fault.slice(0, 160)}`);
  for (const [re, why] of [...BAD_TEXT, ...(child ? CHILD_TEXT : [])]) if (re.test(info.text)) {
    const m = info.text.match(re); const at = info.text.indexOf(m[0]);
    issues.push(`${why}: “…${info.text.slice(Math.max(0, at - 40), at + 40).replace(/\s+/g, " ")}…”`);
  }
  if (info.overflow) issues.push(`page is ${info.overflow}px wider than the screen (sideways scrolling)`);
  return { issues, screen: info.screen };
}

const act = (page, name) => page.evaluate((n) => { const f = window.__actions?.[n]; if (!f) throw new Error(`no action ${n}`); return f(document.body); }, name);

async function visibleActions(page) {
  return page.evaluate((skip) => [...document.querySelectorAll("main:not(.hidden) [data-action], #walletBanner [data-action], .nav [data-action]")]
    .filter((el) => el.offsetParent !== null && !skip.includes(el.dataset.action))
    .map((el, i) => { el.setAttribute("data-qa", `qa${i}`); return { sel: `[data-qa="qa${i}"]`, action: el.dataset.action, label: (el.innerText || el.title || el.placeholder || "").trim().slice(0, 40) }; }), [...SKIP]);
}

/* every button on a screen: open the screen, press one, check, come back */
async function crawl(page, view, screenName, open, child) {
  await open(); await page.waitForTimeout(1500);
  const first = await inspect(page, child);
  rec(view.name, screenName, "open the screen", first.issues);
  const acts = await visibleActions(page);
  for (const a of acts) {
    try {
      await open(); await page.waitForTimeout(800);
      const now = await visibleActions(page);
      const target = now.find((x) => x.action === a.action && x.label === a.label) ?? now.find((x) => x.action === a.action);
      if (!target) { rec(view.name, screenName, `press “${a.label || a.action}”`, ["the button disappeared on reopening the screen"]); continue; }
      await page.click(target.sel, { timeout: 5000 });
      await page.waitForTimeout(a.action.startsWith("open") || a.action.startsWith("go") ? 2000 : 2500);
      const r = await inspect(page, child);
      rec(view.name, screenName, `press “${a.label || a.action}” (${a.action})`, r.issues);
    } catch (err) {
      rec(view.name, screenName, `press “${a.label || a.action}” (${a.action})`, [`could not press it: ${String(err.message).slice(0, 140)}`]);
    }
  }
}

const browser = await chromium.launch();
try {
  if (who === "child") {
    for (const view of VIEWS) {
      const page = await newPage(browser, view);
      await signIn(page, e.child);
      rec(view.name, "sign in", "sign in as the child", (await inspect(page, true)).issues);
      await crawl(page, view, "Home", () => act(page, "goHome"), true);
      await crawl(page, view, "Progress", () => act(page, "openDash"), true);
      await crawl(page, view, "Help", () => act(page, "openHelp"), true);
      await crawl(page, view, "Exams", () => act(page, "openTimetable"), true);
      await crawl(page, view, "Journal", () => act(page, "openJournal"), true);
      await crawl(page, view, "Formula board", () => act(page, "openFormula"), true);
      // each exam's own page
      for (const ex of ["aas", "edutest", "olympiad", "amc", "icas"]) {
        await crawl(page, view, `Exam page ${ex}`, () => page.evaluate((x) => window.__actions.openTrack?.({ dataset: { a0: x } }) ??
          document.querySelector(`[data-action="openTrack"][data-a0="${x}"]`)?.click(), ex), true);
      }
      // a question card: the answer box takes typing, the chat box does not; the clock stops when it is right
      try {
        await act(page, "goHome"); await page.waitForTimeout(1500);
        await page.evaluate(() => document.querySelector('[data-action="openTrack"]')?.click()); await page.waitForTimeout(2500);
        const tab = await page.$('[data-action="openTab"]');
        if (tab) { await tab.click(); await page.waitForTimeout(2500); }
        const start = await page.$('[data-action="startQuestion"]');
        if (start) {
          await start.click(); await page.waitForTimeout(5000);
          await page.click("#ans"); await page.keyboard.type("12");
          const v = await page.evaluate(() => ({ ans: document.getElementById("ans")?.value, say: document.getElementById("say")?.value,
            active: document.activeElement?.id, timer: document.getElementById("qtimer")?.textContent }));
          const iss = [];
          if (v.ans !== "12") iss.push(`typing went somewhere else: answer box “${v.ans}”, chat box “${v.say}”, focus on #${v.active}`);
          rec(view.name, "Question", "tap the answer box and type 12", iss);
          rec(view.name, "Question", "the question clock is labelled", /on this one/.test(v.timer ?? "") ? [] : [`clock reads “${v.timer}”`]);
          await page.click("#chk"); await page.waitForTimeout(6000);
          const after = await page.evaluate(() => ({ fb: document.getElementById("qfb")?.innerText ?? "", t1: document.getElementById("qtimer")?.textContent }));
          await page.waitForTimeout(3000);
          const t2 = await page.evaluate(() => document.getElementById("qtimer")?.textContent);
          if (/^Right/.test(after.fb)) rec(view.name, "Question", "the clock stops once it is right", after.t1 === t2 ? [] : [`clock kept going: ${after.t1} → ${t2}`]);
          else rec(view.name, "Question", "a wrong answer gets feedback", after.fb ? [] : ["no feedback after Check"]);
          rec(view.name, "Question", "after Check", (await inspect(page, true)).issues);
        } else rec(view.name, "Question", "open a question from an exam page", ["no question to start on the first exam page"]);
      } catch (err) { rec(view.name, "Question", "answer a question", [String(err.message).slice(0, 160)]); }
      // talking to Ananya: she speaks first, then answers
      try {
        await act(page, "goHome"); await page.waitForTimeout(1500);
        await page.evaluate(() => [...document.querySelectorAll("[data-action]")].find((b) => /Talk to Ananya/i.test(b.innerText))?.click());
        await page.waitForTimeout(15000);
        rec(view.name, "Session", "Ananya speaks first", (await inspect(page, true)).issues);
        await page.fill("#say", "hi, we did fractions today"); await page.click('[data-action="sendMe"]');
        await page.waitForTimeout(15000);
        const r = await inspect(page, true);
        const lastCoach = await page.evaluate(() => [...document.querySelectorAll(".msg.coach")].pop()?.innerText ?? "");
        if (!lastCoach) r.issues.push("no reply from Ananya");
        rec(view.name, "Session", "send a message and get a reply", r.issues);
        await crawl(page, view, "Session", async () => {}, true);
      } catch (err) { rec(view.name, "Session", "talk to Ananya", [String(err.message).slice(0, 160)]); }
      await page.context().close();
    }
  }

  if (who === "parent") {
    for (const view of VIEWS) {
      const page = await newPage(browser, view);
      await signIn(page, e.parent);
      rec(view.name, "sign in", "sign in as the parent", (await inspect(page, false)).issues);
      await crawl(page, view, "Today", () => act(page, "goParent"), false);
      await crawl(page, view, "Bank", async () => { await act(page, "openBank"); await page.waitForTimeout(1200);
        await page.evaluate(() => document.querySelectorAll("#bank details").forEach((d) => (d.open = true))); }, false);
      await crawl(page, view, "Settings", async () => { await act(page, "openSettings"); await page.waitForTimeout(800);
        await page.evaluate(() => document.querySelectorAll("#settings details").forEach((d) => (d.open = true))); }, false);
      await crawl(page, view, "Help", () => act(page, "openParentHelp"), false);
      await crawl(page, view, "Ask the coach", () => act(page, "openParentChat"), false);
      // the folds open and close, each one
      await act(page, "openBank"); await page.waitForTimeout(1500);
      for (const id of ["reviewFold", "examsFold", "papersDetails", "trainFold"]) {
        const ok = await page.evaluate((x) => { const d = document.getElementById(x); if (!d) return "missing"; d.querySelector("summary").click(); return d.open ? "" : "did not open"; }, id);
        rec(view.name, "Bank", `open the ${id} fold`, ok ? [ok] : []);
      }
      await page.context().close();
    }
  }

  if (who === "uploads") {
    const view = VIEWS[0];
    const page = await newPage(browser, view);
    await signIn(page, e.parent);
    const dir = process.env.QA_FILES || "qa-files";
    const CASES = [
      { name: "one PDF with its answer key", q: ["QA-paper.pdf"], a: ["QA-key.pdf"] },
      { name: "one PDF, no key (answers worked out)", q: ["QA-nokey.pdf"] },
      { name: "a photo of a page", q: ["QA-photo.png"] },
      { name: "two photos of one paper", q: ["QA-page1.png", "QA-page2.png"] },
      { name: "a web page with answers", q: ["QA-page.html"] },
      { name: "a text file", q: ["QA-text.txt"] },
      { name: "two files at once (two papers)", q: ["QA-multi1.pdf", "QA-multi2.txt"] },
      { name: "an answer key alone is refused", q: ["QA-answer-key.pdf"], refuse: true },
    ];
    for (const c of CASES) {
      const issues = [];
      try {
        await act(page, "openBank"); await page.waitForTimeout(1500);
        await page.evaluate(() => { document.getElementById("papersDetails").open = true; });
        await act(page, "openUpload"); await page.waitForTimeout(800);
        await page.selectOption("#upBank", { label: "AAS — Camberwell Grammar" });
        await page.setInputFiles("#upQ", c.q.map((f) => `${dir}/${f}`));
        await page.setInputFiles("#upA", (c.a ?? []).map((f) => `${dir}/${f}`));
        await page.click("#uploadBtn");
        await page.waitForTimeout(8000);
        const msg = await page.textContent("#upMsg");
        if (c.refuse) { if (!/looks like an answer key/i.test(msg)) issues.push(`not refused: “${msg}”`); rec(view.name, "Upload", c.name, issues); continue; }
        if (/did not work/i.test(msg)) issues.push(`upload failed: ${msg}`);
        // wait until every new paper says "read" (up to 8 minutes)
        const t0 = Date.now(); let rows = [];
        while (Date.now() - t0 < 8 * 60000) {
          await act(page, "openBank"); await page.waitForTimeout(4000);
          await page.evaluate(() => { document.getElementById("papersDetails").open = true; });
          rows = await page.evaluate((names) => [...document.querySelectorAll("#pPapers .fileRow")].map((r) => r.innerText)
            .filter((t) => names.some((n) => t.includes(n.replace(/\.[a-z]+$/, "")))), c.q);
          if (rows.length && rows.every((t) => /· read|uploaded .* read/.test(t) || /\bread\b/.test(t.split("\n")[0]))) break;
          if (rows.some((t) => /stopped/.test(t))) break;
          await page.waitForTimeout(15000);
        }
        if (!rows.length) issues.push("the file never appeared in the list");
        for (const t of rows) {
          if (!/\bread\b/.test(t)) issues.push(`not read in 8 minutes: ${t.replace(/\s+/g, " ").slice(0, 160)}`);
          const m = t.match(/(\d+) questions · (\d+) ready/);
          if (!m || Number(m[1]) === 0) issues.push(`no questions found: ${t.replace(/\s+/g, " ").slice(0, 160)}`);
          if (c.a && !/With its answer key/.test(t)) issues.push("the key is not shown with its paper");
        }
        const expectRows = c.q.length > 1 && c.q.every((f) => /\.png$/.test(f)) ? 1 : c.q.length;
        if (rows.length && rows.length !== expectRows) issues.push(`expected ${expectRows} entr${expectRows === 1 ? "y" : "ies"}, found ${rows.length}`);
        rec(view.name, "Upload", c.name, issues);
        // clean up: delete through the Delete button, like a parent would
        for (let k = 0; k < rows.length; k++) {
          await page.evaluate((names) => { const r = [...document.querySelectorAll("#pPapers .fileRow")].find((x) => names.some((n) => x.innerText.includes(n.replace(/\.[a-z]+$/, ""))));
            r?.querySelector('[data-action="deletePaper"]')?.click(); }, c.q);
          await page.waitForTimeout(4000);
        }
        const left = await page.evaluate((names) => [...document.querySelectorAll("#pPapers .fileRow")].filter((x) => names.some((n) => x.innerText.includes(n.replace(/\.[a-z]+$/, "")))).length, c.q);
        rec(view.name, "Upload", `${c.name} — Delete removes it`, left ? [`${left} still listed after Delete`] : []);
      } catch (err) { issues.push(String(err.message).slice(0, 160)); rec(view.name, "Upload", c.name, issues); }
    }
    await page.context().close();
  }
} finally { await browser.close(); }

const failed = results.filter((r) => r.issues.length);
save(`ui-${who}.json`, { total: results.length, failed: failed.length, results });
const md = [`# Screens — ${who}: ${results.length - failed.length}/${results.length} passed`, "",
  ...failed.map((r) => `- **${r.id} ${r.view} · ${r.screen}** — ${r.what}\n  - ${r.issues.join("\n  - ")}`)].join("\n");
save(`ui-${who}.md`, md);
console.log(md.split("\n").slice(0, 60).join("\n"));
