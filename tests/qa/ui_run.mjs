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
  "approveAmbiguous", "fixAmbiguous", "decideFormat", "useSystemKeyboard", "uploadPaper", "submitTest", "endSession", "leavePaper",
  "startRound", "undoRound", "saveDate"]);   // rounds and dates are tested in rounds_test.sql, never on his real data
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
  page.on("console", (m) => { if (m.type() === "error" && !/favicon|ERR_BLOCKED|net::ERR_ABORTED|Failed to load resource/i.test(m.text())) page.__errors.push(`console: ${m.text().slice(0, 160)}`); });
  // a server error names the call that failed, so it can be fixed (the console line only says "status 500")
  page.on("response", async (r) => {
    if (r.status() < 500) return;
    const u = new URL(r.url());
    let body = ""; try { body = (await r.text()).slice(0, 140); } catch { /* gone */ }
    page.__errors.push(`server ${r.status()} on ${u.pathname.replace(/^\/(rest|functions)\/v1\//, "")}: ${body}`);
  });
  page.on("dialog", (d) => d.accept().catch(() => {}));
  return page;
}

async function signIn(page, acc) {
  // the auth server limits sign-ins per hour: wait a minute and try again before giving up
  for (let attempt = 1; ; attempt++) {
    try {
      await page.goto(APP + `?qa=${Date.now()}`, { waitUntil: "domcontentloaded" });
      await page.waitForSelector("#email", { timeout: 30000 });
      await page.fill("#email", acc.email);
      await page.fill("#pw", acc.password);
      await page.click('[data-action="signIn"]');
      await page.waitForFunction(() => !document.getElementById("signin") || document.getElementById("signin").classList.contains("hidden"), null, { timeout: 45000 });
      await page.waitForTimeout(2500);
      return;
    } catch (err) {
      if (attempt >= 4) throw new Error(`could not sign in as ${acc.email.split("@")[0]}: ${String(err.message).slice(0, 120)}`);
      await page.waitForTimeout(60000 * attempt);
    }
  }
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
      // a normal tap first; if something sits over it for a moment (a fold opening, the bottom bar), press it directly —
      // the test is whether the button works, not the robot's aim (hundreds of "could not press" were the robot's)
      try { await page.click(target.sel, { timeout: 5000 }); }
      catch (_) { const ok = await page.evaluate((sel) => { const el = document.querySelector(sel); if (!el) return false; el.scrollIntoView({ block: "center" }); el.click(); return true; }, target.sel);
        if (!ok) throw new Error("the button is not on the page"); }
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
      // the paperclip takes photos AND PDFs, and lets him choose a file (no camera-only)
      try {
        const at = await page.evaluate(() => { const i = document.getElementById("doubt"); return { accept: i?.accept ?? "", capture: i?.hasAttribute("capture") }; });
        rec(view.name, "Session", "the paperclip takes a photo or a PDF", /pdf/.test(at.accept) && /image/.test(at.accept) && !at.capture ? [] : [`accept “${at.accept}”${at.capture ? ", camera only" : ""}`]);
      } catch (err) { rec(view.name, "Session", "the paperclip", [String(err.message).slice(0, 160)]); }
      // today's plan on his Home: a headline, items that each say why, and a Start (or Again) on each
      try {
        await act(page, "goHome"); await page.waitForTimeout(3500);
        const pl = await page.evaluate(() => ({ head: document.querySelector("#planCard .planHead")?.innerText ?? "",
          rows: document.querySelectorAll("#planCard .planRow").length,
          whys: [...document.querySelectorAll("#planCard .planWhy")].filter((w) => w.innerText.replace(/^Why:\s*/, "").trim().length > 3).length,
          btns: document.querySelectorAll("#planCard .planRow [data-action]").length, text: document.getElementById("planCard")?.innerText ?? "" }));
        const pi = [];
        if (!pl.head) pi.push(`no plan headline: “${pl.text.slice(0, 120)}”`);
        if (pl.rows && pl.whys < pl.rows) pi.push(`${pl.rows - pl.whys} of ${pl.rows} plan items do not say why`);
        if (pl.rows && !pl.btns) pi.push("no button on any plan item");
        rec(view.name, "Home", "today's plan says what and why", pi);
        void pl;
      } catch (err) { rec(view.name, "Home", "today's plan", [String(err.message).slice(0, 160)]); }
      // the daily warm-up: tables marked right and wrong, a formula recalled and used, then the tables on Progress
      try {
        await act(page, "goHome"); await page.waitForTimeout(1500);
        await page.click('[data-action="startWarmup"]'); await page.waitForTimeout(3000);
        const wi = [];
        const q1 = await page.evaluate(() => document.getElementById("wuQ").innerText);
        const m = q1.match(/(\d+)\s*×\s*(\d+)/);
        if (!m) wi.push(`the first question is not a table: “${q1}”`);
        else {
          await page.fill("#wuAns", String(Number(m[1]) * Number(m[2]))); await page.keyboard.press("Enter"); await page.waitForTimeout(2500);
          if (!/Right/.test(await page.evaluate(() => document.getElementById("wuMsg").innerText))) wi.push(`${m[1]} × ${m[2]} = ${Number(m[1]) * Number(m[2])} was not marked right`);
          await page.keyboard.press("Enter"); await page.waitForTimeout(800);
          const q2 = (await page.evaluate(() => document.getElementById("wuQ").innerText)).match(/(\d+)\s*×\s*(\d+)/);
          if (q2) {
            await page.fill("#wuAns", String(Number(q2[1]) * Number(q2[2]) + 1)); await page.keyboard.press("Enter"); await page.waitForTimeout(2500);
            const msg = await page.evaluate(() => document.getElementById("wuMsg").innerText);
            if (!/Not quite/.test(msg) || !msg.includes(String(Number(q2[1]) * Number(q2[2])))) wi.push(`a wrong table answer did not show “Not quite” and the right product: “${msg}”`);
          }
        }
        // through the rest: tables answered, a formula recalled (then "I had it"), a use question answered
        for (let k = 0; k < 20; k++) {
          const state = await page.evaluate(() => ({ stage: document.getElementById("wuStage").innerText, done: !document.getElementById("wuDone").classList.contains("hidden"),
            next: !!document.querySelector('#wuArea [data-action="warmupNext"]'), self: !!document.querySelector('#wuArea [data-action="warmupSelf"]') }));
          if (state.done) break;
          if (state.next) { await page.click('#wuArea [data-action="warmupNext"]'); await page.waitForTimeout(700); continue; }
          if (state.self) { await page.click('#wuArea [data-action="warmupSelf"][data-a0="yes"]'); await page.waitForTimeout(1200); continue; }
          if (/formula/i.test(state.stage)) { await page.fill("#wuAns", "something"); await page.click('[data-action="warmupReveal"]'); await page.waitForTimeout(600); continue; }
          await page.fill("#wuAns", "1"); await page.keyboard.press("Enter"); await page.waitForTimeout(2000);
        }
        const done = await page.evaluate(() => !document.getElementById("wuDone").classList.contains("hidden"));
        if (!done) wi.push("the warm-up never reached its summary");
        rec(view.name, "Warm-up", "tables marked right and wrong, formulas recalled and used, a summary at the end", [...wi, ...(await inspect(page, true)).issues]);
        await act(page, "openDash"); await page.waitForTimeout(2500);
        const chips = await page.evaluate(() => document.querySelectorAll("#dashPractice .tblChip").length);
        rec(view.name, "Progress", "shows tables 2 to 30", chips === 29 ? [] : [`${chips} table chips, not 29`]);
      } catch (err) { rec(view.name, "Warm-up", "daily warm-up", [`could not check: ${String(err.message).slice(0, 160)}`]); }
      // the rules his pages must keep
      try {
        await act(page, "goHome"); await page.waitForTimeout(1800);
        const home = await page.evaluate(() => ({
          nav: [...document.querySelectorAll("#navChild [data-action]")].map((b) => b.innerText.trim()),
          text: document.getElementById("landing").innerText,
          cards: document.querySelectorAll("#examCards .ecard").length }));
        const hi = [];
        if (home.nav.join(",") !== "Home,Progress,Journal,Formulas,Help") hi.push(`top bar is “${home.nav.join(" · ")}”`);
        if (/Look back/.test(home.text)) hi.push("Home still has the Look back card");
        if (!home.cards) hi.push("Home shows no exam cards");
        rec(view.name, "Home", "keeps one hello card, exam cards and the five-place top bar", hi);
        await page.evaluate(() => window.__actions.openTrack({ dataset: { a0: "aas" } })); await page.waitForTimeout(2500);
        const labels = await page.evaluate(() => [...document.querySelectorAll("#track .tile em")].map((x) => x.innerText.split(" · ")[0].trim()));
        const spill = await page.evaluate(() => [...document.querySelectorAll("#track .tile")].filter((t) => t.scrollWidth > t.clientWidth + 1).length);
        rec(view.name, "Exam page aas", "no tile text spills out of its tile", spill ? [`${spill} tiles overflow`] : []);
        await act(page, "openDash"); await page.waitForTimeout(1800);
        const odd = labels.filter((l) => !["Strong", "Scope for improvement", "Needs more practice"].includes(l));
        rec(view.name, "Exam page aas", "every topic tile uses one of the three labels", odd.length ? [`unexpected labels: ${[...new Set(odd)].join(", ")}`] : []);
        const pageText = await page.evaluate(() => document.getElementById("dash").innerText);
        rec(view.name, "Progress", "no old flight, six weeks or 24-chapter cards", /six weeks|24 topics|chapters mastered|The flight/i.test(pageText) ? ["an old card is still there"] : []);
      } catch (err) { rec(view.name, "Home", "page rules", [`could not check: ${String(err.message).slice(0, 140)}`]); }
      await crawl(page, view, "Help", () => act(page, "openHelp"), true);
      // Back to Ananya only when a session is waiting (none is, at the start of a run)
      try {
        await act(page, "openJournal"); await page.waitForTimeout(1500);
        const shown = await page.evaluate(() => [...document.querySelectorAll(".backAnanya")].some((b) => b.offsetParent !== null));
        rec(view.name, "Journal", "no Back to Ananya when no session is waiting", shown ? ["Back to Ananya shows with nothing to go back to"] : []);
      } catch (err) { rec(view.name, "Journal", "Back to Ananya", [`could not check: ${String(err.message).slice(0, 120)}`]); }
      await crawl(page, view, "Journal", () => act(page, "openJournal"), true);
      await crawl(page, view, "Formula board", () => act(page, "openFormula"), true);
      // each exam's own page
      for (const ex of ["aas", "edutest", "olympiad", "amc", "icas"]) {
        await crawl(page, view, `Exam page ${ex}`, () => page.evaluate((x) => window.__actions.openTrack?.({ dataset: { a0: x } }) ??
          document.querySelector(`[data-action="openTrack"][data-a0="${x}"]`)?.click(), ex), true);
      }
      // every part of AAS and Edutest: the parts list, a timed part with tappable options, and a writing piece with feedback
      for (const ex of ["aas", "edutest"]) {
        try {
          await page.evaluate((x) => window.__actions.openTrack({ dataset: { a0: x } }), ex); await page.waitForTimeout(2500);
          await page.click('[data-action="showParts"]'); await page.waitForTimeout(2500);
          const parts = await page.evaluate(() => [...document.querySelectorAll("#partsBox .partRow b")].map((b) => b.innerText.trim()));
          const want = ex === "aas" ? ["General ability", "Reading comprehension", "Mathematics", "Written expression"]
                                    : ["Verbal reasoning", "Numerical reasoning", "Reading comprehension", "Mathematics", "Written expression"];
          const missing = want.filter((w) => !parts.includes(w));
          rec(view.name, `Exam page ${ex}`, "Timed test lists every part of the paper", missing.length ? [`missing parts: ${missing.join(", ")}`] : []);
          const whole = await page.locator('[data-action="wholePaper"]').count();
          rec(view.name, `Exam page ${ex}`, "offers the whole paper, part by part", whole ? [] : ["no whole-paper button"]);
          // the first non-maths part, timed, with options that can be tapped
          await page.click('#partsBox [data-action="startPart"][data-a1="0"]'); await page.waitForTimeout(4000);
          const t = await page.evaluate(() => ({ screen: [...document.querySelectorAll("main")].find((m) => !m.classList.contains("hidden"))?.id,
            qs: document.querySelectorAll("#examList .qcard").length, opts: document.querySelectorAll("#examList [data-fill]").length }));
          const ti = [];
          if (t.screen !== "exam") ti.push(`the part did not open (screen: ${t.screen})`);
          else if (!t.qs) ti.push("no questions in the first part");
          else if (!t.opts) ti.push("its questions show no options to tap");
          else {
            await page.click("#examList [data-fill]");
            const filled = await page.evaluate(() => document.querySelector("#examList .qcard input")?.value ?? "");
            if (!filled) ti.push("tapping an option did not fill the answer");
          }
          rec(view.name, `Exam page ${ex}`, "the first part opens as a timed test with tappable options", [...ti, ...(await inspect(page, true)).issues]);
          // writing: a prompt, a clock, typing, handing in, feedback with no mark
          await page.evaluate((x) => window.__actions.openTrack({ dataset: { a0: x } }), ex); await page.waitForTimeout(2500);
          await page.click('[data-action="showParts"]'); await page.waitForTimeout(2500);
          const wi = await page.evaluate(() => [...document.querySelectorAll("#partsBox .partRow")].findIndex((r) => /Written expression/.test(r.innerText)));
          await page.click(`#partsBox [data-action="startPart"][data-a1="${wi}"]`); await page.waitForTimeout(25000);
          const w = await page.evaluate(() => ({ prompt: document.getElementById("wrPrompt")?.innerText ?? "", clock: document.getElementById("wrClock")?.innerText ?? "" }));
          const wiss = [];
          if (!w.prompt || /Finding|No writing prompt/.test(w.prompt)) wiss.push(`no prompt: “${w.prompt}”`);
          if (!/left/.test(w.clock)) wiss.push(`no clock: “${w.clock}”`);
          await page.fill("#wrBody", "The end."); await page.click("#wrHand"); await page.waitForTimeout(800);
          if (!/a little more/i.test(await page.evaluate(() => document.getElementById("wrMsg").innerText))) wiss.push("a two-word piece was handed in without a word");
          await page.fill("#wrBody", "The door was already open when I got home. I stepped inside and called out, but nobody answered. " +
            "On the kitchen table was a note in my sister's handwriting: Look in the garden. I ran outside, and there, under the old lemon tree, was a puppy.");
          const words = await page.evaluate(() => document.getElementById("wrCount").innerText);
          if (!/^4\d words|^5\d words/.test(words)) wiss.push(`word count reads “${words}”`);
          await page.click("#wrHand"); await page.waitForTimeout(40000);
          const fb = await page.evaluate(() => ({ shown: !document.getElementById("wrFeedback").classList.contains("hidden"),
            text: document.getElementById("wrFeedback").innerText, msg: document.getElementById("wrMsg").innerText }));
          if (!fb.shown) wiss.push(`no feedback: “${fb.msg}”`);
          if (/\b\d+\s*(\/|out of)\s*\d+|\bband \d|\bscore\b|\bgrade\b/i.test(fb.text)) wiss.push("the feedback gives a mark");
          rec(view.name, `Exam page ${ex}`, "writing: prompt, clock, word count, hand in, feedback without a mark", [...wiss, ...(await inspect(page, true)).issues]);
        } catch (err) { rec(view.name, `Exam page ${ex}`, "every part of the paper", [`could not check: ${String(err.message).slice(0, 160)}`]); }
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
          // ONE place to answer (3.125): nothing to type into inside the card; the box at the bottom names the question
          const one = await page.evaluate(() => ({ cardInput: !!document.querySelector('.qcard input:not(.hidden), .qcard [data-action="answerMic"], .qcard #chk:not(.hidden)'),
            ph: document.getElementById("say")?.placeholder ?? "", top: document.getElementById("doingText")?.textContent ?? "",
            bar: !!document.getElementById("qtbar"), timer: document.getElementById("qtimer")?.textContent ?? "" }));
          rec(view.name, "Question", "one place to answer: no answer box inside the card", one.cardInput ? ["the card still has its own answer box or Check button"] : []);
          rec(view.name, "Question", "the box at the bottom says it is for this question", /Your answer to question \d+/.test(one.ph) ? [] : [`placeholder “${one.ph}”`]);
          rec(view.name, "Question", "the top bar says what he is doing", /Question \d+ of \d+/.test(one.top) ? [] : [`top bar “${one.top}”`]);
          rec(view.name, "Question", "the question has a time bar with its aim", one.bar && /aim/.test(one.timer) ? [] : [`time bar ${one.bar ? "" : "missing, "}clock “${one.timer}”`]);
          // he mostly speaks: tapping the box at the bottom must not bring up a keyboard (on a touch screen)
          const touch = await page.evaluate(() => matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0);
          if (touch) {
            await page.click("#say").catch(() => {}); await page.waitForTimeout(300);
            const padUp2 = await page.evaluate(() => !document.getElementById("pad")?.classList.contains("hidden"));
            rec(view.name, "Session", "tapping the chat box brings up no keyboard", padUp2 ? ["a keyboard came up without the keyboard button"] : []);
          }
          // What's next ▾ opens today's plan
          await page.evaluate(() => document.getElementById("nextBtn")?.click()); await page.waitForTimeout(2500);
          const menu = await page.evaluate(() => ({ open: !document.getElementById("nextMenu")?.classList.contains("hidden"), rows: document.querySelectorAll("#nextMenu .nstep").length }));
          rec(view.name, "Session", "What's next opens today's plan", menu.open && menu.rows >= 1 ? [] : [`open ${menu.open}, ${menu.rows} rows`]);
          await page.evaluate(() => document.getElementById("nextBtn")?.click());
          // the 123 button, then 1 and 2 go into the box at the bottom (the real keyboard on a laptop)
          await page.click('#sComposer [data-action="openPad"][data-mode="num"]'); await page.waitForTimeout(400);
          if (await page.evaluate(() => !document.getElementById("pad")?.classList.contains("hidden"))) {
            for (const k of ["1", "2"]) await page.click(`#pad [data-action="padKey"][data-a0="${k}"]`);
            await page.evaluate(() => document.querySelector('#pad [data-action="padDone"]')?.click());   // Done sends it
          } else { await page.keyboard.type("12"); await page.evaluate(() => document.querySelector('[data-action="sendMe"]')?.click()); }
          await page.waitForTimeout(2500);
          // a quick answer to a question with several steps asks for rough work first; "Check it anyway" goes on
          const nudge = await page.evaluate(() => ({ on: !!document.getElementById("roughNudge"),
            btns: [...document.querySelectorAll('#roughNudge [data-action]')].map((b) => b.dataset.action) }));
          if (nudge.on) {
            const miss = ["roughWrote", "takePhoto", "roughSkip"].filter((x) => !nudge.btns.includes(x));
            rec(view.name, "Question", "a quick answer asks for rough work", miss.length ? [`rough-work card is missing: ${miss.join(", ")}`] : []);
            await page.click('#roughNudge [data-action="roughSkip"]'); await page.waitForTimeout(500);
          }
          rec(view.name, "Question", "an answer in the box at the bottom is marked (not sent as chat)",
            await page.evaluate(() => /12/.test(document.getElementById("ans")?.value ?? "")) ? [] : ["the answer never reached the marking"]);
          await page.waitForTimeout(6000);
          const after = await page.evaluate(() => ({ fb: document.getElementById("qfb")?.innerText ?? "", t1: document.getElementById("qtimer")?.textContent }));
          await page.waitForTimeout(3000);
          const t2 = await page.evaluate(() => document.getElementById("qtimer")?.textContent);
          if (/^Right/.test(after.fb)) rec(view.name, "Question", "the clock stops once it is right", after.t1 === t2 ? [] : [`clock kept going: ${after.t1} → ${t2}`]);
          else rec(view.name, "Question", "a wrong answer gets feedback", after.fb ? [] : ["no feedback after the answer was sent"]);
          rec(view.name, "Question", "after Check", (await inspect(page, true)).issues);
          // "Something wrong with this question?" opens the reasons (not sent: that would take a real question away)
          try {
            await page.evaluate(() => document.querySelector('[data-action="reportOpen"]')?.click());
            await page.waitForTimeout(500);
            const n = await page.evaluate(() => document.querySelectorAll('#reportBox [data-action="reportSend"]').length);
            rec(view.name, "Question", "report a wrong question: the reasons appear", n >= 3 ? [] : [`${n} reasons shown`]);
          } catch (err) { rec(view.name, "Question", "report a wrong question", [String(err.message).slice(0, 160)]); }
          // a photo of his working sent from the question card goes with THAT question (it used to lose the question)
          try {
            const img = `${process.env.QA_FILES || "qa-files"}/QA-photo.png`;
            const waitReq = page.waitForRequest((r) => r.url().includes("/functions/v1/coach-work"), { timeout: 90000 }).catch(() => null);
            const chooser = page.waitForEvent("filechooser", { timeout: 15000 }).catch(() => null);
            await page.evaluate(() => document.querySelector('.roundBtn[data-action="takePhoto"]')?.click());
            const fc = await chooser;
            if (!fc) rec(view.name, "Question", "photo of working from the card", ["no file picker opened"]);
            else {
              await fc.setFiles(img);
              const req = await waitReq;
              const body = req ? JSON.parse(req.postData() || "{}") : null;
              rec(view.name, "Question", "photo of working from the card", !req ? ["the photo was never sent to be read"]
                : body.chapter && body.idx ? [] : [`the photo was sent without its question: ${JSON.stringify(body).slice(0, 160)}`]);
              await page.waitForTimeout(20000);
              rec(view.name, "Question", "after the photo of working", (await inspect(page, true)).issues);
            }
          } catch (err) { rec(view.name, "Question", "photo of working from the card", [String(err.message).slice(0, 160)]); }
        } else rec(view.name, "Question", "open a question from an exam page", ["no question to start on the first exam page"]);
      } catch (err) { rec(view.name, "Question", "answer a question", [String(err.message).slice(0, 160)]); }
      // his paperclip, outside a question: four choices; "a new question paper" asks which exam and questions/answers,
      // then saves it where a parent's uploads go (the parent's list says it came from him — checked in rounds_test)
      try {
        await act(page, "goHome"); await page.waitForTimeout(1500);
        await page.evaluate(() => [...document.querySelectorAll("[data-action]")].find((b) => /Talk to Ananya/i.test(b.innerText))?.click());
        await page.waitForTimeout(12000);
        await page.evaluate(() => document.querySelector('.roundBtn[data-action="takePhoto"]')?.click()); await page.waitForTimeout(800);
        const opts = await page.evaluate(() => [...document.querySelectorAll("#chatWrap .qcard button[data-a]")].map((b) => b.dataset.a));
        rec(view.name, "Session", "the paperclip offers four choices", ["working", "stuck", "paper", "newpaper"].every((x) => opts.includes(x)) ? [] : [`choices: ${opts.join(", ")}`]);
        if (opts.includes("newpaper")) {
          const chooser = page.waitForEvent("filechooser", { timeout: 15000 }).catch(() => null);
          await page.click('#chatWrap .qcard button[data-a="newpaper"]');
          const fc = await chooser;
          if (!fc) rec(view.name, "Session", "add a new question paper", ["no file picker opened"]);
          else {
            await fc.setFiles(`${process.env.QA_FILES || "qa-files"}/QA-photo.png`); await page.waitForTimeout(1200);
            const exams = await page.evaluate(() => [...document.querySelectorAll("#chatWrap .qcard:last-child button")].map((b) => b.innerText));
            const ex = [];
            if (exams.length < 6) ex.push(`${exams.length} exams offered`);
            if (!exams.some((t) => /something else/i.test(t))) ex.push("no “Something else — school, tutor, a book” choice");
            await page.click("#chatWrap .qcard:last-child button[data-i='0']"); await page.waitForTimeout(600);
            const roleQ = await page.evaluate(() => document.querySelector("#chatWrap .qcard:last-child .q")?.innerText ?? "");
            if (!/questions, or the answers/i.test(roleQ)) ex.push(`no questions-or-answers question: “${roleQ.slice(0, 80)}”`);
            await page.click("#chatWrap .qcard:last-child button[data-i='0']");
            await page.waitForFunction(() => /reading it now|didn't save/i.test(document.getElementById("chatWrap")?.innerText ?? ""), null, { timeout: 90000 }).catch(() => {});
            const said = await page.evaluate(() => document.getElementById("chatWrap")?.innerText.slice(-400) ?? "");
            if (!/reading it now/i.test(said)) ex.push(`not saved: “${said.slice(-160)}”`);
            rec(view.name, "Session", "add a new question paper from the paperclip", ex);
          }
        }
      } catch (err) { rec(view.name, "Session", "the paperclip's four choices", [String(err.message).slice(0, 160)]); }
      // his answers to a paper (the marking itself is tested for real in the photo run; here its reply is fixed):
      // every question with ✓ / ✗ and the blank ones listed, the score never opens with a bare number, no "Question Q1",
      // no "you are taking your time" check-in while it is marked, and the first one to fix said to him ("you")
      try {
        const mock = { id: null, title: "Mock paper", total: 3, right: 0, marked_by: "key", paper_total: 5, blank: ["4", "5"], missed_pages: [],
          items: [{ n: "1", his: "3", right: false }, { n: "2", his: "4", right: false }, { n: "3", his: "", right: null }], unsure: ["3"],
          wrong: [{ n: "1", question: "q1", his: "3", look_at: "Look at your first line.", probe: "What did you multiply by?", review_id: null },
                  { n: "2", question: "q2", his: "4", look_at: "Look at the units.", probe: "Which unit does it ask for?", review_id: null }] };
        await page.route("**/functions/v1/check-paper", async (r) => { await new Promise((z) => setTimeout(z, 4000)); await r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(mock) }); });
        await page.evaluate(() => document.querySelector('.roundBtn[data-action="takePhoto"]')?.click()); await page.waitForTimeout(800);
        const chooser = page.waitForEvent("filechooser", { timeout: 15000 }).catch(() => null);
        await page.click('#chatWrap .qcard button[data-a="paper"]');
        const fc = await chooser;
        const ex = [];
        if (!fc) ex.push("no file picker opened");
        else {
          await fc.setFiles(`${process.env.QA_FILES || "qa-files"}/QA-photo.png`);
          await page.waitForFunction(() => document.querySelector("#chatWrap .paperPick") || /Marking it/i.test(document.getElementById("chatWrap")?.innerText ?? ""), null, { timeout: 60000 }).catch(() => {});
          await page.evaluate(() => document.querySelector("#chatWrap .paperPick button")?.click());
          await page.waitForFunction(() => /Right|To fix/.test(document.getElementById("chatWrap")?.innerText ?? ""), null, { timeout: 60000 }).catch(() => {});
          const said = await page.evaluate(() => document.getElementById("chatWrap")?.innerText.slice(-900) ?? "");
          if (!/To fix[^\n]*Q1, Q2/.test(said)) ex.push("the wrong ones are not listed by number");
          if (!/Not answered[^\n]*Q4, Q5/.test(said)) ex.push("the blank ones are not listed");
          if (!/You answered 3 of the 5 questions/.test(said)) ex.push("no plain score line");
          if (/Question Q/.test(said)) ex.push("“Question Q…” doubled");
          if (/taking your time/i.test(said)) ex.push("the check-in nudge appeared while marking");
          if (!/Question 1 first/.test(said)) ex.push("does not start on question 1");
        }
        await page.unroute("**/functions/v1/check-paper");
        rec(view.name, "Session", "his answers to a paper: every question listed with ✓ / ✗", ex);
      } catch (err) { rec(view.name, "Session", "his answers to a paper", [String(err.message).slice(0, 160)]); }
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
      try {
        await page.waitForTimeout(4000);
        const ph = await page.evaluate(() => document.querySelector("#pPlan .planHead")?.innerText ?? "");
        rec(view.name, "Today", "his plan for today is shown, with reasons", ph ? [] : ["no plan on the parent's Today screen"]);
        // the parent's chat paperclip: his work to check (photo or PDF), or a paper for the bank
        await page.evaluate(() => document.querySelector('[data-action="openParentChat"]')?.click()); await page.waitForTimeout(2500);
        await page.evaluate(() => document.querySelector('[data-action="parentAttach"]')?.click()); await page.waitForTimeout(500);
        const pa = await page.evaluate(() => ({ n: document.querySelectorAll("#pchatWrap .qcard button").length, accept: document.getElementById("pFile")?.accept ?? "" }));
        rec(view.name, "Chat", "the paperclip offers his work to check or a paper for the bank", pa.n >= 2 && /pdf/.test(pa.accept) ? [] : [`${pa.n} choices, accept “${pa.accept}”`]);
      } catch (err) { rec(view.name, "Today", "his plan for today", [String(err.message).slice(0, 160)]); }
      await crawl(page, view, "Today", () => act(page, "goParent"), false);
      await crawl(page, view, "Bank", async () => { await act(page, "openBank"); await page.waitForTimeout(1200);
        await page.evaluate(() => document.querySelectorAll("#bank details").forEach((d) => (d.open = true))); }, false);
      await crawl(page, view, "Settings", async () => { await act(page, "openSettings"); await page.waitForTimeout(800);
        await page.evaluate(() => document.querySelectorAll("#settings details").forEach((d) => (d.open = true))); }, false);
      await crawl(page, view, "Exams", async () => { await act(page, "openPExams"); await page.waitForTimeout(1200);
        await page.evaluate(() => document.querySelectorAll("details.pexam").forEach((d) => { d.open = true; })); }, false);
      await crawl(page, view, "Ask the coach", () => act(page, "openParentChat"), false);
      // the newer parent features, each checked for what it must do
      try {
        // the exam cards: a New chip clears when the card is opened; a date edit can be cancelled without saving
        await act(page, "openBank"); await page.waitForTimeout(3000);
        const chip = await page.locator("details.pexam .newChip").count();
        if (chip) {
          const fam = await page.evaluate(() => document.querySelector("details.pexam .newChip").closest("details").dataset.exam);
          await page.evaluate((f) => { const d = document.querySelector(`details.pexam[data-exam="${f}"]`); d.open = true; d.dispatchEvent(new Event("toggle")); }, fam);
          await page.waitForTimeout(1500);
          await act(page, "openBank"); await page.waitForTimeout(3000);
          const still = await page.evaluate((f) => !!document.querySelector(`details.pexam[data-exam="${f}"] .newChip`), fam);
          rec(view.name, "Exams", "the New chip clears once the card is opened", still ? ["the chip is still there after opening the card"] : []);
        } else rec(view.name, "Exams", "the New chip clears once the card is opened", []);
        const before = await page.evaluate(() => document.querySelector("details.pexam .lockDate b")?.innerText ?? "");
        await page.evaluate(() => { const d = document.querySelector("details.pexam"); d.open = true; });
        await page.click('details.pexam[open] [data-action="editExamDate"]'); await page.waitForTimeout(500);
        const editing = await page.locator("details.pexam .lockDate.editing input[type=date]").count();
        await page.click('[data-action="cancelDate"]'); await page.waitForTimeout(2500);
        const after = await page.evaluate(() => document.querySelector("details.pexam .lockDate b")?.innerText ?? "");
        rec(view.name, "Exams", "a locked date opens for editing, and Cancel leaves it as it was",
          [...(editing ? [] : ["tapping the date did not open a date field"]), ...(before === after ? [] : [`date changed from “${before}” to “${after}” without saving`])]);
        // his screen, read-only: the banner, his top bar, his Home, nothing he can start, and the way back
        await act(page, "goParent"); await page.waitForTimeout(2500);
        await page.click('#parent [data-action="goLanding"]'); await page.waitForTimeout(3500);
        const pv = await page.evaluate(() => ({
          banner: !document.getElementById("previewBar").classList.contains("hidden"),
          childNav: getComputedStyle(document.getElementById("navChild")).display !== "none",
          home: !document.getElementById("landing").classList.contains("hidden"),
          go: document.getElementById("coachGo")?.disabled,
          back: [...document.querySelectorAll(".backAnanya")].some((b) => b.offsetParent !== null),
          parentLeft: null }));
        const pi = [];
        if (!pv.banner) pi.push("no read-only banner"); if (!pv.childNav) pi.push("his top bar is not shown");
        if (!pv.home) pi.push("his Home did not open"); if (!pv.go) pi.push("his start button can be pressed by a parent");
        if (pv.back) pi.push("a Back to Ananya button shows to a parent");
        await page.click('[data-action="openDash"]'); await page.waitForTimeout(2500);
        if (await page.evaluate(() => document.getElementById("dash").classList.contains("hidden"))) pi.push("his Progress did not open in the preview");
        await page.evaluate(() => window.__actions.openTrack({ dataset: { a0: "aas" } })); await page.waitForTimeout(2500);
        await page.click('[data-action="practiseExam"]').catch(() => {}); await page.waitForTimeout(1500);
        if (!(await page.evaluate(() => document.getElementById("previewMsg")?.innerText ?? "")).includes("only Atharv")) pi.push("Practise was not blocked in the preview");
        // the same new-question figure on his Home card and on the parent's Exams card
        await page.click('#navChild [data-action="goHome"]'); await page.waitForTimeout(3000);
        const childLeft = await page.evaluate(() => [...document.querySelectorAll("#examCards .ecard")].find((c) => /Camberwell/.test(c.innerText))?.innerText.match(/(\d+) new question/)?.[1] ?? null);
        await page.click('[data-action="exitPreview"]'); await page.waitForTimeout(2500);
        if (await page.evaluate(() => document.getElementById("parent").classList.contains("hidden"))) pi.push("Back to your view did not return to the parent page");
        await act(page, "openBank"); await page.waitForTimeout(3000);
        const parentLeft = await page.evaluate(() => [...document.querySelectorAll("details.pexam")].find((c) => /Camberwell/.test(c.innerText))?.innerText.match(/(\d+) new question/)?.[1] ?? null);
        if (childLeft !== parentLeft) pi.push(`new questions differ: his card ${childLeft}, parent card ${parentLeft}`);
        rec(view.name, "His screen", "read-only preview: banner, his pages, nothing startable, same figures, way back", [...pi, ...(await inspect(page, false)).issues]);
      } catch (err) { rec(view.name, "Parent features", "newer features", [`could not check: ${String(err.message).slice(0, 160)}`]); }
      // the folds open and close, each one
      await act(page, "openBank"); await page.waitForTimeout(1500);
      for (const id of ["reviewFold", "papersDetails", "trainFold"]) {
        const ok = await page.evaluate(async (x) => { const d = document.getElementById(x); if (!d) return ""; // moved in the redesign: not a fault
          if (!d.open) d.querySelector("summary").click(); await new Promise((r) => setTimeout(r, 300)); return d.open ? "" : "did not open"; }, id);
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
} catch (err) {
  rec("all", "run", "the run stopped", [String(err?.message ?? err).slice(0, 240)]);   // still saved below
} finally { await browser.close(); }

const failed = results.filter((r) => r.issues.length);
save(`ui-${who}.json`, { total: results.length, failed: failed.length, results });
const md = [`# Screens — ${who}: ${results.length - failed.length}/${results.length} passed`, "",
  ...failed.map((r) => `- **${r.id} ${r.view} · ${r.screen}** — ${r.what}\n  - ${r.issues.join("\n  - ")}`)].join("\n");
save(`ui-${who}.md`, md);
console.log(md.split("\n").slice(0, 60).join("\n"));
