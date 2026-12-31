import * as data from "./data.js?v=3.126.55";

const createClient = window.supabase?.createClient;
if (!createClient) {
  document.getElementById("err").textContent =
    "The app could not load its database library. Check the connection and reload.";
}

/* the phone keyboard changes the visible height: follow it, never fight it */
(function trackViewport() {
  const set = () => {
    const h = window.visualViewport?.height ?? window.innerHeight;
    document.documentElement.style.setProperty("--vh", (h / 100) + "px");
    const top = document.querySelector(".top") || document.querySelector("header");
    document.documentElement.style.setProperty("--hdr", (top?.offsetHeight ?? 62) + "px");
    const box = document.getElementById("chatWrap") || document.getElementById("pchatWrap");
    if (box) box.scrollTop = box.scrollHeight;
  };
  set();
  window.addEventListener("resize", set);
  window.visualViewport?.addEventListener("resize", set);
  window.visualViewport?.addEventListener("scroll", set);
})();

/* exam dates are the parent's: each school sets its own, so no AI ever changes one. (This used to ask an AI,
   from memory and without reading any page, on every login — it put back dates a parent had just corrected.
   The format of each exam is read from the real official pages by learn-exams instead.) */
async function checkExamDates() {
  try { await paintDateBanner(); } catch (_) {}
}

/* the one "needs attention" strip, at the top of every screen (no emails — the app says it itself).
   Parent: questions waiting for review, a pause, and this month's AI spend when it matters.
   Child: only the reminder to ask a parent to check the waiting questions. Never money. */
async function paintWalletBanner() {
  const el = $("walletBanner");
  if (!el) return;
  try {
    const { data: a } = await sb.rpc("attention");
    if (!a) { el.className = "hidden"; return; }
    const n = Number(a.review_waiting ?? 0);
    const qs = `${n} question${n === 1 ? "" : "s"}`;
    const parts = [];
    let button = "";
    if (a.parent) {
      if (a.paused) {
        parts.push(`<b>Ananya is paused</b> — ${esc(a.paused_reason || "the AI limit is reached")}.`);
        button = `<button class="mini" data-action="walletRefilled">Try again now</button>`;
      }
      void qs;   // questions waiting for review are on Today's "Needs you" card — not repeated in this strip (audit 23 Dec)
      const changed = a.exam_changes ?? [];
      if (changed.length) {
        parts.push(`<b>${esc(changed.join(", "))}</b>: the official site changed — have a look.`);
        if (!button) button = `<button class="mini" data-action="openFormats">See the change</button>`;
      }
      const spent = Number(a.month_spent_inr ?? 0), cap = Number(a.month_cap_inr ?? 1000);
      if (cap && spent >= 0.8 * cap) parts.push(`AI this month: ₹${spent} of ₹${cap}.`);
      if (a.balance_entered && a.low) parts.push(`Sarvam balance is low — about ₹${Math.round(a.estimated_left_inr)} left.`);
    } else {
      // never an amount: only that the credit is used up, and who can fix it (24 Dec)
      if (a.ai_out) parts.push(`<b>Ananya's AI credit has run out.</b> Please tell Mum or Dad to top it up — then she can talk again.`);
      if (n) parts.push(`Tell Mum or Dad: <b>${qs}</b> in Quest ${n === 1 ? "is" : "are"} waiting for them to check.`);
    }
    if (!parts.length) { el.className = "hidden"; return; }
    el.className = "";
    el.innerHTML = `<span>${parts.join(" ")}</span>${button}`;
  } catch (e) { console.error("attention check failed:", e); }
}

/* tell her what is hard: one line and one exam, then she teaches, writes and tests it */
async function renderHard() {
  const box = $("hardBox");
  if (!box) return;
  const { data } = await sb.rpc("hard_list", { p_limit: 10 });
  const rows = data ?? [];
  box.innerHTML = `
    <div class="bar" style="gap:8px;flex-wrap:wrap;margin-bottom:8px">
      <select id="hardExam" style="font:inherit;padding:8px;border:1px solid var(--line);border-radius:10px">
        <option value="">which exam…</option>
        <option value="olympiad">Olympiad</option><option value="amc">AMC</option>
        <option value="edutest">Edutest</option><option value="aas">AAS</option><option value="icas">ICAS</option>
      </select>
      <input id="hardWords" placeholder="what kind of question is hard — for example: comparing two fractions"
             style="flex:1;min-width:220px;font:inherit;padding:8px;border:1px solid var(--line);border-radius:10px">
      <button class="mini" data-action="noteDifficulty">Tell her</button>
    </div>
    ${rows.length ? rows.map((r) => `<div style="padding:6px 0;border-bottom:1px solid var(--line)">
      <div class="chipRow">
        <span class="chip blue"><b>${esc(r.exam ?? "no exam")}</b></span>
        <span class="chip ${r.taught ? "green" : "amber"}">${r.taught ? "taught" : "not taught yet"}</span>
        <span class="chip ${r.questions_written ? "green" : "grey"}"><b>${r.questions_written ?? 0}</b> written</span>
        <span class="chip ${r.tested_in_mock ? "green" : "grey"}">${r.tested_in_mock ? "in a mock" : "not tested"}</span>
        <span class="sub">said by ${esc(r.said_by)}</span>
      </div>
      <div class="sub" style="margin-top:4px">“${esc(r.words)}”</div>
    </div>`).join("") : `<div class="sub">Nothing yet. Tell her what is hard and she will teach it, write it, then test it.</div>`}`;
}

/* the parent's review list: every question that is not ready, with its options, the stored answer and the
   reason — and three ways out: use it, ask Ananya to fix it, or drop it */
async function renderAmbiguous() {
  const box = $("ambiguousBox");
  if (!box) return;
  const { data, error } = await sb.rpc("ambiguous_questions", { p_limit: 200 });
  if (error) { box.innerHTML = `<div class="sub">Could not load them: ${esc(error.message)}</div>`; return; }
  const rows = data ?? [];
  const badge = $("reviewCount");
  if (badge) { badge.textContent = rows.length ? String(rows.length) : ""; badge.style.display = rows.length ? "" : "none"; }
  if (!rows.length) {
    box.innerHTML = `${illo("done")}<div class="sub" style="text-align:center">Nothing is waiting for you. Every question in the bank is ready.</div>`;
    return;
  }
  box.innerHTML = rows.map((r) => {
      const opts = Array.isArray(r.options) && r.options.length
        ? `<div class="sub" style="margin-top:4px">${r.options.map((o) => esc(String(o))).join(" · ")}</div>` : "";
      const ans = r.answer_key ? `<span>Stored answer: <b>${esc(String(r.answer_key))}</b></span>`
                               : `<span>No stored answer — you would mark it</span>`;
      return `
      <div class="reviewRow" data-ch="${r.chapter}" data-idx="${r.idx}">
        <div style="font-size:15px;line-height:1.5;white-space:pre-wrap">${promptHtml(r.prompt)}</div>
        ${r.has_figure ? `<div class="diagram reviewFig" id="revFig-${r.chapter}-${r.idx}"></div>` : ""}
        ${opts}
        <div class="sub" style="margin-top:6px">${ans}${r.has_figure ? " · has a figure" : ""}</div>
        <div class="sub" style="margin-top:2px">Why it is waiting: ${esc(String(r.why).slice(0, 200))}</div>
        <div class="sub" style="opacity:.7">${esc(r.exam)} · ${esc(r.strand)} · from ${esc(r.source_ref)}</div>
        <div class="bar" style="margin-top:8px;gap:8px">
          <button class="mini" data-action="approveAmbiguous" data-a0="${r.chapter}" data-a1="${r.idx}">Looks right — use it</button>
          <button class="ghost small" data-action="fixAmbiguous" data-a0="${r.chapter}" data-a1="${r.idx}">Ask Ananya to fix it</button>
          <button class="ghost small" data-action="editAmbiguous" data-a0="${r.chapter}" data-a1="${r.idx}">Edit it myself</button>
          <button class="ghost small dangerText" data-action="dropAmbiguous" data-a0="${r.chapter}" data-a1="${r.idx}">Drop it</button>
        </div>
        <div class="reviewMsg sub" style="margin-top:6px"></div>
        <div class="reviewEdit"></div>
      </div>`;
    }).join("");
  S.reviewRows = Object.fromEntries(rows.map((r) => [`${r.chapter}:${r.idx}`, r]));
  // the question's own picture, so the decision is made looking at what he would see
  rows.filter((r) => r.has_figure).forEach(async (r) => {
    const box = document.getElementById(`revFig-${r.chapter}-${r.idx}`);
    if (!box) return;
    const { data: q } = await sb.from("problems").select("diagram_svg, diagram_url").eq("chapter", r.chapter).eq("idx", r.idx).maybeSingle();
    if (q?.diagram_svg) box.innerHTML = q.diagram_svg;
    else if (q?.diagram_url) box.innerHTML = `<img src="${esc(q.diagram_url)}" alt="the picture for this question">`;
    else if (!(await pageCrop(r.chapter, r.idx, box.id))) box.remove();
  });
}

/* the powers he has earned, named from the epics, and the next one within reach */
function paintPowers() {
  const box = $("powerBar");
  if (!box) return;
  const a = S.TR?.attempts ?? {};
  const acc = Number(a.accuracy_7 ?? 0), done = Number(a.last_7 ?? 0), streak = Number(S.TR?.student?.streak ?? 0);
  const powers = [
    { name: "Vajra", epic: "Indra's thunderbolt", got: acc >= 80 && done >= 20, hint: "80% right over 20 questions" },
    { name: "Gandiva", epic: "Arjuna's bow", got: acc >= 90 && done >= 30, hint: "90% right over 30 questions" },
    { name: "Hanuman's leap", epic: "the leap to Lanka", got: streak >= 7, hint: "seven days in a row" },
    { name: "Ekalavya", epic: "focus without help", got: Number(a.solo ?? 0) >= 10, hint: "ten questions finished alone" },
  ];
  const earned = powers.filter((p) => p.got);
  const next = powers.find((p) => !p.got);
  box.innerHTML = `<div class="chipRow">
    ${earned.length
      ? earned.map((p) => `<span class="chip green" title="${esc(p.epic)}"><b>${esc(p.name)}</b></span>`).join("")
      : `<span class="chip grey" title="Earned by doing the work, not by asking">no powers yet</span>`}
    ${next ? `<span class="chip amber" title="${esc(next.epic)} — ${esc(next.hint)}"><b>${esc(next.name)}</b> next</span>` : ""}
  </div>`;
}

/* what the scan is doing right now, at the top of the screen for both of them */
let scanTimer = null;
async function paintScanBanner() {
  const el = $("scanBanner");
  if (!el) return;
  if (!S.isParent) { el.className = "hidden"; return; }
  try {
    const { data: papers } = await sb.rpc("papers_to_read");
    const rows = papers ?? [];

    // a paper still being read comes first: it is the thing a parent is waiting on
    const reading = rows.filter((x) => (x.pages_total ?? 0) > 0 && (x.pages_done ?? 0) < (x.pages_total ?? 0));

    if (reading.length) {
      const one = reading[0];
      const total = one.pages_total ?? 0, done = one.pages_done ?? 0;
      const ticks = Array.from({ length: total }, (_, i) =>
        `<i class="${i < done ? "on" : i === done ? "now" : ""}"></i>`).join("");
      el.className = "";
      const waiting = total - done;
      el.innerHTML = `<div class="scanBar">
        <span class="fileDot reading"></span>
        <span class="scanState">Reading</span>
        <span class="scanName">${esc(one.title)}</span>
        <span class="filePages">${done} of ${total} pages</span>
        <span class="scanFacts">${waiting} to go · ${one.questions ?? 0} questions${one.diagrams ? ` · ${one.diagrams} figures` : ""}</span>
      </div>
      <div class="ticks" style="margin-top:8px">${ticks}</div>`;
      clearTimeout(scanTimer);
      scanTimer = setTimeout(paintScanBanner, 5000);
      return;
    }

    if (rows.length) {
      const q = rows.reduce((a, x) => a + Number(x.questions ?? 0), 0);
      el.className = "";
      el.innerHTML = `<div class="scanBar">
        <span class="fileDot read"></span>
        <span class="scanState">Read</span>
        <span class="scanName">${rows.length} file${rows.length === 1 ? "" : "s"}</span>
        <span class="scanFacts">${q} questions in the bank</span>
        <button class="link" data-action="dismissScanBanner">OK</button>
      </div>`;
      return;
    }

    const { data: counts } = await sb.rpc("question_status_counts");
    const c = counts ?? {};
    const toCheck = Number(c.draft ?? 0), unverified = Number(c.provisional ?? 0);
    const verified = Number(c.cleared ?? 0), held = Number(c.failed ?? 0);
    if (toCheck === 0 && unverified === 0 && verified > 0) {
      el.className = "";
      el.innerHTML = `<div class="scanBar"><span class="fileDot read"></span>
        <span class="scanState">Checked</span>
        <span class="scanName">nothing waiting</span>
        <span class="scanFacts">${verified} verified${held ? ` · ${held} held back` : ""}</span></div>`;
      return;
    }
    el.className = "";
    el.innerHTML = `<div class="scanBar"><span class="fileDot ${toCheck ? "reading" : "read"}"></span>
      <span class="scanState">${toCheck ? "Checking" : "Idle"}</span>
      <span class="scanName">${toCheck ? toCheck + " questions to check" : "everything read"}</span>
      <span class="scanFacts">${verified} verified · ${unverified} unchecked${held ? ` · ${held} held` : ""}</span></div>`;
  } catch (_) {
    el.className = "hidden";
  }
}

/* a background run that failed must be visible, not buried in Help */
async function paintJobBanner() {
  try {
    const { data } = await sb.rpc("recent_jobs", { p_limit: 1 });
    const j = data?.[0];
    const el = $("dateBanner");
    if (!j || j.status !== "failed" || !el) return;
    el.className = "";
    el.innerHTML = `<span><b>A background run failed</b> — ${esc(String(j.kind).replace("train:", ""))}:
      ${esc(String(j.error ?? "no reason given").slice(0, 140))}. Open Help to see it and run it again.</span>
      <button class="mini" data-action="dismissJobBanner">Got it</button>`;
  } catch (_) {}
}

async function paintDateBanner() {
  const box = $("dateBanner");
  if (!box) return;
  const { data } = await sb.rpc("pending_alerts");
  const rows = data ?? [];
  if (!rows.length) { box.classList.add("hidden"); return; }

  const KIND = { date: "Date", format: "Format", timing: "Timing", topics: "Topics", news: "News" };
  const one = (a) => `<b>${esc(KIND[a.kind] ?? a.kind)}</b> · ${esc(a.exam ?? "")}: ${esc(a.summary)}
    ${a.source ? `<span class="sub" style="opacity:.75"> — ${esc(String(a.source).replace(/^https?:\/\//, "").slice(0, 48))}</span>` : ""}`;

  box.classList.remove("hidden");
  box.innerHTML = `<span>An update about these exams, from the providers' own pages. Confirm anything that matters with the school.</span>
    <ul>${rows.map((a) => `<li>${one(a)}</li>`).join("")}</ul>
    <button class="dBtn" data-action="dismissDateBanner">Got it</button>`;
}

async function dismissDateBanner() {
  $("dateBanner")?.classList.add("hidden");
  try { await sb.rpc("dismiss_alerts"); await sb.rpc("dismiss_date_changes"); } catch (_) {}
}

window.addEventListener("error", (e) => {
  const box = document.getElementById("err");
  if (box && !box.textContent) box.textContent = "Something broke: " + (e.message || "unknown error");
});
window.addEventListener("unhandledrejection", (e) => {
  const box = document.getElementById("err");
  if (box && !box.textContent) box.textContent = "Something broke: " + (e.reason?.message || e.reason || "unknown");
});

const REMEMBER_KEY = "quest.remember";
const LAST_KEY = "quest.lastUser";        // email or short name, filled in for him
const NAMES_KEY = "quest.names";          // { shortname: email } for this device

function readNames() {
  try { return JSON.parse(localStorage.getItem(NAMES_KEY) || "{}"); } catch (_) { return {}; }
}

function rememberUser(typed) {
  try {
    const whole = String(typed ?? "").trim();
    if (!whole) return;
    localStorage.setItem(LAST_KEY, whole);          // exactly what he typed
    const names = readNames();
    const short = whole.split("@")[0].split(".")[0].toLowerCase();
    if (short && !names[short]) { names[short] = whole; localStorage.setItem(NAMES_KEY, JSON.stringify(names)); }
  } catch (_) {}
}

const remember = localStorage.getItem(REMEMBER_KEY) !== "0";
const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: remember, autoRefreshToken: remember, detectSessionInUrl: true },
});
data.setClient(sb);
window.data = data;
const $ = (id) => document.getElementById(id);

/* ---------------------------------------------------------------------------
   Actions: markup names an action, this table says what it does.
   No inline handlers, no functions on window for the markup to reach.
--------------------------------------------------------------------------- */
const ACTIONS = {};

export function registerActions(map) {
  Object.assign(ACTIONS, map);
}

window.__actions = ACTIONS;
document.addEventListener("input", (e) => { if (e.target?.id === "wrBody") countWords(); });
document.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || S.view !== "warmup") return;
  const it = S.wu?.items?.[S.wu.i];
  if (!it) return;
  e.preventDefault();
  const next = document.querySelector('#wuArea [data-action="warmupNext"]');
  if (next) return warmupNext();
  if (e.target?.id === "wuAns") return it.kind === "recall" ? warmupReveal() : warmupCheck();
});   // read-only view for the checks

/* his screen, seen by a parent: looking around is fine, doing his work is not */
const PREVIEW_OK = new Set(["goHome", "goLanding", "openDash", "openJournal", "openFormula", "printBoard", "openHelp", "openTrack",
  "showParts", "exitPreview", "toggleOpen", "openTab", "openTimetable", "runCoachPlan"]);
function runAction(el) {
  const name = el.dataset.action;
  if (!name) return;
  if (S.preview && !PREVIEW_OK.has(name)) {
    if ($("previewMsg")) $("previewMsg").textContent = "— only Atharv can do that, from his own login.";
    return;
  }
  const fn = ACTIONS[name];
  if (!fn) { console.warn("no action registered for", name); return; }
  // a button that fails must say so — a silent dead button is the worst kind of failure
  try { Promise.resolve(fn(el)).catch((e) => showFault(name, e)); } catch (e) { showFault(name, e); }
}

/* a small, plain notice at the top when something breaks, so nobody is left tapping a dead button */
function showFault(where, e) {
  const msg = String(e?.message ?? e ?? "unknown error").slice(0, 160);
  console.error("fault in", where, e);
  let box = document.getElementById("faultBar");
  if (!box) {
    box = document.createElement("div");
    box.id = "faultBar";
    box.setAttribute("role", "alert");
    box.style.cssText = "position:sticky;top:0;z-index:80;background:#F7E1DC;color:#7A2E21;padding:8px 16px;font-size:13.5px;border-bottom:1px solid #E9C3BA";
    document.body.prepend(box);
  }
  box.textContent = `That did not work (${where}): ${msg}. Try again, or tell a parent.`;
  clearTimeout(box._t);
  box._t = setTimeout(() => box.remove(), 15000);
}
window.addEventListener("unhandledrejection", (ev) => showFault("background", ev.reason));
window.addEventListener("error", (ev) => { if (ev?.error) showFault("page", ev.error); });

document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-action]");
  if (el) { e.preventDefault(); runAction(el); }
});

/* Quest illustrations — one flat line style everywhere (clean outlines, soft green, blue and terracotta).
   Original drawings, inline SVG, no files to load. illo(name) returns the markup. */
const I_INK = "#2F3B4C", GREEN = "#8DBA8A", GREEN_L = "#D7E8D3", BLUE = "#8EA8CC", BLUE_L = "#DDE6F2",
      TERRA = "#C96442", TERRA_L = "#F2D9CC", SAND = "#F3E7C9", PAPER = "#FFFFFF";
const IS = `stroke="${I_INK}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"`;

const ILLOS = {
  // a boy at a desk, an open book, a chart that climbs, and a small plant
  today: `
    <ellipse cx="160" cy="176" rx="140" ry="9" fill="#EEF0EA"/>
    <rect x="40" y="118" width="170" height="10" rx="3" fill="${SAND}" ${IS}/>
    <path d="M56 128v44M194 128v44" ${IS}/>
    <path d="M86 116l26-10 26 10v4H86z" fill="${PAPER}" ${IS}/><path d="M112 106v14" ${IS}/>
    <path d="M92 112h12M120 112h12" stroke="${BLUE}" stroke-width="2" stroke-linecap="round"/>
    <circle cx="150" cy="58" r="13" fill="${TERRA_L}" ${IS}/>
    <path d="M138 52c3-9 18-11 24-2" fill="none" ${IS}/><path d="M137 53c4-2 8-3 14-2" fill="${I_INK}" ${IS}/>
    <path d="M150 71v4c-14 2-22 12-22 30v13h44v-13c0-18-8-28-22-30" fill="${BLUE_L}" ${IS}/>
    <path d="M132 96l-12 14M168 96l-8 14" ${IS}/><circle cx="146" cy="58" r="1.4" fill="${I_INK}"/><circle cx="155" cy="58" r="1.4" fill="${I_INK}"/>
    <path d="M147 64c2 1.5 4 1.5 6 0" fill="none" ${IS}/>
    <rect x="226" y="34" width="70" height="56" rx="6" fill="${PAPER}" ${IS}/>
    <path d="M236 80l14-14 10 8 20-22" fill="none" stroke="${GREEN}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M272 52h8v8" fill="none" stroke="${GREEN}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M250 150h26l-4 22h-18z" fill="${TERRA_L}" ${IS}/>
    <path d="M263 150c0-14 0-22 0-28M263 132c-10-2-14-10-12-16 8 0 12 8 12 16M263 126c8-3 12-10 10-16-8 1-10 9-10 16" fill="${GREEN_L}" ${IS}/>`,

  // a clipboard with three ticks and a sprig — everything done
  done: `
    <ellipse cx="160" cy="170" rx="90" ry="8" fill="#EEF0EA"/>
    <rect x="112" y="30" width="96" height="128" rx="8" fill="${PAPER}" ${IS}/>
    <rect x="138" y="22" width="44" height="16" rx="5" fill="${BLUE_L}" ${IS}/>
    ${[62, 92, 122].map((y) => `<path d="M126 ${y}l7 7 12-14" fill="none" stroke="${GREEN}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M156 ${y + 2}h38" stroke="#C9CFC6" stroke-width="2.2" stroke-linecap="round"/>`).join("")}
    <path d="M222 160c0-20 4-34 10-44M232 126c-10-6-10-16-6-22 8 4 10 12 6 22M228 142c10-4 16-12 14-20-8 2-12 10-14 20" fill="${GREEN_L}" ${IS}/>`,

  // a magnifying glass over a page with a question mark — something to look at
  review: `
    <ellipse cx="160" cy="172" rx="110" ry="8" fill="#EEF0EA"/>
    <path d="M98 30h84l24 24v108H98z" fill="${PAPER}" ${IS}/><path d="M182 30v24h24" fill="none" ${IS}/>
    <path d="M114 70h56M114 88h72M114 106h40" stroke="#C9CFC6" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="206" cy="112" r="30" fill="${BLUE_L}" fill-opacity=".7" ${IS}/>
    <path d="M228 134l26 26" stroke="${I_INK}" stroke-width="7" stroke-linecap="round"/>
    <path d="M198 104c0-6 4-10 9-10s9 4 9 9c0 6-8 7-8 13" fill="none" stroke="${TERRA}" stroke-width="3" stroke-linecap="round"/>
    <circle cx="208" cy="124" r="2" fill="${TERRA}"/>`,

  // stacked cards of questions, the top one ticked
  bank: `
    <ellipse cx="160" cy="170" rx="120" ry="8" fill="#EEF0EA"/>
    <rect x="96" y="110" width="128" height="48" rx="6" fill="${GREEN_L}" ${IS}/>
    <rect x="88" y="78" width="128" height="44" rx="6" fill="${BLUE_L}" ${IS}/>
    <rect x="104" y="44" width="128" height="44" rx="6" fill="${PAPER}" ${IS}/>
    <path d="M118 66l6 6 10-12" fill="none" stroke="${GREEN}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M144 62h70M144 72h46" stroke="#C9CFC6" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="248" cy="58" r="14" fill="${TERRA_L}" ${IS}/><path d="M248 51v14M241 58h14" ${IS}/>`,

  // sliders and a coin jar — settings and spending
  settings: `
    <ellipse cx="160" cy="170" rx="120" ry="8" fill="#EEF0EA"/>
    ${[56, 92, 128].map((y, i) => `<path d="M70 ${y}h120" ${IS}/><circle cx="${[96, 160, 120][i]}" cy="${y}" r="10" fill="${[GREEN_L, BLUE_L, TERRA_L][i]}" ${IS}/>`).join("")}
    <path d="M216 86h52v64a8 8 0 0 1-8 8h-36a8 8 0 0 1-8-8z" fill="${PAPER}" ${IS}/>
    <rect x="212" y="76" width="60" height="12" rx="4" fill="${BLUE_L}" ${IS}/>
    <ellipse cx="242" cy="136" rx="14" ry="5" fill="${SAND}" ${IS}/><ellipse cx="242" cy="126" rx="14" ry="5" fill="${SAND}" ${IS}/>
    <ellipse cx="242" cy="116" rx="14" ry="5" fill="${SAND}" ${IS}/>`,

  // a calendar page with a flag on the day
  countdown: `
    <ellipse cx="160" cy="170" rx="100" ry="8" fill="#EEF0EA"/>
    <rect x="96" y="40" width="128" height="118" rx="10" fill="${PAPER}" ${IS}/>
    <path d="M96 70h128" ${IS}/><rect x="96" y="40" width="128" height="30" rx="10" fill="${TERRA_L}" ${IS}/>
    <path d="M124 32v18M196 32v18" ${IS}/>
    ${[0, 1, 2, 3].map((r) => [0, 1, 2, 3, 4].map((c) => `<circle cx="${116 + c * 22}" cy="${88 + r * 18}" r="3" fill="#C9CFC6"/>`).join("")).join("")}
    <path d="M182 124v-34" ${IS}/><path d="M182 90h26l-6 8 6 8h-26" fill="${GREEN}" ${IS}/>`,
};

function illo(name, cls = "") {
  const body = ILLOS[name];
  if (!body) return "";
  return `<svg class="illoSvg ${cls}" viewBox="0 0 320 186" role="img" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
}

/* every placeholder <div class="illo" data-illo="name"> gets its drawing, once */
function paintIllos() {
  document.querySelectorAll(".illo[data-illo]:empty").forEach((el) => { el.innerHTML = illo(el.dataset.illo); });
}

const TITLES = ["Apprentice", "Explorer", "Challenger", "Olympian", "Grandmaster"];
const COACH = "Ananya";   // her name, in one place
const APP_VERSION = "3.126.55";   // bumped on every push; shown at the foot of the page

window.__sb = sb;

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const SESSION_KEY = "quest.session";
const ROUTE_KEY = "quest.route";

function saveSession() {
  if (!S.script || !S.script.length) return;
  // the server keeps the real place: a lost tab or a different device still resumes correctly
  Promise.resolve(sb.rpc("save_session", {
    p_chapter: S.chapter, p_si: S.si, p_script: S.script,
    p_started: S.startedAt ? new Date(S.startedAt).toISOString() : null,
    p_paused: !!S.paused,
  })).catch(() => {});
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify({
      at: Date.now(), chapter: S.chapter, workMode: S.workMode, si: S.si,
      script: S.script, chat: S.chat.slice(-40), track: S.track, title: S.chapterTitle ?? "",
      done: S.si >= S.script.length,
    }));
  } catch (_) {}
}

function clearSession() {
  try { localStorage.removeItem(SESSION_KEY); } catch (_) {}
  Promise.resolve(sb.rpc("clear_session")).catch(() => {});
}

/* the server copy of where he is, used when this device has never seen the session */
async function readSessionFromServer() {
  try {
    const { data } = await sb.rpc("load_session");
    if (!data || !data.script || !(data.script ?? []).length) return null;
    return { at: Date.now(), chapter: data.chapter, si: data.si, script: data.script,
             paused: data.paused, done: (data.si ?? 0) >= (data.script ?? []).length };
  } catch (_) { return null; }
}

function readSession() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch (_) { return null; }
}

/* He picks up where he left off, even the next day. A session is only dropped
   when the topic is finished or when a new chapter starts. */
/* a set put aside for a detour he agreed to: it comes back when the detour ends (Pooja's rule, 21 Dec) */
const PARKED_KEY = "quest.parked";
function readParked() { try { const p = JSON.parse(localStorage.getItem(PARKED_KEY) || "null"); return p?.script?.length && !p.done ? p : null; } catch (_) { return null; } }
function parkSession() {
  const st = readSession();
  if (!st?.script?.length || st.done || (st.si ?? 0) >= st.script.length) return;
  try { localStorage.setItem(PARKED_KEY, JSON.stringify(st)); } catch (_) {}
}
function unparkSession() {
  const p = readParked();
  if (!p) return false;
  try { localStorage.setItem(SESSION_KEY, JSON.stringify({ ...p, at: Date.now() })); localStorage.removeItem(PARKED_KEY); } catch (_) { return false; }
  return true;
}
/* what is going on right now, and what is put aside — Ananya must finish the one and come back to the other */
function ongoingFacts() {
  const out = {};
  const qs = (S.script ?? []).filter((x) => x.type === "question").length;
  if (qs && (S.si ?? 0) < (S.script ?? []).length) {
    const at = (S.script ?? []).slice(0, S.si ?? 0).filter((x) => x.type === "question").length;
    const chip = EXAM_CHIP[String(S.track ?? "").toLowerCase()] ?? "";
    out.now = `${chip ? chip + " · " : ""}${S.chapterTitle || "a set of questions"}: ${at} of ${qs} done`;
  }
  const pk = readParked();
  if (pk) { const f = pendingFacts(pk); out.parked = `${f.name}: stopped at question ${f.at} of ${f.qs} for a detour he agreed to`; }
  if (S.pendingResume) { const f = pendingFacts(S.pendingResume); out.halfway = `${f.name}: question ${f.at} of ${f.qs}, left half-way last time`; }
  return Object.keys(out).length ? out : null;
}

function restorableSession() {
  const st = readSession();
  if (!st || !st.script?.length) return null;
  const age = Date.now() - (st.at ?? 0);
  if (st.done && age > 24 * 60 * 60 * 1000) return null;   // finished: keep a day, then let go
  return st;
}

function saveRoute() {
  try {
    localStorage.setItem(ROUTE_KEY, JSON.stringify({
      view: S.view, track: S.track, shelf: S.shelf, chapter: S.chapter,
    }));
  } catch (_) {}
}

/* reading progress, visible from any screen */
function paintTopProgress(done, total, label) {
  const wrap = $("topProg"), bar = $("topProgBar"), txt = $("topProgText");
  if (!wrap) return;
  if (!total) { wrap.classList.add("hidden"); return; }
  wrap.classList.remove("hidden");
  const pct = Math.max(4, Math.min(100, Math.round((done / total) * 100)));
  bar.style.width = pct + "%";
  txt.textContent = label ?? `Reading ${done} of ${total}`;
}

/* watch the reading, wherever he is in the app */
let jobWatch = null;
async function checkRunningJob() {
  const { data } = await sb.rpc("parse_progress");
  const job = data ?? null;
  if (!job) { paintTopProgress(0, 0); return; }

  if (job.status === "running" || (job.remaining ?? 0) > 0) {
    const total = job.pages_total || 1;
    paintTopProgress(job.pages_done ?? 0, total,
      total > 1 ? `Reading ${job.pages_done ?? 0} of ${total}` : "Reading…");
    startJobWatch();
    return;
  }

  if ((job.remaining ?? 0) > 0) {
    paintTopProgress(job.pages_done ?? 0, job.pages_total || 1,
      `Reading ${job.pages_done ?? 0} of ${job.pages_total ?? 1} — paused`);
    if (S.readingStarted) runServerQueue();   // only continue what a parent started in this visit
    return;
  }

  paintTopProgress(1, 1, job.status === "failed" ? "Reading failed" : "Reading done");
  setTimeout(() => paintTopProgress(0, 0), 6000);
  stopJobWatch();
  paintNote();
}

function startJobWatch() {
  if (jobWatch) return;
  jobWatch = setInterval(checkRunningJob, 2500);
}

function stopJobWatch() {
  if (jobWatch) { clearInterval(jobWatch); jobWatch = null; }
}

/* a note that follows him across screens */
async function paintNote() {
  // the strip at the top (a pause, the AI credit running out, questions to check) is painted whatever happens to the
  // note below — 24 Dec: it sat after the "no note" return, so without a note it never appeared at all
  paintWalletBanner();
  const bar = $("noteBar");
  if (!bar) return;
  const { data } = await sb.rpc("parse_note");
  if (!data) { bar.innerHTML = ""; return; }
  const retry = "";
  bar.innerHTML = `<div class="card" style="padding:12px 16px;display:flex;gap:12px;align-items:center;flex-wrap:wrap">
      <div style="flex:1 1 240px"><b>${esc(data.note)}</b></div>
      ${retry}
      <button class="link" data-action="dismissNote" data-a0="${data.id}">OK</button>
    </div>`;

  // a parent keeps it until they say so; a child's screen lets it go after three minutes
  if (!S.isParent) setTimeout(() => { if ($("noteBar")?.textContent) dismissNote(data.id); }, 180000);
  checkExamDates();
  paintTemple();
  paintPowers();
  paintScanBanner();
  paintJobBanner();
  // no autoTrain() here any more: it started a daily paid "read sources and write questions" job just by
  // opening the app. Training now runs only when a parent presses the button in Help.
}

async function dismissNote(id) {
  await sb.rpc("dismiss_parse_note", { p_id: id });
  $("noteBar").innerHTML = "";
}

/* ============================================================================
   EXAMS AND PROGRESS — one read (exam_board), one look, for him and for a parent.
   Labels come from his last 10 answers in a topic, counted from the start of the current round:
   Strong = 8 or more right · Scope for improvement = 5 to 7 · Needs more practice = 4 or fewer, or under 5 answers.
   ========================================================================== */
const LABEL = { strong: "Strong", scope: "Scope for improvement", practice: "Needs more practice" };
const SUBJECT_WORD = { maths: "Maths", reasoning: "Reasoning", verbal: "Verbal reasoning", reading: "Reading", writing: "Writing", general: "General ability" };

async function loadBoard() {
  try { const { data } = await sb.rpc("exam_board"); S.board = data ?? { exams: [] }; }
  catch (e) { console.error("exam_board failed:", e); S.board = S.board ?? { exams: [] }; }
  return S.board;
}

function longDay(d) {
  return new Date(d + (String(d).length === 10 ? "T00:00:00" : "")).toLocaleDateString("en-AU",
    { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}
function whenLine(e) {
  if (!e.exam_on) return "Date not set yet";
  const left = e.days_left;
  return `${longDay(e.exam_on)} · ${left > 1 ? `${left} days to go` : left === 1 ? "tomorrow" : left === 0 ? "today" : "done"}`;
}
/* how many questions he has not tried yet; parts running low are being topped up every hour */
function leftWord(e) {
  const n = Number(e.left ?? 0);
  const low = (e.parts ?? []).filter((p) => p.low).map((p) => p.part);
  return `${n} new question${n === 1 ? "" : "s"} to try${low.length ? ` · more coming for ${low.join(", ")}` : ""}`;
}
function partsLeftHtml(e) {
  const parts = e.parts ?? [];
  if (!parts.length) return "";
  return `<div class="partsLeft">${parts.map((p) => `<span class="chip ${p.low ? "amber" : "green"}">${esc(p.part)}: ${p.left} new${p.low ? " · more coming" : ""}</span>`).join("")}</div>`;
}
function practisedWord(e) {
  const n = e.days_since;
  return n === null || n === undefined ? "Not started" : n === 0 ? "Practised today" : n === 1 ? "Practised yesterday" : `Practised ${n} days ago`;
}
function statsHtml(cells) {
  return cells.map(([n, w]) => `<div class="st"><b>${esc(String(n))}</b><span>${esc(w)}</span></div>`).join("");
}
function badgeHtml(e) {
  return `<div class="badge" style="background:${esc(e.colour || "#6B6A63")}">${esc(e.badge || "")}</div>`;
}

/* the tiles: one per official topic, grouped by section when an exam has more than maths */
function tilesHtml(topics) {
  const list = topics ?? [];
  if (!list.length) return `<div class="sub" style="margin-top:8px">No topics yet.</div>`;
  const groups = {};
  list.forEach((t) => { (groups[t.section || SUBJECT_WORD[t.subject] || "Maths"] ??= []).push(t); });
  const many = Object.keys(groups).length > 1;
  const tile = (t) => `<div class="tile t-${esc(t.label)}"><span class="tt">${esc(t.title)}</span><em>${esc(LABEL[t.label] ?? t.label)}${t.tried ? ` · ${t.right} of last ${t.tried}` : ""}</em></div>`;
  return Object.entries(groups).map(([sub, ts]) =>
    `${many ? `<div class="subjHead">${esc(sub)}</div>` : ""}<div class="tiles">${ts.map(tile).join("")}</div>`).join("") +
    `<div class="legend"><span><i style="background:#E3EDE1"></i>Strong: 8 of the last 10 right</span>
      <span><i style="background:#F5EBD9"></i>Scope for improvement: 5 to 7</span>
      <span><i style="background:#EDE9DF"></i>Needs more practice: 4 or fewer, or under 5 tried</span></div>`;
}

/* how the paper works: a locked date, one table of parts, one line on what it expects, the syllabus folded */
function paperHtml(e, p, parent) {
  const secs = p?.sections ?? [];
  const est = (s) => (s.from && s.from !== "official") || s.count_from;
  const sup = (on) => on ? "<sup>e</sup>" : "";
  const word = (a) => /written/i.test(a ?? "") && !/whole|number|box/i.test(a ?? "") ? "A written piece" : (a ? a.charAt(0).toUpperCase() + a.slice(1) : "—");
  const rows = secs.map((s) => `<tr><td>${esc(s.part)}</td>
      <td>${s.minutes ? `${s.minutes} min${sup(s.from && s.from !== "official")}` : "—"}</td>
      <td>${s.questions ? `${s.questions}${sup(est(s))}` : "—"}</td><td>${esc(word(s.answers))}</td></tr>`).join("");
  const anyEst = secs.some(est);
  const calc = secs.some((s) => s.calculator === true) ? "Calculator allowed." : secs.length && secs.every((s) => s.calculator === false) ? "No calculator." : "";
  const date = parent
    ? `<button class="lockDate" data-action="editExamDate" data-a0="${esc(e.family)}">${lockSvg()}<b>${e.exam_on ? esc(longDay(e.exam_on)) : "No date yet"}</b>
         <span class="hintR">${e.exam_on && e.days_left >= 0 ? `${e.days_left} days · ` : ""}tap to change</span></button>`
    : `<div class="lockDate">${lockSvg()}<b>${e.exam_on ? esc(longDay(e.exam_on)) : "Date not set yet"}</b>
         <span class="hintR">${e.exam_on && e.days_left >= 0 ? `${e.days_left} days to go` : ""}</span></div>`;
  const checked = p?.checked_at ? new Date(p.checked_at).toLocaleDateString("en-AU", { day: "numeric", month: "short" }) : "";
  const src = (p?.sources ?? [])[0];
  const pending = parent && p?.pending ? `<div style="background:#F6EBDD;border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin-top:10px">
      <b>The official site now says something different.</b>
      ${(p.pending.changes ?? []).map((c) => `<div style="margin-top:6px"><b>${esc(c.field)}</b>: ${esc(Array.isArray(c.value) ? (c.field === "sections" ? c.value.map((x) => `${x.part}: ${x.questions ?? "?"} questions, ${x.minutes ?? "?"} minutes`).join(" · ") : c.value.join(", ")) : String(c.value ?? ""))}
        <div class="sub">“${esc(c.quote)}” — <a href="${esc(c.url)}" target="_blank" rel="noopener">see the page</a></div></div>`).join("")}
      <div class="bar" style="margin-top:8px">
        <button class="mini" data-action="decideFormat" data-a0="${esc(p.family)}" data-a1="yes">Use it</button>
        <button class="ghost small" data-action="decideFormat" data-a0="${esc(p.family)}" data-a1="no">Keep ours</button></div></div>` : "";
  return `${date}
    ${secs.length ? `<table class="ptable"><tr><th>Part</th><th>Time</th><th>Questions</th><th>Answers</th></tr>${rows}</table>` : ""}
    <div class="estNote">${esc([calc, p?.style ?? ""].filter(Boolean).join(" "))}${anyEst ? ` <sup>e</sup> an estimate: the exam board does not publish this.` : ""}</div>
    ${(p?.topics ?? []).length ? `<details class="eFold"><summary>Syllabus</summary><div class="sub" style="margin-top:6px">${esc(p.topics.join(" · "))}</div></details>` : ""}
    ${pending}
    ${src ? `<div class="srcLine">From <a href="${esc(src.url)}" target="_blank" rel="noopener">${esc(String(src.url).replace(/^https?:\/\/(www\.)?/, "").split("/")[0])}</a>${checked ? ` · checked ${esc(checked)}` : ""}</div>` : ""}`;
}
function lockSvg() {
  return `<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" fill="#6B6A63"/><path d="M8 11V8a4 4 0 0 1 8 0v3" stroke="#6B6A63" stroke-width="2" fill="none"/></svg>`;
}
function examHead(e, extra) {
  return `<div class="ehead">${badgeHtml(e)}<div style="flex:1"><h3>${esc(e.name)}${extra ?? ""}</h3><div class="when">${esc(whenLine(e))}</div></div></div>`;
}

/* Home: one card for hello and Ananya, then his exams */
async function goLanding() {
  if (S.isParent && !S.preview) { goParent(); return; }   // a parent sees his page only as a read-only preview
  show("landing");
  const c = S.ctx ?? {};
  const myName = c.name ?? S.TR?.student?.name ?? S.profile?.name ?? "";
  $("hello").textContent = myName ? `Hello, ${myName}` : "Hello";
  askCoachWhatNow();
  paintPlan($("planCard"), false);
  const b = await loadBoard();
  $("todayStats").innerHTML = statsHtml([[b.today?.answered ?? 0, "answered today"], [b.today?.right ?? 0, "right"],
    [b.streak ?? 0, (b.streak ?? 0) === 1 ? "day in a row" : "days in a row"]]);
  const exams = b.exams ?? [];
  const next = exams.find((e) => e.exam_on && e.days_left >= 0);
  // audit 23 Dec: the exams within about four months come first; the far-off ones (or ones with no topics yet) fold into
  // one line, so his home shows what he is working towards now, not six cards of "0 new questions to try"
  const near = (e) => e.exam_on && e.days_left >= 0 && e.days_left <= 120 && e.total;
  const card = (e) => {
    const pct = e.total ? Math.round((100 * e.strong) / e.total) : 0;
    return `<button class="ecard" data-action="openTrack" data-a0="${esc(e.family)}">
      ${examHead(e, next && next.family === e.family ? `<span class="nextTag">Next up</span>` : "")}
      <div class="ebar"><i style="width:${pct}%"></i></div>
      <div class="erow"><span>${e.total ? `${e.strong} of ${e.total} topics strong` : "No topics yet"}</span><span>${esc(practisedWord(e))}</span></div>
      <div class="erow"><span>${esc(leftWord(e))}</span></div>
    </button>`;
  };
  const soon = exams.filter(near), later = exams.filter((e) => !near(e));
  $("examCards").innerHTML = (soon.length ? soon : exams).map(card).join("") +
    (soon.length && later.length ? `<details class="card fold laterExams" style="grid-column:1/-1"><summary class="foldHead">Later exams <span class="foldSum">${esc(later.map((e) => e.badge || e.name).join(" · "))}</span></summary>
      <div style="margin-top:10px">${later.map(card).join("")}</div></details>` : "") ||
    `<div class="card"><div class="sub">No exams yet.</div></div>`;
}

/* ---------------------------------------------------------- attachments --- */
/* a PDF becomes one picture per page (up to 12 pages in all), so it goes the same way as photos */
async function expandPdfs(files, say) {
  const out = [];
  for (const f of files) {
    if (!/pdf$/i.test(f.type) && !/\.pdf$/i.test(f.name ?? "")) { out.push(f); continue; }
    const t = say?.("Reading your PDF…");
    try {
      const pages = await pdfToPages(f, Math.max(1, 12 - out.length));
      pages.forEach((p, i) => p.blob && out.push(new File([p.blob], `page-${i + 1}.jpg`, { type: "image/jpeg" })));
    } catch (e) { say?.("That PDF could not be opened: " + e.message); }
    t?.remove?.();
  }
  return out.slice(0, 12);
}

/* "which paper is it?" — a paper in Quest is marked against its answer key; anything else is read and marked by her */
function askWhichPaper(box, choices) {
  return new Promise((resolve) => {
    const wrap = document.createElement("div");
    wrap.className = "qcard";
    const about = (c) => [c.exam, c.by_child ? "you added it" : "a parent added it", c.when].filter(Boolean).join(" · ");
    const paint = (list, note) => {
      wrap.innerHTML = `<div class="q" style="font-size:16px">${note ?? "Which paper is it? Tap it — or just say which one."}</div>
        <div class="paperPick">${list.slice(0, 8).map((c) => `<button class="ghost small" data-id="${c.id}"><b>${esc(c.title)}</b><span class="sub">${esc(c.about ?? about(c))}</span></button>`).join("")}</div>
        <div class="bar" style="flex-wrap:wrap;margin-top:8px">
          <button class="roundBtn" data-say="1" title="Say which one"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3Z"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/></svg></button>
          <button class="ghost small" data-type="1">⌨ Type which one</button>
          <button class="go small" data-id="">Not in Quest — read the questions from the pages</button></div>
        <div class="paperSaid sub" style="margin-top:6px"></div>`;
      wrap.querySelectorAll("button[data-id]").forEach((b) => { b.onclick = () => { wrap.remove(); S.paperPick = null; resolve(b.dataset.id ? Number(b.dataset.id) : null); }; });
      wrap.querySelector("[data-say]").onclick = () => listenOnce((t) => decide(t));
      wrap.querySelector("[data-type]").onclick = () => {
        const row = wrap.querySelector(".paperSaid");
        row.innerHTML = `<input class="paperText" placeholder="e.g. the one Dad uploaded yesterday" style="width:100%;padding:8px;border:1px solid var(--line);border-radius:10px">`;
        const inp = row.querySelector("input"); inp.focus();
        inp.onkeydown = (e) => { if (e.key === "Enter" && inp.value.trim()) decide(inp.value.trim()); };
      };
    };
    // his own words → resolve_paper(): a clear winner is taken (and said back to him); otherwise the best few to tap
    const decide = async (said) => {
      wrap.querySelector(".paperSaid").textContent = `“${said}” — finding it…`;
      const { data } = await sb.rpc("resolve_paper", { p_text: said });
      const top = (data?.ranked ?? [])[0];
      if (data?.confident && top) { wrap.remove(); S.paperPick = null; bubble("coach", `Got it — ${top.title} (${top.about}).`); resolve(Number(top.id)); return; }
      if ((data?.ranked ?? []).length) paint(data.ranked, `I'm not sure which one you mean by “${said}”. Is it one of these?`);
      else wrap.querySelector(".paperSaid").textContent = `I couldn't find a paper like “${said}”. Tap one, or try saying it another way.`;
    };
    paint(choices);
    box.appendChild(wrap); stickBottom();
    // what he says or types in the box at the bottom while this card is open answers it ("the AAS 50 questions one")
    S.paperPick = (said) => { if (!wrap.isConnected) { S.paperPick = null; return false; } decide(said); return true; };
  });
}

/* "Is this what you wrote?" — every answer read from his sheet, each one a little box he can fix, the ones that could
   not be read left empty and marked. Resolves to [{n, his}] when he taps "Mark them", or null for "Not now". */
function confirmAnswers(box, rd, parent) {
  return new Promise((resolve) => {
    const rows = rd.rows ?? [];
    const unsure = rows.filter((r) => r.unsure || !r.his).length;
    const wrap = document.createElement("div");
    wrap.className = "msg coach confirmCard";
    wrap.innerHTML = `<div><b>${parent ? "Is this what he wrote?" : "Is this what you wrote?"}</b> ${esc(rd.title || "")}</div>
      <div class="sub">I read your sheet twice. ${unsure ? `${unsure} ${unsure === 1 ? "needs" : "need"} a look (orange) — the two readings did not agree, or one could not read it; ${parent ? "fill them in" : "fix them, or leave one empty if you did not do it"}. ` : "Both readings agree. "}Then tap <b>Mark them</b>.</div>
      <div class="caGrid">${rows.map((r) => `<label class="ca${r.unsure || !r.his ? " unsure" : ""}${r.inQuest === false ? " extra" : ""}" title="${r.inQuest === false ? "Quest's copy of this paper has no question " + esc(r.n) : ""}">
        <span>${esc(r.n)}</span><input data-n="${esc(r.n)}" value="${esc(r.his ?? "")}" maxlength="24" autocomplete="off" autocapitalize="characters">${r.also ? `<em class="caAlso" title="the second reading">or ${esc(r.also)}?</em>` : ""}</label>`).join("")}</div>
      ${(rd.missed_pages ?? []).length ? `<div class="sub">Page ${rd.missed_pages.join(", ")} could not be read at all — take ${rd.missed_pages.length > 1 ? "them" : "it"} again if answers are missing.</div>` : ""}
      <div class="bar" style="gap:8px;margin-top:8px"><button class="go small" data-ca="ok">Mark them</button><button class="ghost small" data-ca="no">Not now</button></div>`.replace(/\n\s*/g, " ");
    box.appendChild(wrap); stickBottom();
    wrap.querySelector('[data-ca="ok"]').onclick = () => {
      const out = [...wrap.querySelectorAll("input[data-n]")].map((i) => ({ n: i.dataset.n, his: i.value.trim() })).filter((a) => a.his);
      wrap.querySelectorAll("input,button").forEach((e) => { e.disabled = true; });
      keepChat(parent ? "coach" : "atharv", `My answers, checked: ${out.map((a) => `${a.n} ${a.his}`).join(", ")}`, parent ? "parent" : "child");
      resolve(out);
    };
    wrap.querySelector('[data-ca="no"]').onclick = () => { wrap.remove(); resolve(null); };
  });
}

/* one listen, for a short answer to a question on a card */
function listenOnce(done) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { bubble("coach", "This browser can't listen — use the keyboard button instead."); return; }
  const r = new SR(); r.lang = "en-AU"; r.interimResults = false; r.continuous = false;
  r.onresult = (e) => { const t = (e.results[0]?.[0]?.transcript ?? "").trim(); if (t) done(t); };
  try { r.start(); } catch (_) {}
}

/* a short question with buttons, in the chat; resolves to the value of the button he taps */
function askChoice(box, question, options) {
  return new Promise((resolve) => {
    const wrap = document.createElement("div");
    wrap.className = "qcard";
    wrap.innerHTML = `<div class="q" style="font-size:16px">${esc(question)}</div>
      <div class="bar" style="flex-wrap:wrap">${options.map((o, i) => `<button class="${i === 0 ? "go" : "ghost"} small" data-i="${i}">${esc(o.label)}${o.sub ? `<span class="sub" style="display:block">${esc(o.sub)}</span>` : ""}</button>`).join("")}</div>`;
    box.appendChild(wrap); stickBottom();
    wrap.querySelectorAll("button").forEach((b) => { b.onclick = () => { wrap.remove(); resolve(options[Number(b.dataset.i)].value); }; });
  });
}

/* he adds a new question paper (or its answer key) himself: it goes exactly where a parent's upload goes, and the
   parent's file list says it came from him */
async function childAddPaper(files) {
  show("session"); S.chat = S.chat ?? [];
  clearInterval(S.ticker); S.ticker = null;
  const box = $("chatWrap");
  const name = files.length > 1 ? `${files.length} pages` : files[0].name;
  bubble("me", `A new paper — ${name}`);
  const guess = await guessUploadExam(files[0]);
  let exam = guess ? await askChoice(box, `This looks like ${guess.label}. Is that right?`, [{ label: "Yes", value: guess.exam }, { label: "No — choose another", value: "" }]) : "";
  if (!exam) exam = await askChoice(box, "Which exam is it for?", UPLOAD_EXAMS.map((f) => ({ label: f.label, value: f.exam })));
  let otherSubject = null;
  if (exam === "__other") {
    otherSubject = await askChoice(box, "Is it maths, reasoning, reading or writing?",
      [{ label: "Maths", value: "maths" }, { label: "Reasoning (words, codes, patterns)", value: "reasoning" }, { label: "Reading", value: "reading" }, { label: "Writing", value: "writing" }]);
    exam = nearestUploadExam();
  }
  const role = await askChoice(box, "Is it the questions, or the answers to a paper?",
    [{ label: "The questions", value: "questions" }, { label: "The answers to a paper", value: "answers" }]);
  let answersFor = null;
  if (role === "answers") {
    const { data: mine } = await sb.rpc("my_question_papers");
    if (!(mine ?? []).length) { bubble("coach", "I don't have the question paper yet — send the questions first, then the answers."); return; }
    answersFor = await askChoice(box, "Which paper are these the answers to?", mine.slice(0, 8).map((p) => ({ label: p.title, sub: `${p.exam} · ${p.when}`, value: p.id })));
  }
  const isImg = (f) => /^image\//.test(f.type || "") || /\.(jpe?g|png|heic|webp)$/i.test(f.name);
  const pages = files.length > 1 && files.every(isImg) ? files.sort((x, y) => x.name.localeCompare(y.name, undefined, { numeric: true })) : [files[0]];
  const t = bubble("think", "Saving it…");
  let id = null;
  try {
    const nameOf = pages[0].name.replace(/\.[a-z0-9]+$/i, "").trim();
    id = await savePaperFile(pages[0], exam, { role, strand_hint: otherSubject ? `From school / tutor · ${nameOf}` : nameOf, authority: null, answers_for: answersFor });
    if (otherSubject) await sb.rpc("set_paper_other", { p_id: Number(id), p_subject: otherSubject });
    await preparePaperPages(id, pages, (i, n) => { t.textContent = `Preparing page ${i} of ${n}…`; });
    sb.functions.invoke("read-paper", { body: { paper_id: Number(answersFor ?? id) } }).then(() => {}, () => {});
  } catch (e) {
    if (id) await Promise.resolve(sb.rpc("delete_paper", { p_id: Number(id) })).then(() => {}, () => {});
    t.remove(); bubble("coach", "That didn't save, and nothing of it was kept: " + (e?.message ?? e)); return;
  }
  t.remove();
  const msg = role === "answers"
    ? "Got the answers — I'll check every question against them. Your parents will see that you added them."
    : otherSubject ? "Got it — I'm reading it now. The questions that match your exam topics will join your practice (marked \"from school / tutor\"); anything that isn't part of your exams stays with the paper. Your parents will see that you added it."
    : "Got it — I'm reading it now. Its questions will join your practice once they're checked, and your parents will see that you added it.";
  bubble("coach", msg, replySpoken); S.chat.push({ role: "coach", text: msg });
}

/* a whole paper he has just done: marked, then the wrong ones one at a time (rule 28). A parent can send it too. */
/* while a paper is uploaded and marked, no question clock runs and no "you are taking your time" check-in appears */
async function checkPaper(files, parent) {
  clearInterval(S.ticker); S.ticker = null; S.paperBusy = true;
  try { return await checkPaperRun(files, parent); } finally { S.paperBusy = false; }
}
async function checkPaperRun(files, parent) {
  const box = $(parent ? "pchatWrap" : "chatWrap");
  const say = (who, text) => parent ? pBubble(who, text) : bubble(who, text, who === "coach" ? replySpoken : undefined);
  if (!parent) { show("session"); S.chat = S.chat ?? []; bubble("me", files.length > 1 ? `My answers to a paper — ${files.length} pages` : "My answers to a paper"); }
  const { data: { user } } = await sb.auth.getUser();
  const think = say("think", `Uploading ${files.length} page${files.length > 1 ? "s" : ""}…`);
  const paths = [];
  for (let i = 0; i < files.length; i++) {
    const path = `${user.id}/paper-${Date.now()}-${i}.jpg`;
    const up = await sb.storage.from("working").upload(path, await shrinkImage(files[i], 2000), { upsert: true, contentType: "image/jpeg" });
    if (up.error) { think.remove(); say("coach", "That upload did not go through: " + up.error.message); return; }
    paths.push(path);
  }
  think.remove();
  const { data: choices } = await sb.rpc("paper_choices", { p_exam: parent ? null : (S.track || null) });
  const paperId = (choices ?? []).length ? await askWhichPaper(box, choices) : null;
  // A PAPER IN QUEST: his sheet is read first, he (or a parent) checks what was read, and only then is it marked —
  // a child's handwriting is misread too often to mark it unseen (22 Dec)
  let confirmedAnswers = null;
  if (paperId) {
    const t1 = say("think", "Reading your answers… this can take a minute.");
    const { data: rd, error: rerr } = await sb.functions.invoke("check-paper", { body: { pages: paths, paper_id: paperId, read_only: true } });
    t1.remove();
    if (rerr || rd?.error || !rd?.rows?.length) { say("coach", "I could not read the answers on those pages. Try again in good light, the whole page in the photo."); return; }
    confirmedAnswers = await confirmAnswers(box, rd, parent);
    if (!confirmedAnswers) { say("coach", "OK — nothing was marked. Send it again whenever you like."); return; }
  }
  const t2 = say("think", "Marking it…");
  const { data, error } = await sb.functions.invoke("check-paper", { body: { pages: paths, paper_id: paperId, ...(confirmedAnswers ? { answers: confirmedAnswers } : {}) } });
  t2.remove();
  if (error || data?.error || !data?.total) {
    say("coach", data?.total === 0 ? "I could not find any answers on those pages. Try again in good light, the whole page in the photo."
      : "I could not mark that just now — try again in a minute, or send clearer photos.");
    return;
  }
  const mine = data.marked_by === "coach";
  const qn = (n) => String(n ?? "").replace(/^q\s*/i, "");
  const list = (ns) => ns.map((n) => "Q" + qn(n)).join(", ");
  const items = data.items ?? [];
  const rightNs = items.filter((x) => x.right === true).map((x) => x.n);
  const wrongNs = items.filter((x) => x.right === false).map((x) => x.n);
  const unsureNs = items.filter((x) => x.right === null).map((x) => x.n);
  const blank = data.blank ?? [];
  const missed = data.missed_pages ?? [];
  const w = data.wrong ?? [];
  const who = parent ? "He" : "You";
  // never starts with a bare number: "0 of 1" lost its 0 once
  const score = `${who} answered ${data.total}${data.paper_total ? ` of the ${data.paper_total} questions` : ` question${data.total === 1 ? "" : "s"}`}` +
    `${data.title ? ` on ${data.title}` : ""}: ${data.right} right${wrongNs.length ? `, ${wrongNs.length} to fix` : ""}${unsureNs.length && !data.suspect ? `, ${unsureNs.length} I could not read` : ""}.` +
    // the marking looked broken (nearly all wrong against the key): nothing is called wrong until a parent checks
    (data.suspect ? (parent ? ` ${unsureNs.length} could not be proved wrong, so they are not marked wrong — settle each one in the table (one tap).`
      : ` ${unsureNs.length} ${unsureNs.length === 1 ? "is" : "are"} being double-checked by Mum or Dad — ${unsureNs.length === 1 ? "it is" : "they are"} not marked wrong.`) : "");
  const lines = [
    rightNs.length ? `- Right ✓ ${list(rightNs)}` : "",
    wrongNs.length ? `- To fix ✗ ${list(wrongNs)}` : "",
    unsureNs.length ? (data.suspect ? `- Being double-checked (not wrong): ${list(unsureNs)}` : `- Could not read: ${list(unsureNs)}${parent ? "" : " — tell me what you wrote"}`) : "",
    blank.length ? `- Not answered: ${list(blank)}` : "",
  ].filter(Boolean).join("\n");
  const lost = missed.length ? `\n\nI could not read page${missed.length > 1 ? "s" : ""} ${missed.join(", ")} — ${parent ? "send" : "send me"} ${missed.length > 1 ? "those" : "that page"} again and I will add ${missed.length > 1 ? "them" : "it"}.` : "";
  // the report card (every question, grouped by kind of slip), then her first step — the card replaces a long list
  let card = "";
  try { const { data: pcs } = await sb.rpc("paper_check_view"); const pc = (pcs ?? []).find((r) => String(r.id) === String(data.id)); if (pc) card = paperCardHtml(pc, parent); } catch (_) {}
  if (card) { const box = document.createElement("div"); box.className = "msg coach cardMsg"; box.innerHTML = card; $(parent ? "pchatWrap" : "chatWrap").appendChild(box); stickBottom(); }
  let msg;
  if (parent) {
    msg = `${card ? "" : `${score}\n${lines}`}${mine ? "I marked these myself — no answer key in Quest." : "Marked against the paper's answer key."}${lost}` +
      (w.length ? `${w.slice(0, 3).map((x) => `\n\nQ${qn(x.n)}: ${x.look_at || "see his page"}\n[[photo:${x.review_id}]]`).join("")}\n\nHe will go through the ones to fix with me, one at a time.` : "\n\nNothing to fix.");
  } else {
    msg = `${card ? "" : `${score}\n${lines}\n\n`}${mine ? "I marked these myself, so if you think I got one wrong, say so. " : ""}${unsureNs.length ? `Tell me what you wrote for ${list(unsureNs)} — I couldn't read it. ` : ""}${lost.trim()}` +
      (w.length ? `\n\nLet's fix them one at a time. Question ${qn(w[0].n)} first.\n${w[0].look_at ?? ""} ${w[0].probe ?? ""}`.trimEnd()
        : (data.right ? "\n\nEvery one you answered is right — brilliant work." : ""));
  }
  say("coach", msg);
  if (!parent) S.chat.push({ role: "coach", text: msg });
}

/* the parent's paperclip: his working or answers to check, or a paper for the bank */
function parentAttach() {
  const wrap = document.createElement("div");
  wrap.className = "qcard";
  wrap.innerHTML = `<div class="q" style="font-size:16px">What are you adding?</div>
    <div class="bar" style="flex-wrap:wrap"><button class="go small" data-a="check">His working or his answers — check them</button>
      <button class="ghost small" data-a="bank">A paper or questions for the bank</button></div>`;
  $("pchatWrap").appendChild(wrap); stickBottom();
  wrap.querySelectorAll("button").forEach((b) => { b.onclick = () => { wrap.remove(); if (b.dataset.a === "bank") addFromChat(); else $("pFile").click(); }; });
}
async function handleParentFile(input) {
  const files = await expandPdfs([...(input.files ?? [])], (t) => pBubble("think", t));
  input.value = "";
  if (files.length) { pBubble("me", `His work — ${files.length} page${files.length > 1 ? "s" : ""}`); return checkPaper(files, true); }
}

/* he mostly speaks: the boxes never bring up a keyboard by themselves (on a laptop, a real keyboard just types) */
function sayTap() {
  if (onLaptop()) return openPad($("say"), "text");
  const st = $("micState"); if (st) { st.style.display = ""; st.textContent = "Tap the microphone to talk — or the keyboard button to type."; }
}
function ansTap() {
  if (onLaptop()) return openPad($("ans"), "num");
  const fb = $("qfb"); if (fb && !fb.innerHTML) fb.innerHTML = `<div class="sub">Tap the microphone to say your answer — or the keyboard button to type it.</div>`;
}
/* say the answer: one listen, the words go in the answer box; "… submit" checks it */
let ansRec = null;
function answerMic() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const btn = $("ansMic");
  if (!SR) { $("qfb").innerHTML = `<div class="sub">This browser cannot listen — use the keyboard button.</div>`; return; }
  if (ansRec) { try { ansRec.stop(); } catch (_) {} return; }
  ansRec = new SR(); ansRec.lang = "en-AU"; ansRec.interimResults = true; ansRec.continuous = true; ansRec.maxAlternatives = 5;
  btn?.classList.add("on");
  let quiet = null;
  const rec = ansRec;
  ansRec.onresult = (e) => {
    let t = ""; for (let i = 0; i < e.results.length; i++) t += " " + (e.results[i].isFinal ? bestHearing(e.results[i]) : e.results[i][0].transcript);
    t = t.replace(/\s+/g, " ").trim();
    const said = t.replace(SUBMIT_WORDS, "").trim();
    $("ans").value = spokenDigits(said) ?? said;
    clearTimeout(quiet);
    if (e.results[e.results.length - 1].isFinal && isSubmitSpeech(t) && $("ans").value) { try { rec.stop(); } catch (_) {} check(); return; }
    // "twenty…", "one hundred and…" — he is not finished: wait longer
    const midNumber = /\b(and|point|minus|hundred|thousand|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)$/i.test(said);
    quiet = setTimeout(() => { try { rec.stop(); } catch (_) {} }, midNumber ? 4500 : 2500);
  };
  ansRec.onend = () => { ansRec = null; btn?.classList.remove("on"); };
  ansRec.onerror = () => { ansRec = null; btn?.classList.remove("on"); };
  try { ansRec.start(); } catch (_) { ansRec = null; btn?.classList.remove("on"); }
}

/* "Something wrong with this question?" — off his list at once, onto the parent's review list with his reason */
function reportOpen() {
  const box = $("reportBox");
  if (!box) return;
  box.innerHTML = ["The answer is wrong", "Something is missing", "I can't understand the words", "The picture is wrong"]
    .map((r) => `<button class="ghost small" data-action="reportSend" data-a0="${esc(r)}">${esc(r)}</button>`).join(" ");
}
async function reportSend(reason) {
  const q = S.script?.[S.si]?.data;
  if (!q?.chapter) return;
  const { error } = await sb.rpc("report_question", { p_chapter: q.chapter, p_idx: q.idx, p_reason: reason });
  $("reportBox").innerHTML = error ? `<span class="sub">That did not go through: ${esc(error.message)}</span>`
    : `<span class="sub">Thanks — it has gone to your parent to check, and you won't see it again until it's fixed.</span>`;
  if (!error) { setTimeout(() => { S.si += 1; nextStep(); }, 1200); }
}

/* TODAY'S PLAN — what to do today and why, worked out from the time left and how he is doing (today_plan()).
   His Home and the parent's Today screen draw the same plan from the same read; Ananya reads it too. */
/* what today's warm-up covered (23 Dec: "didn't she cover measurements, formulas and tables? the plan shows only
   tables") — tables answered, and the formulas and conversions practised today, from the warm-up's own record */
function warmupToday(ps) {
  if (!ps) return null;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Australia/Melbourne" });
  const isToday = (d) => d && new Date(d).toLocaleDateString("en-CA", { timeZone: "Australia/Melbourne" }) === today;
  const fm = (ps.formulas ?? []).filter((f) => isToday(f.last));
  const conv = fm.filter((f) => /conversion/i.test(f.topic ?? "")), form = fm.filter((f) => !/conversion/i.test(f.topic ?? ""));
  const t = ps.today ?? {};
  if (!t.tables && !fm.length) return null;
  const parts = [];
  if (t.tables) parts.push(`${t.tables} table${t.tables === 1 ? "" : "s"} (${t.right ?? 0} right)`);
  if (form.length) parts.push(`${form.length} formula${form.length === 1 ? "" : "s"} (${form.map((f) => f.name.replace(/^Area of an? /i, "")).slice(0, 3).join(", ")}${form.length > 3 ? "…" : ""})`);
  if (conv.length) parts.push(`${conv.length} conversion${conv.length === 1 ? "" : "s"}`);
  return { text: parts.join(" · "), formulas: form.length, conversions: conv.length, tables: t.tables ?? 0 };
}
async function paintPlan(el, parent) {
  if (!el) return;
  const [{ data: p, error }, ps] = await Promise.all([sb.rpc("today_plan"),
    Promise.resolve(sb.rpc("practice_status")).then((r) => r.data, () => null)]);
  if (error || !p) { el.innerHTML = `<div class="sub">Today's plan could not be worked out just now.</div>`; return; }
  S.todayPlan = p; S.warmupToday = warmupToday(ps);
  const ns = (p.items ?? []).filter((x) => x.kind === "topic" && x.a0).map((x) => Number(x.a0));
  if (ns.length) S.blurbs = { ...(S.blurbs ?? {}), ...((await Promise.resolve(sb.rpc("topic_blurbs", { p_ns: ns })).then((r) => r.data, () => null)) ?? {}) };
  el.innerHTML = planHtml(p, parent || S.preview);
}
function planHtml(p, readOnly) {
  const items = p.items ?? [];
  const row = (it) => {
    const done = !!it.finished;
    const wu = it.kind === "warmup" && S.warmupToday ? S.warmupToday.text : "";
    // 24 Dec: one line on what the row covers (the reasons stay the parent's)
    const what = it.kind === "topic" ? (S.blurbs?.[String(it.a0)] ?? "")
      : it.kind === "mistake" ? "Short questions where this slip is easy to make — write every step before answering."
      : it.kind === "writing" ? "One piece of writing, timed like the exam, then Ananya's feedback."
      : it.kind === "paper" ? "A full practice paper, every part in order, timed like the real exam." : "";
    const prog = wu ? ` · ${done ? "done" : "so far"}: ${wu}` : it.target > 1 ? ` · ${Math.min(it.done ?? 0, it.target)} of ${it.target} done` : done ? " · done" : "";
    const go = (cls, label) => `<button class="${cls} small" data-action="${esc(it.action)}"
           ${it.a0 !== undefined ? `data-a0="${esc(String(it.a0))}"` : ""} ${it.a1 !== undefined ? `data-a1="${esc(String(it.a1))}"` : ""}>${label}</button>`;
    // a finished warm-up or topic can be done again; everything else is simply done
    // audit 23 Dec: one way to start (the big button: Ananya runs the plan); the list is a checklist, and only the next
    // thing on it can also be started straight away
    const btn = readOnly || done ? "" : it === items.find((x) => !x.finished) ? go("ghost", "Start this") : "";
    return `<div class="planRow${done ? " isDone" : ""}"><span class="planTick">${done ? "✓" : ""}</span>
      <div style="flex:1;min-width:0"><b>${esc(it.title)}</b> <span class="sub">· about ${it.minutes} min${prog}</span>
        ${what ? `<div class="sub planWhat">${esc(what)}</div>` : ""}
        ${readOnly && !S.preview && it.why ? `<div class="planWhy">Why: ${esc(it.why)}</div>` : ""}</div>${btn}</div>`;
  };
  const left = items.filter((x) => !x.finished).length;
  return `<div class="k">${readOnly ? "His plan for today" : "Today's plan"}</div>
    <div class="planHead">${esc(p.headline ?? "")}</div>
    ${p.rule ? `<div class="planRule"><b>Today's rule:</b> ${esc(p.rule)}</div>` : ""}
    ${items.length ? items.map(row).join("") : `<div class="sub">Nothing planned today.</div>`}
    ${items.length ? `<div class="sub" style="margin-top:6px">${left ? `${left} of ${items.length} still to do · about ${p.minutes} minutes in all` : "All done for today — well worked."}</div>` : ""}
    ${readOnly && !S.preview ? basisHtml(p) : ""}`;
}
/* for a parent: how the plan is worked out, from his own results and from what the exam board and the guides say — with links */
function basisHtml(p) {
  const b = p.basis ?? {};
  const secs = b.sections ?? [], ev = b.evidence ?? [];
  if (!secs.length && !ev.length) return "";
  const pct = (w) => w ? `${Math.round(w * 100)}%` : "—";
  const total = secs.reduce((t, x) => t + (x.minutes || 0), 0);
  const rows = secs.map((x) => `<tr><td>${esc(x.part)}</td><td>${x.minutes ? `${x.minutes} min${x.official ? "" : "<sup>e</sup>"}` : "—"}</td>
      <td>${total && x.minutes ? Math.round((100 * x.minutes) / total) + "%" : "—"}</td><td>${x.topics ? `${x.strong} of ${x.topics} strong` : "—"}</td></tr>`).join("");
  const kind = (k) => k === "official" ? "Official" : k === "forum" ? "Parents' forum" : "Preparation guide";
  return `<details class="eFold basis"><summary>How this plan is worked out — and where it comes from</summary>
    <div class="sub" style="margin:8px 0">From his results: each topic's label comes from his last 10 answers. From the time left: the nearer an exam, the more its topics count. From the paper: a bigger part of ${esc(b.exam ?? "the paper")} counts for more, and a part where most topics are already strong counts half.
      ${b.daily_minutes ? ` A day is about ${b.daily_minutes} minutes: about ${Math.round((b.weekly_minutes ?? 240) / 60)} hours a week, shared over the ${b.days_a_week} days a week he has been practising (30 to 75 minutes; lighter in the final week).` : ""}</div>
    ${rows ? `<table class="ptable"><tr><th>Part of ${esc(b.exam ?? "the paper")}</th><th>Time</th><th>Share</th><th>Him now</th></tr>${rows}</table>
      ${secs.some((x) => !x.official) ? `<div class="estNote"><sup>e</sup> not published by the exam board: an estimate from a preparation guide.</div>` : ""}` : ""}
    ${ev.map((e) => `<div class="evRow"><span class="evKind ${e.kind === "official" ? "isOfficial" : ""}">${esc(kind(e.kind))}</span>
        <div><div>${esc(e.claim)}</div>${e.quote ? `<div class="sub">“${esc(e.quote)}”</div>` : ""}
        <div class="sub"><a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.source)}</a> · checked ${esc(e.checked_on)}</div></div></div>`).join("")}
  </details>`;
}
/* "Fix a habit" in the plan: Ananya opens with one question where that slip is easy to make, and asks for the working */
function planTalk(kind, what) {
  S.greetNote = kind === "mistake"
    ? `He tapped "Fix a habit: ${what}" in today's plan. Say hello in a few words, tell him why in one line (this kind of slip — ${what} — keeps coming back in his working), give ONE short question where that slip is easy to make, ask him to write each step (or send a photo of his working) before answering, then wait. Rules 23 and 25.`
    : null;
  return startSession();
}

async function askCoachWhatNow() {
  const say = $("coachSay"), go = $("coachGo");
  // no model call here: she says hello herself when he opens the conversation
  say.textContent = `${COACH} takes you through today's plan. Tell her what you did at school, and she'll start with that.`;
  $("coachWhy").textContent = "";
  S.planAction = null;
  go.disabled = false;
  const { data: openP } = await Promise.resolve(sb.rpc("open_paper")).catch(() => ({ data: null }));
  if (openP && (openP.items ?? []).length) {
    go.textContent = "Resume the paper you stopped →";
    go.dataset.mode = "paper";
    S.openPaper = openP;
    $("coachWhy").textContent = `${openP.items.length} questions left`;
    return;
  }
  const half = restorableSession() && !S.ctx?.placement_due;
  const talking = S.lastTalkAt && Date.now() - S.lastTalkAt < 60 * 60e3;   // the same sitting: back to the chat he was in
  go.textContent = S.preview ? `See his chat with ${COACH} →` : talking ? `Back to ${COACH} →` : half ? `Carry on with ${COACH} — we left something half-way →` : `Start today with ${COACH} →`;
  go.disabled = false;
  go.dataset.mode = S.preview ? "watch" : talking ? "talk" : half ? "resume" : "talk";
}

/* Progress: this week, one card of tiles per exam, and what to work on next */
async function openDash() {
  show("dash");
  const b = await loadBoard();
  $("dashRoad").innerHTML = roadHtml(b, true);
  paintPractice($("dashPractice"));
  $("weekStats").innerHTML = statsHtml([[b.week?.answered ?? 0, "answered"],
    [b.week?.right_pct === null || b.week?.right_pct === undefined ? "—" : `${b.week.right_pct}%`, "right"],
    [b.streak ?? 0, (b.streak ?? 0) === 1 ? "day in a row" : "days in a row"]]);
  const exams = (b.exams ?? []).filter((e) => e.total);
  // one line per exam: how many topics are strong, scope or need practice; tap to see the topics on its page
  const count = (e, l) => (e.topics ?? []).filter((t) => t.label === l).length;
  $("dashExams").innerHTML = `<div class="card">${exams.map((e) => `
    <button class="progRow" data-action="openTrack" data-a0="${esc(e.family)}">
      ${badgeHtml(e)}
      <div style="flex:1;min-width:0">
        <div class="progName">${esc(e.name)} <span class="sub">· ${esc(whenLine(e))}</span></div>
        <div class="stack" title="${count(e, "strong")} strong · ${count(e, "scope")} scope for improvement · ${count(e, "practice")} need more practice">
          <i class="s1" style="flex:${count(e, "strong")}"></i><i class="s2" style="flex:${count(e, "scope")}"></i><i class="s3" style="flex:${count(e, "practice")}"></i></div>
        <div class="sub">${count(e, "strong")} strong · ${count(e, "scope")} scope for improvement · ${count(e, "practice")} need more practice${e.round_from ? ` · counting from ${esc(new Date(e.round_from).toLocaleDateString("en-AU", { day: "numeric", month: "short" }))}` : ""}</div>
      </div><span class="chev">›</span>
    </button>`).join("")}</div>` || `<div class="card"><div class="sub">No topics yet.</div></div>`;
  const nameOf = Object.fromEntries((b.exams ?? []).map((e) => [e.family, e.name]));
  const w = b.work_on ?? [];
  if (w.length) S.blurbs = { ...(S.blurbs ?? {}), ...((await Promise.resolve(sb.rpc("topic_blurbs", { p_ns: w.map((t) => Number(t.n)) })).then((r) => r.data, () => null)) ?? {}) };
  $("workOn").innerHTML = w.length ? w.map((t) => `<div class="wkRow"><span class="dot"></span><div><b>${esc(t.title)}</b>
      <div class="sub">${esc(nameOf[t.family] ?? "")} · ${t.right} of the last ${t.tried} right</div>
      ${S.blurbs?.[String(t.n)] ? `<div class="sub" style="margin-top:2px">${esc(S.blurbs[String(t.n)])}</div>` : ""}</div></div>`).join("")
    : `<div class="sub">Nothing yet — once a few questions in a topic are tried, the weakest ones show here.</div>`;
}

/* one exam: how the paper works, his tiles, and the two ways in */
async function openTrack(id) {
  S.track = id;
  paintExamTag("track");
  S.shelf = "book";
  show("track");
  if (!S.restoring) saveRoute();
  paintTrackCard(id);
  loadWhatsNew(id);
}

async function paintTrackCard(id) {
  const box = $("trackCard");
  if (!box) return;
  box.innerHTML = `<div class="card"><div class="sub">One moment…</div></div>`;
  const [b, profiles] = await Promise.all([loadBoard(), ensureExamProfiles()]);
  const e = (b.exams ?? []).find((x) => x.family === id);
  if (!e) { box.innerHTML = `<div class="card"><div class="sub">This exam is not set up yet.</div></div>`; return; }
  const p = (profiles ?? []).find((x) => x.family === id);
  box.innerHTML = `<div class="card">
      ${examHead(e)}
      <div class="bar" style="margin-top:14px;gap:8px">
        <button class="go" data-action="practiseExam" data-a0="${esc(id)}">Practise with ${COACH} →</button>
        <button class="ghost" data-action="showParts" data-a0="${esc(id)}">Timed test</button>
      </div>
      <div id="partsBox" class="hidden" style="margin-top:12px"></div>
    </div>
    <div class="card"><div class="foldHead">Your topics <span class="sub">· ${e.strong} of ${e.total} strong</span></div>${tilesHtml(e.topics)}</div>
    <details class="card fold"><summary class="foldHead">How the exam works <span class="foldSum">${esc(whenLine(e))}</span></summary><div style="margin-top:10px">${paperHtml(e, p, false)}</div></details>`;
}

/* the parent's Exams page: the same cards, with the date editable and a parent's two tools */
async function openPExams() { return openBank(); }   // Exams and the bank are one tab
async function renderPExams() {
  const box = $("pexamList");
  if (!box) return;
  const [b, profiles, news] = await Promise.all([loadBoard(), ensureExamProfiles(true),
    Promise.resolve(sb.rpc("exam_news")).then((r) => r.data ?? {}, () => ({}))]);
  const day = (t) => new Date(t).toLocaleDateString("en-AU", { day: "numeric", month: "short" });
  box.innerHTML = (b.exams ?? []).map((e) => {
    const p = (profiles ?? []).find((x) => x.family === e.family);
    const label = (TRACK_LOOK[e.family] ?? {}).name ?? e.family;
    const items = news?.[e.family]?.items ?? [];
    // what changed since this parent last opened the card: one line each, newest first, every upload separately
    const lines = items.map((i) => `${day(i.at)} · ${i.text}`);
    const chip = items.length ? `<span class="nextTag newChip" title="${esc(`Since you last looked:\n${lines.join("\n")}`)}">New · ${items.length}</span>` : "";
    return `<details class="card pexam" data-exam="${esc(e.family)}">
      <summary style="cursor:pointer;list-style:none">${examHead(e, chip)}
        <div class="erow" style="margin-top:8px"><span>${esc(leftWord(e))}</span></div></summary>
      ${partsLeftHtml(e)}
      ${items.length ? `<div class="newBox"><b>Since you last looked</b>${lines.map((l) => `<div>${esc(l)}</div>`).join("")}</div>` : ""}
      ${p?.paper ? `<div class="sub" style="margin-top:10px">${esc(p.paper)}</div>` : ""}
      ${paperHtml(e, p, true)}
      <div class="bar" style="margin-top:12px;gap:8px">
        <button class="mini" data-gen="${esc(label)}">Write 20 more</button>
        <button class="mini" data-print="${esc(label)}">Print</button>
      </div></details>`;
  }).join("") || `<div class="card"><div class="sub">No exams yet.</div></div>`;
  box.querySelectorAll("[data-gen]").forEach((x) => { x.onclick = () => generateFor(x.dataset.gen, 20, x); });
  box.querySelectorAll("[data-print]").forEach((x) => { x.onclick = () => printQuestions(x.dataset.print); });
  // opening a card is looking at it: its chip goes, and the next changes count from now
  box.querySelectorAll("details.pexam").forEach((d) => d.addEventListener("toggle", () => {
    if (!d.open) return;
    const chipEl = d.querySelector(".newChip");
    if (!chipEl) return;
    chipEl.remove();
    sb.rpc("mark_exam_seen", { p_family: d.dataset.exam });
  }));
  // a card left open (date being edited, or a decision to make) stays open after a redraw
  (S.openPExam ?? []).forEach((f) => { const d = box.querySelector(`details.pexam[data-exam="${f}"]`); if (d) d.open = true; });
}

/* a date looks locked until tapped; then it is a date field with Save and Cancel */
function editExamDate(el) {
  const fam = el.dataset.a0;
  const e = (S.board?.exams ?? []).find((x) => x.family === fam);
  if (!e) return;
  const wrap = document.createElement("div");
  wrap.className = "lockDate editing";
  wrap.innerHTML = `<input type="date" value="${esc(e.exam_on ?? "")}" aria-label="Exam date">
    <button class="go small" style="margin-left:auto" data-action="saveDate" data-a0="${esc(fam)}">Save</button>
    <button class="ghost small" data-action="cancelDate">Cancel</button>`;
  el.replaceWith(wrap);
  wrap.querySelector("input")?.focus();
}
async function saveDate(el) {
  const fam = el.dataset.a0;
  S.openPExam = [fam];
  const e = (S.board?.exams ?? []).find((x) => x.family === fam);
  const v = el.parentElement?.querySelector("input[type=date]")?.value;
  if (!e || !v) { alert("Pick a date first."); return; }
  el.disabled = true;
  const { error } = await sb.rpc("set_exam_date", { p_exam: e.calendar_exam, p_on: v, p_confirmed: true });
  if (error) { el.disabled = false; alert("Could not save the date: " + error.message); return; }
  await renderPExams();
}

/* Settings: every fold shows its main fact on the closed line */
async function openSettings() {
  if (!S.isParent) return goHome();
  show("settings");
  if ($("helpVer")) $("helpVer").textContent = "v" + APP_VERSION;
  loadTraining();     // fills the AI balance card and its closed line from the same figures (one source)
  renderScans();
  renderRounds();
}
async function openParentHelp() {
  await openSettings();
  const m = $("moreFold"); if (m) m.open = true;
  const f = $("scanFold"); if (f) f.open = true;
}

async function renderRounds() {
  const sel = $("roundExam");
  const b = S.board ?? await loadBoard();
  if (sel && !sel.options.length) {
    sel.innerHTML = `<option value="">Every exam</option>` +
      (b.exams ?? []).map((e) => `<option value="${esc(e.family)}">${esc(e.name)}</option>`).join("");
  }
  const wx = $("wipeExam");    // the same exams as everywhere else (ELMS was missing from a typed-in list)
  if (wx && wx.options.length <= 1) wx.innerHTML = `<option value="">every exam</option>` +
    (b.exams ?? []).map((e) => `<option value="${esc(e.family)}">${esc(e.name)}</option>`).join("");
  const { data: rv } = await sb.rpc("rounds_view");
  const rounds = rv?.rounds ?? [];
  if ($("roundSum")) $("roundSum").textContent = rounds.length
    ? `${esc(rounds[0].name)} since ${new Date(rounds[0].started_at).toLocaleDateString("en-AU", { day: "numeric", month: "short" })}` : "";
  $("roundList").innerHTML = rounds.map((r) => `<div class="cmpRow"><span>${esc(r.name)} · from ${esc(new Date(r.started_at).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" }))}</span>
      ${r.can_undo ? `<button class="linkBtn" data-action="undoRound" data-a0="${r.id}">Undo</button>` : ""}</div>`).join("");
  const cmp = rv?.compare ?? [];
  $("roundCompare").innerHTML = cmp.length ? `<div class="sub" style="margin-bottom:4px">Last round → this round (right of his last answers)</div>` +
    cmp.map((c) => `<div class="cmpRow"><span>${esc(c.title)} <span class="sub">· ${esc(c.exam)}</span></span>
      <span>${c.before_tried ? `${c.before_right}/${c.before_tried}` : "—"} → ${c.now_tried ? `${c.now_right}/${c.now_tried}` : "—"}</span></div>`).join("") : "";
}


/* ============================================================================
   EVERY PART OF THE PAPER — the parts of an exam, a timed test per part, the whole paper in order, and writing.
   ========================================================================== */
async function showParts(el) {
  const fam = el?.dataset?.a0 ?? S.track;
  const box = $("partsBox");
  if (!box) return;
  if (!box.classList.contains("hidden") && box.dataset.fam === fam) { box.classList.add("hidden"); return; }
  box.dataset.fam = fam;
  box.classList.remove("hidden");
  box.innerHTML = `<div class="sub">One moment…</div>`;
  const { data } = await sb.rpc("exam_parts", { p_family: fam });
  const parts = data ?? [];
  const leftOf = Object.fromEntries(((S.board?.exams ?? []).find((x) => x.family === fam)?.parts ?? []).map((x) => [x.part, x.left]));
  parts.forEach((p) => { if (p.left == null && leftOf[p.part] != null) p.left = leftOf[p.part]; });
  S.parts = S.parts ?? {}; S.parts[fam] = parts;
  if (!parts.length) { box.innerHTML = `<div class="sub">This exam's parts are not known yet.</div>`; return; }
  box.innerHTML = parts.map((p, i) => `<div class="partRow">
      <div><b>${esc(p.part)}</b><div class="sub">${p.minutes ? `${p.minutes} min` : ""}${p.questions ? ` · ${p.writing ? "one piece" : `${p.questions} questions`}` : ""}${p.estimate ? " · our estimate" : ""}${p.left ? ` · ${p.left} new` : ""}</div></div>
      <button class="ghost small" data-action="startPart" data-a0="${esc(fam)}" data-a1="${i}">Start</button></div>`).join("") +
    (parts.length > 1 ? `<button class="go wide" style="margin-top:10px" data-action="wholePaper" data-a0="${esc(fam)}">The whole paper, part by part →</button>` : "");
}

async function startPart(fam, i) {
  const parts = S.parts?.[fam] ?? (await sb.rpc("exam_parts", { p_family: fam })).data ?? [];
  const p = parts[Number(i)];
  if (!p) return;
  S.track = fam;
  const name = (S.board?.exams ?? []).find((e) => e.family === fam)?.name ?? fam;
  if (p.writing) return openWriting(p.chapters, p.minutes, fam);
  if (!(p.chapters ?? []).length) { alert(`No questions are ready for ${p.part} yet — ask Ananya, or a parent can press Write 20 more.`); return; }
  // 208: a paper shaped like this part of the real exam — spread over its topics, at his level, new questions first
  S.lastPart = { fam, i: Number(i) };
  const body = { p_family: fam, p_part: p.part, p_chapters: p.chapters, p_count: p.questions || 20, p_minutes: p.minutes || 30 };
  await runExam(body, `${name} · ${p.part} · ${p.questions} questions, ${p.minutes} minutes${p.estimate ? " (our estimate)" : ""}`, "start_paper");
}

async function wholePaper(fam) {
  const { data } = await sb.rpc("exam_parts", { p_family: fam });
  S.parts = S.parts ?? {}; S.parts[fam] = data ?? [];
  S.paperQueue = { fam, i: 0, n: (data ?? []).length };
  return startPart(fam, 0);
}

/* after a part: the next one, if he is sitting the whole paper */
function paintNextPart() {
  const q = S.paperQueue, btn = $("nextPart");
  if (!btn) return;
  const next = q ? (S.parts?.[q.fam] ?? [])[q.i + 1] : null;
  btn.classList.toggle("hidden", !next);
  if (next) btn.textContent = `Next part: ${next.part} →`;
  if (!next) S.paperQueue = null;
}
function nextPart() {
  const q = S.paperQueue;
  if (!q) return;
  q.i += 1;
  return startPart(q.fam, q.i);
}

/* writing: one prompt, the clock, his piece, then Ananya's feedback (never a mark) */
async function openWriting(chapters, minutes, fam) {
  show("writing");
  clearInterval(S.wrTimer);
  const chs = (Array.isArray(chapters) ? chapters : chapters ? [chapters] : []).map(Number).filter(Boolean);
  S.writing = { minutes: Number(minutes) || 25, fam: fam || S.track, started: 0, prompt: null };
  $("wrBody").value = ""; $("wrCount").textContent = "0 words"; $("wrClock").textContent = "";
  $("wrFeedback").classList.add("hidden"); $("wrMsg").textContent = ""; $("wrHand").disabled = true;
  $("wrPrompt").textContent = "Finding a prompt…"; $("wrMeta").textContent = "";
  let pick = (await sb.rpc("writing_prompt", { p_chapters: chs.length ? chs : null })).data;
  if (!pick && chs.length) {
    $("wrPrompt").textContent = "Ananya is writing you a prompt…";
    await sb.functions.invoke("make-questions", { body: { chapter: chs[Math.floor(Math.random() * chs.length)], count: 2 } });
    pick = (await sb.rpc("writing_prompt", { p_chapters: chs })).data;
  }
  if (!pick) { $("wrPrompt").textContent = "No writing prompt is ready yet — ask Ananya for one."; return; }
  Object.assign(S.writing, { prompt: pick.prompt, chapter: pick.chapter, idx: pick.idx, notes: pick.notes ?? "", started: Date.now() });
  $("wrKind").textContent = pick.topic || "Writing";
  $("wrPrompt").textContent = pick.prompt;
  $("wrMeta").textContent = `${S.writing.minutes} minutes. Plan for ten seconds first: who, the problem and the ending — or your three reasons.`;
  $("wrHand").disabled = false;
  tickWriting();
  S.wrTimer = setInterval(tickWriting, 1000);
  $("wrBody").focus();
}
/* his writing done on paper (24 Dec): a photo of the page, copied out word for word by read-scribble (Sarvam — his
   writing never goes to Gemini), into the box so he can check it before he hands it in */
function writingPhoto() { $("wrPhoto")?.click(); }
async function readWritingPhoto(input) {
  const file = input?.files?.[0];
  if (!file) return;
  const msg = $("wrMsg");
  msg.className = "err";
  msg.textContent = "Reading your page…";
  try {
    const { data: { user } } = await sb.auth.getUser();
    const path = `${user.id}/writing-${Date.now()}.jpg`;
    const up = await sb.storage.from("working").upload(path, await shrinkImage(file, 2200), { upsert: true, contentType: "image/jpeg" });
    if (up.error) throw new Error(up.error.message);
    const { data, error } = await sb.functions.invoke("read-scribble", { body: { path, kind: "page" } });
    if (error || data?.error) throw new Error(data?.error || error.message);
    if (!data?.text) { msg.textContent = "I could not read that page — take the photo straight on, in good light, with the whole page in it."; return; }
    const box = $("wrBody");
    box.value = box.value.trim() ? `${box.value.trim()}\n\n${data.text}` : data.text;
    countWords();
    msg.textContent = "Here is what I read. Check it and fix any word I misread ([?] means I could not read it) — then Hand it in.";
    msg.className = "sub";   // a note, not an error (the box turns back to an error style on the next problem)
  } catch (e) {
    msg.textContent = "Could not read the photo: " + (e?.message ?? e);
  } finally { input.value = ""; }
}
function tickWriting() {
  if (S.view !== "writing" || !S.writing?.started) return;
  const left = S.writing.minutes * 60 - Math.floor((Date.now() - S.writing.started) / 1000);
  $("wrClock").textContent = left > 0 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")} left`
    : "Time is up — finish your sentence and hand it in";
}
function countWords() {
  const n = $("wrBody").value.trim().split(/\s+/).filter(Boolean).length;
  $("wrCount").textContent = `${n} word${n === 1 ? "" : "s"}`;
}

async function handInWriting(el) {
  const body = $("wrBody").value.trim();
  if (!S.writing?.prompt) return;
  $("wrMsg").className = "err";
  if (body.split(/\s+/).filter(Boolean).length < 5) { $("wrMsg").textContent = "Write a little more first — at least a few sentences."; return; }
  el.disabled = true;
  clearInterval(S.wrTimer);
  const seconds = Math.round((Date.now() - S.writing.started) / 1000);
  const { data: id, error } = await sb.rpc("save_writing", { p_family: S.writing.fam, p_chapter: S.writing.chapter ?? null,
    p_idx: S.writing.idx ?? null, p_prompt: S.writing.prompt, p_body: body, p_seconds: seconds, p_minutes: S.writing.minutes });
  if (error) { $("wrMsg").textContent = "Could not save it: " + error.message; el.disabled = false; return; }
  $("wrMsg").textContent = "Saved. Ananya is reading it…";
  const { data, error: e2 } = await sb.functions.invoke("coach-chat", { body: { mode: "writing", prompt: S.writing.prompt, body,
    notes: S.writing.notes, minutes: S.writing.minutes, seconds } });
  const fb = data?.feedback;
  if (e2 || !fb) { $("wrMsg").textContent = "Saved. Ananya could not read it just now — it is kept, and your parent can see it."; paintWritingNext(); return; }
  await sb.rpc("set_writing_feedback", { p_id: id, p_feedback: fb });
  $("wrMsg").textContent = "";
  $("wrFeedback").innerHTML = `<div class="k">What ${COACH} thinks</div>${feedbackHtml(fb)}<div class="bar" id="wrNextBar" style="margin-top:12px;gap:8px">
      <button class="ghost" data-action="writeAgain">Another prompt</button></div>`;
  $("wrFeedback").classList.remove("hidden");
  paintWritingNext();
}
function paintWritingNext() {
  const q = S.paperQueue;
  const next = q ? (S.parts?.[q.fam] ?? [])[q.i + 1] : null;
  if (!next) { S.paperQueue = null; return; }
  const bar = $("wrNextBar") ?? $("wrMsg");
  bar.insertAdjacentHTML("beforeend", ` <button class="go" data-action="nextPart">Next part: ${esc(next.part)} →</button>`);
}
const CRIT = { ideas: "Ideas", structure: "Structure", language: "Language", accuracy: "Spelling and punctuation" };
function feedbackHtml(fb) {
  if (!fb) return `<div class="sub">No feedback yet.</div>`;
  const tone = (v) => /strong/i.test(v) ? "green" : /getting/i.test(v) ? "amber" : "grey";
  return `<div class="chipRow" style="margin:8px 0">${Object.entries(CRIT).map(([k, w]) => fb.criteria?.[k]
      ? `<span class="chip ${tone(fb.criteria[k])}">${esc(w)}: ${esc(fb.criteria[k])}</span>` : "").join("")}</div>
    ${(fb.works ?? []).length ? `<div><b>What works</b>${fb.works.map((x) => `<div class="sub">• ${esc(x)}</div>`).join("")}</div>` : ""}
    ${(fb.stronger ?? []).length ? `<div style="margin-top:8px"><b>To make it stronger</b>${fb.stronger.map((x) => `<div class="sub">• ${esc(x)}</div>`).join("")}</div>` : ""}
    ${fb.next ? `<div style="margin-top:8px"><b>Next time</b><div class="sub">${esc(fb.next)}</div></div>` : ""}`;
}

/* the parent's view of his writing */
async function loadParentWriting() {
  const box = $("pWriting");
  if (!box) return;
  const { data } = await sb.rpc("writing_list", { p_limit: 20 });
  const rows = data ?? [];
  if ($("pWritingSum")) $("pWritingSum").textContent = rows.length ? `${rows.length} piece${rows.length === 1 ? "" : "s"}` : "none yet";
  box.innerHTML = rows.length ? rows.map((w) => `<details class="wrRow">
      <summary><span class="sub">${esc(new Date(w.created_at).toLocaleDateString("en-AU", { day: "numeric", month: "short" }))} · ${w.words} words${w.seconds ? ` in ${Math.round(w.seconds / 60)} min` : ""}</span>
        <div>${esc(String(w.prompt).slice(0, 120))}</div></summary>
      <div class="wrText">${esc(w.body)}</div>
      ${feedbackHtml(w.feedback)}</details>`).join("")
    : `<div class="sub">Nothing written yet. It comes onto his plan as "Write: …" when he has not written for a week, and Ananya suggests it.</div>`;
  box.insertAdjacentHTML("afterbegin", `<div class="sub" style="margin-bottom:8px">Timed writing practice for the written part of
    AAS and Edutest: a story or a persuasive piece to a prompt, timed like the exam. He types it, or writes on paper and sends
    a photo. Ananya gives feedback on ideas, structure, language and spelling — never a mark. It is on his plan at least once a
    week (every 4 days in the last weeks before an exam).</div>`);
}

/* multiple-choice options in a test: tap one to choose it */
function wireTestOptions() {
  document.querySelectorAll("#examList [data-fill]").forEach((b) => {
    b.onclick = () => {
      const card = b.closest(".qcard");
      card.querySelector("input").value = b.dataset.fill;
      card.querySelectorAll("[data-fill]").forEach((x) => x.classList.toggle("on", x === b));
    };
  });
}


/* ============================================================================
   DAILY WARM-UP — tables to 30 and the formulas due. One read (practice_status) for his Progress, the parent's
   Today and Ananya; answers are marked on the server (record_table) or, for a formula he recalls, by him after seeing it.
   ========================================================================== */
async function startWarmup() {
  show("warmup");
  $("wuDone").classList.add("hidden");
  $("wuQ").textContent = "One moment…"; $("wuArea").innerHTML = ""; $("wuMsg").textContent = ""; $("wuCount").textContent = "";
  const { data: plan, error } = await sb.rpc("warmup_plan");
  if (error || !plan) { $("wuQ").textContent = "The warm-up could not load just now."; return; }
  // tables first (today's table, from 29× down to 12×), then the formulas due, then conversions — about 15 minutes, once a day
  const items = [...(plan.tables ?? []).map((t) => ({ kind: "table", a: t.a, b: t.b }))];
  for (const f of [...(plan.formulas ?? []), ...(plan.conversions ?? [])]) {
    items.push({ kind: "recall", f });
    const q = makeApply(f);
    if (q) items.push({ kind: "use", f, q: q.q, ans: q.ans });
  }
  S.wu = { items, i: 0, results: [], started: 0, began: Date.now(), focus: plan.focus, minutes: Number(plan.minutes) || 15 };
  nextWarmup();
}

/* a formula question with fresh numbers: each placeholder is [from, to, step] or an expression in earlier ones */
function makeApply(f) {
  try {
    const vals = {};
    for (const [k, v] of Object.entries(f.vars ?? {})) {
      if (Array.isArray(v)) { const [lo, hi, st] = v; const n = Math.floor((hi - lo) / st) + 1; vals[k] = lo + st * Math.floor(Math.random() * n); }
      else vals[k] = Function(...Object.keys(vals), `return (${v});`)(...Object.values(vals));
    }
    const ans = Function(...Object.keys(vals), `return (${f.answer});`)(...Object.values(vals));
    const q = String(f.apply_q).replace(/\{(\w+)\}/g, (_, k) => String(vals[k]));
    return Number.isFinite(ans) ? { q, ans: Math.round(ans * 100) / 100 } : null;
  } catch (_) { return null; }
}

function nextWarmup() {
  const w = S.wu;
  if (!w) return;
  const left = w.minutes * 60e3 - (Date.now() - (w.began ?? Date.now()));
  // the time is up: finish with what he has done (the rest comes back tomorrow)
  if (w.i >= w.items.length || left <= 0) return finishWarmup();
  const it = w.items[w.i];
  $("wuMsg").textContent = "";
  $("wuCount").textContent = `${w.i + 1} of ${w.items.length} · about ${Math.max(1, Math.round(left / 60e3))} min left`;
  w.started = Date.now();
  $("wuQ").classList.toggle("long", it.kind === "use");
  if (it.kind === "table") {
    $("wuStage").textContent = `Warm-up · tables${w.focus ? ` · today: ${w.focus}×` : ""}`;
    $("wuQ").textContent = `${it.a} × ${it.b}`;
    $("wuHelp").textContent = "Type it and press Enter. Quick, but right first.";
    $("wuArea").innerHTML = `<input id="wuAns" class="wuIn" inputmode="numeric" autocomplete="off" aria-label="Your answer">
      <button class="go" data-action="warmupCheck">Check →</button>`;
  } else if (it.kind === "recall") {
    $("wuStage").textContent = it.f.topic === "Conversions" ? "Warm-up · conversions" : "Warm-up · say the formula";
    $("wuQ").textContent = it.f.name;
    $("wuHelp").textContent = it.f.topic === "Conversions" ? "Write it from memory (for example 1 kg = 1000 g), then look." : "Write the formula from memory, then look.";
    $("wuArea").innerHTML = `<input id="wuAns" class="wuIn wide" autocomplete="off" aria-label="The formula">
      <button class="go" data-action="warmupReveal">Show me →</button>`;
  } else {
    $("wuStage").textContent = it.f.topic === "Conversions" ? "Warm-up · convert it" : "Warm-up · use it";
    $("wuQ").textContent = it.q;
    $("wuHelp").textContent = it.f.unit ? `Answer in ${it.f.unit}.` : "";
    $("wuArea").innerHTML = `<input id="wuAns" class="wuIn" inputmode="decimal" autocomplete="off" aria-label="Your answer">
      <button class="go" data-action="warmupCheck">Check →</button>`;
  }
  setTimeout(() => $("wuAns")?.focus(), 50);
}

async function warmupCheck() {
  const w = S.wu, it = w?.items[w.i];
  if (!it || w.busy) return;
  const raw = String($("wuAns")?.value ?? "").replace(/[^0-9.\-]/g, "");
  if (raw === "") { $("wuMsg").textContent = "Type a number first."; return; }
  w.busy = true;
  const secs = Math.round((Date.now() - w.started) / 100) / 10;
  let ok = false, right = "";
  if (it.kind === "table") {
    const { data, error } = await sb.rpc("record_table", { p_a: it.a, p_b: it.b, p_given: Number(raw), p_seconds: secs });
    ok = !error && data === true; right = String(it.a * it.b);
  } else {
    ok = Math.abs(Number(raw) - it.ans) < 0.011; right = String(it.ans);
    await sb.rpc("record_formula", { p_formula: it.f.id, p_kind: "use", p_ok: ok });
  }
  w.results.push({ kind: it.kind, ok, secs, it });
  $("wuMsg").innerHTML = ok ? `<b style="color:var(--ok)">Right.</b> ${secs}s` :
    `<b style="color:var(--red)">Not quite.</b> ${it.kind === "table" ? `${it.a} × ${it.b} = ${right}` : `It is ${right}${it.f.unit ? " " + esc(it.f.unit) : ""} — ${esc(it.f.formula)}`}`;
  $("wuArea").innerHTML = `<button class="go" data-action="warmupNext">${w.i + 1 >= w.items.length ? "Finish →" : "Next →"}</button>`;
  w.busy = false;
  setTimeout(() => document.querySelector('#wuArea [data-action="warmupNext"]')?.focus(), 30);
}

function warmupReveal() {
  const it = S.wu?.items[S.wu.i];
  if (!it) return;
  $("wuMsg").innerHTML = `<b>${esc(it.f.formula)}</b>`;
  $("wuArea").innerHTML = `<div class="bar" style="gap:8px"><button class="go" data-action="warmupSelf" data-a0="yes">I had it</button>
    <button class="ghost" data-action="warmupSelf" data-a0="no">I missed it</button></div>`;
}
async function warmupSelf(el) {
  const w = S.wu, it = w?.items[w.i];
  if (!it) return;
  const ok = el.dataset.a0 === "yes";
  await sb.rpc("record_formula", { p_formula: it.f.id, p_kind: "recall", p_ok: ok });
  w.results.push({ kind: "recall", ok, it });
  w.i += 1; nextWarmup();
}
function warmupNext() { if (!S.wu) return; S.wu.i += 1; nextWarmup(); }

async function finishWarmup() {
  const r = S.wu?.results ?? [];
  // today's warm-up is done: Ananya and today's plan do not ask for it again until tomorrow
  if (r.length && !S.isParent && !S.preview) { try { await sb.rpc("finish_warmup"); } catch (_) {} S.todayPlan = null; }
  const t = r.filter((x) => x.kind === "table"), f = r.filter((x) => x.kind !== "table");
  const avg = t.filter((x) => x.ok).length ? Math.round(10 * t.filter((x) => x.ok).reduce((a, x) => a + x.secs, 0) / t.filter((x) => x.ok).length) / 10 : null;
  const missed = [...new Set(t.filter((x) => !x.ok).map((x) => `${x.it.a}×`))];
  $("wuStage").textContent = "Warm-up done"; $("wuQ").textContent = "Well done."; $("wuHelp").textContent = ""; $("wuArea").innerHTML = ""; $("wuMsg").textContent = ""; $("wuCount").textContent = "";
  const { data: ps } = await sb.rpc("practice_status");
  $("wuDone").innerHTML = `<div class="stats">${statsHtml([[`${t.filter((x) => x.ok).length}/${t.length}`, "tables right"],
      [avg === null ? "—" : `${avg}s`, "average"], [`${f.filter((x) => x.ok).length}/${f.length}`, "formulas"]])}</div>
    ${missed.length ? `<div class="sub" style="margin-top:10px">These come back tomorrow: ${esc(missed.join(", "))}</div>` : ""}
    <div style="margin-top:12px">${practiceHtml(ps)}</div>
    <div class="bar" style="margin-top:12px"><button class="go" data-action="goHome">Back to Home</button></div>`;
  $("wuDone").classList.remove("hidden");
  S.wu = null;
}

/* tables 2–30 and the formulas, with the same three labels — his Progress and the parent's Today read this */
function practiceHtml(ps) {
  if (!ps) return `<div class="sub">Not loaded.</div>`;
  const L = { strong: "Strong", scope: "Scope for improvement", practice: "Needs more practice" };
  const tbl = ps.tables ?? [], fm = ps.formulas ?? [];
  const n = (list, l) => list.filter((x) => x.label === l).length;
  const wu = warmupToday(ps);
  return `${wu ? `<div class="wuToday"><b>Today's warm-up:</b> ${esc(wu.text)}</div>` : ""}<div class="foldHead">Tables to 30 <span class="sub">· ${n(tbl, "strong")} of ${tbl.length} strong</span></div>
    <div class="tblGrid">${tbl.map((t) => `<span class="tblChip t-${esc(t.label)}" title="${t.table}×: ${esc(L[t.label])}${t.tried ? ` · ${t.right} of last ${t.tried}${t.seconds ? ` · ${t.seconds}s` : ""}` : " · not tried yet"}">${t.table}</span>`).join("")}</div>
    <div class="foldHead" style="margin-top:12px">Formulas and conversions <span class="sub">· ${n(fm, "strong")} of ${fm.length} strong${fm.filter((f) => f.tried).length ? ` · ${fm.filter((f) => f.tried).length} practised so far (strong after 8 of the last 10 right)` : ""}</span></div>
    <div class="sub">${fm.filter((f) => f.label !== "strong").slice(0, 6).map((f) => esc(f.name)).join(" · ") || "All strong."}${fm.filter((f) => f.label !== "strong").length > 6 ? " …" : ""}</div>
    ${habitsHtml(ps.habits)}
    <div class="legend"><span><i style="background:#E3EDE1"></i>Strong: 8 of last 10 right, and quick</span>
      <span><i style="background:#F5EBD9"></i>Scope for improvement</span><span><i style="background:#EDE9DF"></i>Needs more practice</span></div>`;
}
function habitsHtml(h) {
  if (!h || !h.multi_step) return "";       // nothing to say yet: say nothing (audit 23 Dec)
  return `<div class="foldHead" style="margin-top:12px">Rough work <span class="sub">· last 7 days</span></div>
    <div class="sub">Working shown on <b>${h.with_working} of ${h.multi_step}</b> questions with several steps ·
      ${h.too_fast} answered in under 20 seconds${h.too_fast ? ` (${h.too_fast_wrong} of them wrong)` : ""} ·
      ${h.calc_slips} calculation slip${h.calc_slips === 1 ? "" : "s"} found in the photos of the working</div>`;
}
async function paintPractice(box) {
  if (!box) return;
  const { data } = await sb.rpc("practice_status");
  box.innerHTML = practiceHtml(data);
  return data;
}

/* a phone photo is made small enough to send quickly (and for the model to read), keeping it sharp */
async function shrinkImage(file, max = 1800) {
  try {
    if (!/^image\//.test(file.type)) return file;
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    if (k === 1 && file.size < 1.5e6) return file;
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.85));
    return blob ? new File([blob], "photo.jpg", { type: "image/jpeg" }) : file;
  } catch (_) { return file; }
}

/* old entry points, kept so every button that names them still lands in the right place */
async function openTimetable() {
  if (S.isParent && !S.preview) return openPExams();
  const b = S.board ?? await loadBoard();
  const next = (b.exams ?? []).find((e) => e.exam_on && e.days_left >= 0) ?? (b.exams ?? [])[0];
  return next ? openTrack(next.family) : goLanding();
}

/* the AI balance as a waveform (24 Dec): the line is the balance day by day — it falls with use and jumps at a recharge;
   the bars along the bottom are what each day used; a green dot marks each recharge. Below it, each month in words. */
async function paintBalanceChart(box) {
  if (!box) return;
  const { data: h, error } = await sb.rpc("balance_history");
  if (error || !h) { box.innerHTML = `<div class="sub">Could not draw it: ${esc(error?.message ?? "no data")}</div>`; return; }
  box.innerHTML = balanceChartHtml(h);
}
function balanceChartHtml(h) {
  const rupee = (n) => "₹" + Math.round(Number(n ?? 0)).toLocaleString("en-IN");
  const days = h.days ?? [], months = h.months ?? [], recharges = (h.recharges ?? []).filter((r) => r.added > 0);
  if (!days.length) return `<div class="sub">Nothing used yet.</div>`;
  const W = 640, H = 170, L = 8, R = 8, T = 18, B = 22, n = days.length;
  const x = (i) => L + (n === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (n - 1));
  const bals = days.map((d) => d.balance).filter((v) => v != null).map(Number);
  const maxBal = Math.max(1, ...bals, ...recharges.map((r) => Number(r.entered)));
  const maxUse = Math.max(1, ...days.map((d) => Number(d.used)));
  const yB = (v) => T + (H - T - B - 34) * (1 - Number(v) / maxBal);          // the balance line: top part
  const useH = (v) => 30 * (Number(v) / maxUse);                               // the use bars: a 30px band at the bottom
  const barW = Math.max(1.5, Math.min(8, (W - L - R) / n - 1));
  const bars = days.map((d, i) => Number(d.used) > 0
    ? `<rect x="${(x(i) - barW / 2).toFixed(1)}" y="${(H - B - useH(d.used)).toFixed(1)}" width="${barW.toFixed(1)}" height="${useH(d.used).toFixed(1)}" fill="#C96442" opacity="0.75"/>` : "").join("");
  let path = "", on = false;
  days.forEach((d, i) => {
    if (d.balance == null) { on = false; return; }
    path += `${on ? "L" : "M"}${x(i).toFixed(1)},${yB(d.balance).toFixed(1)} `; on = true;
  });
  const lastI = days.map((d) => d.balance != null).lastIndexOf(true);
  const nowDot = lastI >= 0 ? `<circle cx="${x(lastI).toFixed(1)}" cy="${yB(days[lastI].balance).toFixed(1)}" r="4" fill="#1F1E1D"/>
      <text x="${(x(lastI) - 6).toFixed(1)}" y="${(yB(days[lastI].balance) - 8).toFixed(1)}" font-size="11" fill="#1F1E1D" text-anchor="end">${rupee(days[lastI].balance)} now</text>` : "";
  const dayIdx = Object.fromEntries(days.map((d, i) => [d.day, i]));
  const dots = recharges.map((r) => {
    const i = dayIdx[r.day]; if (i == null) return "";
    return `<circle cx="${x(i).toFixed(1)}" cy="${yB(r.entered).toFixed(1)}" r="4.5" fill="#4F7A4A"/>
      <text x="${Math.min(W - 40, x(i) + 6).toFixed(1)}" y="${(yB(r.entered) - 6).toFixed(1)}" font-size="11" fill="#4F7A4A">+${rupee(r.added)}</text>`;
  }).join("");
  const ticks = days.map((d, i) => ({ d, i })).filter(({ d, i }) => i === 0 || String(d.day).slice(8, 10) === "01")
    .map(({ d, i }) => `<line x1="${x(i).toFixed(1)}" y1="${T}" x2="${x(i).toFixed(1)}" y2="${H - B}" stroke="#E6E1D6"/>
      <text x="${(x(i) + 3).toFixed(1)}" y="${H - 6}" font-size="11" fill="#6B6A63">${new Date(d.day + "T00:00").toLocaleDateString("en-AU", { month: "short" })}</text>`).join("");
  const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" style="width:100%;height:auto;display:block" aria-labelledby="balT balD">
    <title id="balT">AI balance and use, day by day</title>
    <desc id="balD">The line is the estimated Sarvam balance each day; bars are rupees used each day; green dots are recharges.</desc>
    <line x1="${L}" y1="${H - B}" x2="${W - R}" y2="${H - B}" stroke="#E6E1D6"/>${ticks}${bars}
    ${path ? `<path d="${path}" fill="none" stroke="#1F1E1D" stroke-width="2" stroke-linejoin="round"/>` : ""}${nowDot}${dots}</svg>`;
  const legend = `<div class="balLegend"><span><i class="lgLine"></i>Balance</span><span><i class="lgBar"></i>Used each day</span><span><i class="lgDot"></i>Recharge</span></div>`;
  const rows = months.slice().reverse().map((m) => `<div class="cmpRow"><span>${esc(m.month)}</span>
      <span>used <b>${rupee(m.used)}</b>${Number(m.recharged) > 0 ? ` · recharged <b style="color:#4F7A4A">${rupee(m.recharged)}</b>` : ""}</span></div>`).join("");
  const noLine = !bals.length ? `<div class="sub">Enter your balance above and the line starts from today.</div>`
    : bals.length === 1 ? `<div class="sub">The balance line starts from the day you first entered it, and grows from here.</div>` : "";
  return svg + legend + noLine + `<div style="margin-top:8px">${rows}</div>`;
}

async function loadTraining() {
  // Help shows counts, so it re-reads the shared view rather than trusting an older copy
  await loadSync();
  const { data } = await sb.rpc("training_view");
  const v = data ?? {};
  const list = $("trainList"), ups = $("trainUploads");
  if (!list) return;
  const KIND = { official: "Official", popular: "Popular", uploaded: "Uploaded" };
  const rows = v.sources ?? [];
  const when = (d) => {
    if (!d) return "never read";
    const days = Math.round((Date.now() - new Date(d)) / 86400000);
    return days <= 0 ? "read today" : days === 1 ? "read yesterday" : `read ${days} days ago`;
  };
  // what each site gave (24 Dec): the passages she took, for which exam, and the questions written from it — kept,
  // waiting to be checked, or dropped. One read for the questions: site_questions().
  const { data: sq } = await sb.rpc("site_questions");
  const norm = (u) => String(u ?? "").toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/[?#].*$/, "").replace(/\/+$/, "");
  const hostOf = (u) => norm(u).split("/")[0];
  // each page of questions goes to the site whose address it starts with (the longest match, at a "/" boundary);
  // a page on a known host but under no listed address goes to that host's main site; anything else is "Other sites"
  const bySrc = {}, other = {};
  const add = (box, key, g) => {
    const t = (box[key] ??= { in_use: 0, waiting: 0, dropped: 0, exams: [] });
    t.in_use += g.in_use; t.waiting += g.waiting; t.dropped += g.dropped;
    t.exams = [...new Set([...t.exams, ...(g.exams ?? [])])];
  };
  (sq ?? []).forEach((g) => {
    const page = g.page ?? g.host;
    const cands = rows.map((x) => ({ x, u: norm(x.url) })).filter(({ u }) => u && (page === u || page.startsWith(u + "/")));
    let hit = cands.sort((a, b) => b.u.length - a.u.length)[0]?.x;
    if (!hit) hit = rows.filter((x) => hostOf(x.url) === g.host).sort((a, b) => norm(a.url).length - norm(b.url).length)[0];
    if (hit) add(bySrc, hit.id, g); else add(other, g.host, g);
  });
  const FAM = { aas: "AAS", edutest: "Edutest", amc: "AMC", icas: "ICAS", apsmo: "Olympiad", olympiad: "Olympiad", elms: "ELMS", general: "every exam" };
  const qLine = (q) => {
    if (!q) return "No questions written from it yet.";
    const bits = [q.in_use ? `<b>${q.in_use}</b> in use` : "", q.waiting ? `${q.waiting} waiting to be checked` : "", q.dropped ? `${q.dropped} dropped (failed the check)` : ""].filter(Boolean);
    return `Questions from it${(q.exams ?? []).length ? ` (${esc(q.exams.map((e) => FAM[e] ?? e).join(", "))})` : ""}: ${bits.join(" · ")}.`;
  };
  list.innerHTML = rows.length ? rows.map((x) => {
    const q = bySrc[x.id];
    const read = x.passages ? `took ${x.passages} passage${x.passages === 1 ? "" : "s"}${x.note ? ` (${esc(x.note)})` : ""} · ${when(x.last_read)}`
      : x.last_read ? `${when(x.last_read)} — nothing useful on it` : (x.active ? "could not be read yet — nothing taken from it" : "paused");
    return `
    <div class="srcRow">
      <span class="dot ${q?.in_use ? "green" : x.passages ? "green" : x.active ? "amber" : "grey"}"></span>
      <span class="srcName">${esc(x.name)}${x.found_by === "coach" ? ` <span class="chip" style="font-size:10.5px">found by her</span>` : ""}
        <span class="sub" style="display:block">${esc(KIND[x.kind] ?? x.kind)} · for ${esc(FAM[x.family] ?? x.family ?? "every exam")} · ${read}</span>
        <span class="sub" style="display:block">${qLine(q)}</span></span>
      ${S.isParent ? `<button class="mini" data-action="toggleTrainingSource" data-id="${x.id}" data-on="${x.active ? "1" : ""}">${x.active ? "Pause" : "Resume"}</button>` : ""}
    </div>`; }).join("") + (Object.keys(other).length ? `<div class="k" style="margin-top:12px">Other sites she wrote questions from</div>` +
      Object.entries(other).map(([h, q]) => `<div class="srcRow"><span class="dot ${q.in_use ? "green" : "grey"}"></span>
        <span class="srcName">${esc(h)}<span class="sub" style="display:block">${qLine(q)}</span></span></div>`).join("") : "")
    : `<div class="sub">No sources yet.</div>`;

  if (ups) ups.innerHTML = "";

  $("trainAdd").style.display = S.isParent ? "" : "none";

  const { data: st } = await sb.rpc("training_status");
  const k = st ?? {};
  // what the model has cost, in rupees, and what is left
  try {
    const { data: bal } = await sb.rpc("model_balance");
    const { data: limits } = await sb.rpc("usage_limits");
    S.limits = limits ?? {};
    if (bal && $("spendCard")) {
      const rupee = (n) => "₹" + Math.round(Number(n ?? 0)).toLocaleString("en-IN");
      const perFn = Object.entries(bal.calls_by_function ?? {})
        .map(([k, v]) => `${esc(k)} ${v}`).join(" · ") || "no calls today";
      const capCalls = Number(S.limits?.daily_call_cap ?? 400);
      const monthSpent = Number(bal.month?.inr ?? 0) * 1.18;
      const monthCap = Number(bal.month_cap_inr ?? 1000);
      const entered = Number(bal.balance_inr ?? 0);
      const setOn = bal.balance_set_at ? new Date(bal.balance_set_at).toLocaleDateString("en-AU", { day: "numeric", month: "short" }) : "";
      if ($("spendSum")) $("spendSum").textContent = entered ? `about ${rupee(bal.estimated_left_inr)} left` : "enter your balance";
      // Pooja, 24 Dec: the balance she enters, then what is used, then a month-by-month picture of use and recharges
      $("spendCard").innerHTML = `
        <label class="k" for="balIn" style="margin-bottom:6px;display:block">1 · Your Sarvam balance now</label>
        <div class="bar" style="gap:8px;flex-wrap:wrap;align-items:center">
          <span class="sub">₹</span>
          <input id="balIn" type="number" min="0" step="1" inputmode="decimal" placeholder="e.g. 850"
            style="width:120px;font:inherit;padding:8px;border:1px solid var(--line);border-radius:10px">
          <button class="mini" data-action="saveBalance">Save</button> <span class="sub" id="balMsg"></span>
        </div>
        <div class="sub" style="margin-top:4px">Copy it from dashboard.sarvam.ai → Billing whenever you top up. A figure higher than what
          was left is counted as a recharge.</div>
        <div class="k" style="margin:14px 0 6px">2 · Use</div>
        <div style="display:flex;gap:18px;flex-wrap:wrap;font-size:14px">
          <span><b style="font-size:19px">${entered ? rupee(bal.estimated_left_inr) : "—"}</b>
            <span class="sub">${entered ? `left (estimated — you entered ${rupee(entered)}${setOn ? ` on ${esc(setOn)}` : ""})` : "left — enter your balance above"}</span></span>
          <span><b style="font-size:19px">${rupee(monthSpent)}</b> <span class="sub">used this month</span></span>
          <span><b style="font-size:19px">${rupee(Number(bal.today?.inr ?? 0) * 1.18)}</b> <span class="sub">used today</span></span>
        </div>
        <div class="k" style="margin:14px 0 6px">3 · Month by month</div>
        <div id="balChart"><div class="sub">Loading…</div></div>
        <details style="margin-top:10px"><summary style="cursor:pointer"><span class="sub">How this is worked out</span></summary>
          <div class="sub" style="margin-top:8px">Sarvam does not let apps read your balance, so the app estimates it: the
            figure you enter, minus what it has counted since (Sarvam's published prices plus 18% GST). If Sarvam ever
            says the credit has run out, Ananya pauses, the strip at the top tells you, and Atharv is told to ask you to
            top it up. Limits: ${rupee(monthCap)} a month, ${rupee(S.limits?.daily_spend_cap_inr ?? 150)} a day,
            ${capCalls} AI calls a day (${bal.today?.calls ?? 0} so far today: ${perFn}).</div>
        </details>`;
      paintBalanceChart($("balChart"));
    }
  } catch (_) {}

  try { const { data: hb } = await sb.rpc("held_back_reasons"); S.heldBack = hb ?? []; }
  catch (e) { console.error("held back reasons failed:", e); S.heldBack = []; }

  const { data: jobs } = await sb.rpc("recent_jobs", { p_limit: 5 });
  S.queueRunning = (jobs ?? []).some((j) => j.status === "running");
  const jobLine = (jobs ?? []).map((j) => {
    const when = new Date(j.started_at).toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
    const d = j.detail ?? {};
    const tone = j.status === "failed" ? "#d64545" : j.status === "running" ? "#e6a817" : "#1f9d55";
    const gen = d.generated ?? d.train?.generated ?? 0;
    const fetched = d.fetched ?? d.train?.fetched ?? 0;
    const parts = [];
    if (gen > 0) parts.push(`wrote ${gen} question${gen === 1 ? "" : "s"}`);
    if (fetched > 0) parts.push(`read ${fetched} new source${fetched === 1 ? "" : "s"}`);
    if (!fetched && gen > 0) parts.push("nothing new to read");
    if (!gen && !fetched) parts.push("nothing new to do");
    const what = j.status === "failed"
      ? esc(String(j.error ?? "stopped without finishing").slice(0, 70))
      : esc(parts.join(" · "));
    return `<div style="display:flex;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid var(--line)">
      <span style="width:8px;height:8px;border-radius:50%;background:${tone};flex:none"></span>
      <span class="sub" style="min-width:96px">${esc(when)}</span>
      <span class="sub" style="flex:1">${esc(String(j.kind).replace("train:", ""))}</span>
      <span class="sub">${what}</span></div>`;
  }).join("");
  // no run log and no status box on the Bank screen any more

  // the same shape of card everywhere: a heading, then chips, then one bar
  const chip = (n, label, tone, tip) =>
    `<span class="chip ${tone}" title="${esc(tip ?? `${n} ${label}`)}"><b>${n}</b> ${esc(label)}</span>`;
  const servable = Number(S.sync?.totals?.questions ?? k.servable ?? 0);
  const cleared = Number(k.cleared ?? 0), prov = Number(k.provisional ?? 0);
  const draft = Number(k.draft ?? 0), failed = Number(k.failed ?? 0);
  const total = Math.max(1, cleared + prov + draft + failed);
  const pct = (n) => Math.round((n / total) * 100);

  // from where, and how far the checking has got — nothing else
  const fromFilesCount = Number(k.upload_questions ?? 0);
  const fromWeb = Math.max(0, Number(k.bank ?? servable + failed + draft) - fromFilesCount);
  const checked = cleared + prov + failed;
  const written = Math.max(1, checked + draft);
  const donePct = Math.round((checked / written) * 100);
  const leftToCheck = draft;
  const minutes = Math.ceil(leftToCheck / 3);   // the checker takes about three a minute

  // four states, one bar, one line of numbers. The meanings are one tap away.
  const STATE = [
    { n: cleared, word: "confirmed", tone: "#4F7A4A",
      means: "checked against the official material for its exam" },
    { n: prov, word: "usable", tone: "#8FAE86",
      means: "passed the check; no official material exists to confirm it" },
    { n: failed, word: "held back", tone: "#A94A38",
      means: "rejected by the check — never shown to him" },
    { n: draft, word: "waiting", tone: "#B07D2B",
      means: "written, not checked yet" },
  ];
  const live = STATE.filter((x) => Number(x.n) > 0);
  const pctOf = (n) => Math.round((Number(n) / written) * 100);

  const creditsOut = k.credits_empty_at && (Date.now() - new Date(k.credits_empty_at).getTime()) < 3600000;
  const state = creditsOut ? "stopped" : S.queueRunning ? "running" : "idle";

  const answersTotal = Number(k.answers_total ?? 0);
  const byCoach = Number(k.llm_answers ?? 0);
  const answerFromFiles = Math.max(0, answersTotal - byCoach);

  if ($("trainStore")) $("trainStore").innerHTML = `
    <div style="display:flex;align-items:baseline;gap:14px;flex-wrap:wrap">
      <span style="font-size:22px;font-weight:650">${written.toLocaleString()}</span>
      <span class="sub">questions · <b>${fromFilesCount}</b> from your files · <b>${fromWeb}</b> she found or wrote</span>
    </div>

    <div style="display:flex;height:10px;border-radius:999px;overflow:hidden;background:#EDE9DF;margin-top:10px">
      ${live.map((x) => `<div style="width:${pctOf(x.n)}%;background:${x.tone}"></div>`).join("")}
    </div>

    <div style="display:flex;gap:16px;flex-wrap:wrap;margin-top:10px;font-size:14px">
      ${live.map((x) => `<span><span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${x.tone};margin-right:6px"></span><b>${Number(x.n).toLocaleString()}</b> ${x.word}</span>`).join("")}
    </div>

    <div style="display:flex;gap:16px;flex-wrap:wrap;margin-top:6px;font-size:14px;color:#6B6A63">
      <span><b style="color:#1F1E1D">${answerFromFiles.toLocaleString()}</b> answers came with the question</span>
      <span><b style="color:#B07D2B">${byCoach.toLocaleString()}</b> worked out by the coach</span>
    </div>

    <div style="margin-top:12px;display:flex;align-items:center;gap:8px;padding:9px 11px;border-radius:10px;background:${state === "stopped" ? "#F8E7E2" : state === "running" ? "#EDF2E7" : "#FAF0DC"};border:1px solid ${state === "stopped" ? "#EBCBC1" : state === "running" ? "#D5E0CA" : "#EEDCB8"}">
      <span style="flex:none;width:9px;height:9px;border-radius:50%;background:${state === "stopped" ? "#A94A38" : state === "running" ? "#4F7A4A" : "#B07D2B"}"></span>
      <span style="font-size:13.5px;color:#3D3A34">
        ${state === "stopped"
          ? `The free AI has paused — checking waits. ${draft} waiting. It tries again by itself within the hour.`
          : state === "running"
            ? `Checking now · ${draft} to go${minutes ? ` · about ${minutes} min` : ""}`
            : draft
              ? `Idle · runs every 5 minutes · ${draft} waiting`
              : "Idle · nothing waiting"}
      </span>
    </div>

    <details style="margin-top:10px"><summary style="list-style:none;cursor:pointer">
      <span class="sub">What these mean</span></summary>
      <div style="margin-top:8px;display:grid;gap:6px">
        ${STATE.map((x) => `<div style="font-size:13.5px"><span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${x.tone};margin-right:7px"></span><b>${x.word}</b> <span class="sub">— ${x.means}</span></div>`).join("")}
        <div class="sub" style="font-size:13px">An answer worked out by the coach is marked on his screen and on the printout until it is checked.</div>
      </div>
    </details>`;
}



/* read the sources, keep your uploads, and check the bank */
/* she reads the sources on her own once a day, in the background, so nobody waits */
/* hand the work to the server, then nudge the worker. The request runs to completion
   even if this tab closes, so a half-finished job is no longer possible. */
async function enqueue(kind, payload) {
  try {
    await sb.rpc("enqueue_job", { p_kind: kind, p_payload: payload ?? {} });
    sb.functions.invoke("run-jobs", { body: {} }).catch(() => {});
  } catch (_) {}
}

async function autoTrain() {
  try {
    const { data: due } = await sb.rpc("train_due", { p_hours: 24 });
    if (!due) return;
    await enqueue("ingest");
    setTimeout(() => { if ($("trainList")) loadTraining(); }, 4000);
  } catch (_) {}
}

async function trainNow() {
  $("trainMsg").textContent = "Queued — reading your uploads, the sources, then the bank. This runs on the server, so you can leave this screen.";
  await enqueue("ingest");
  setTimeout(() => { $("trainMsg").textContent = "Running on the server — open Help again in a minute to see the result."; loadTraining(); }, 3000);
  return;
  const { data, error } = await sb.functions.invoke("train-coach", { body: { mode: "all" } });
  if (error) { $("trainMsg").textContent = "Could not train: " + error.message; return; }

  const f = data?.fetched ?? 0, u = data?.uploads ?? 0, v = data?.checked ?? 0;
  const bad = (data?.failed ?? []).length;
  const made = data?.generated ?? 0;
  $("trainMsg").textContent = `Done — kept ${u} upload${u === 1 ? "" : "s"}, read ${f} source${f === 1 ? "" : "s"}, wrote ${made} question${made === 1 ? "" : "s"}` +
    (v ? `, checked ${v} question${v === 1 ? "" : "s"}${bad ? `, held back ${bad}` : ""}.`
       : ", and there were no questions in the bank to check.");
  loadTraining();
}

/* she looks for more places to read, and only what answers is kept */
async function findSources() {
  $("trainMsg").textContent = "Looking for new sources… this takes a minute.";
  const { data, error } = await sb.functions.invoke("train-coach", { body: { mode: "discover" } });
  if (error) { $("trainMsg").textContent = "Could not look: " + error.message; return; }

  const added = data?.added ?? [];
  const proposed = data?.proposed ?? 0;
  $("trainMsg").textContent = added.length
    ? `Added ${added.length} of ${proposed} she suggested: ${added.map((a) => a.name).join(", ")}. They will be read on the next train.`
    : proposed
      ? `She suggested ${proposed}, but none answered or none were maths pages, so nothing was added.`
      : "She had nothing new to suggest.";
  if (added.length) {
    $("trainMsg").textContent += " Reading them now…";
    await sb.functions.invoke("train-coach", { body: { mode: "fetch" } }).catch(() => {});
    $("trainMsg").textContent += " done.";
  }
  loadTraining();
}

async function verifyBank() {
  $("trainMsg").textContent = "Checking the questions…";
  const { data } = await sb.functions.invoke("train-coach", { body: { mode: "verify" } });
  const n = data?.checked ?? 0, bad = (data?.failed ?? []).length;
  if (n === 0) {
    const { data: st } = await sb.rpc("training_status");
    $("trainMsg").textContent =
      `There are no questions in the bank to check yet. ` +
      `She has read ${st?.chunks ?? 0} passages from ${st?.web_docs ?? 0} sites, but reading material is not questions: ` +
      `questions arrive when you add a file or press Generate 20.`;
  } else {
    $("trainMsg").textContent = `Checked ${n} question${n === 1 ? "" : "s"}${bad ? `, held back ${bad} that cannot be answered as written` : ", all sound"}.`;
  }
  loadTraining();
}

async function addTrainingSource() {
  const name = $("trName").value.trim(), url = $("trUrl").value.trim();
  if (!name) { $("trMsg").textContent = "Give it a name."; return; }
  const { error } = await sb.rpc("add_training_source", { p_name: name, p_url: url, p_kind: "popular", p_family: "general" });
  if (error) { $("trMsg").textContent = error.message; return; }
  $("trName").value = ""; $("trUrl").value = ""; $("trMsg").textContent = "Added.";
  loadTraining();
}

async function toggleTrainingSource(id, on) {
  await sb.rpc("set_training_source_active", { p_id: Number(id), p_active: on });
  loadTraining();
}

async function openHelp() {
  // Help is his: how to talk to Ananya. A parent's equivalent is Settings.
  if (S.isParent && !S.preview) return openSettings();
  show("help");
}

/* the top bar: three places for a parent (Today · Bank · Settings), three for him (Home · Progress · Help).
   The place you are on is underlined; nothing else changes. */
function paintNav(view) {
  const signedIn = !!S.role || S.isParent !== undefined;
  const child = $("navChild"), parent = $("navParent");
  if (!child || !parent) return;
  const off = view === "signin" || view === "boot";
  // a parent previewing his screen gets his top bar, and the banner to come back
  parent.style.display = !off && S.isParent && !S.preview ? "flex" : "none";
  child.style.display = !off && (S.isParent === false || S.preview) ? "flex" : "none";
  $("previewBar")?.classList.toggle("hidden", !S.preview);
  // a parent who opens his screen sees his bar too, so they can come back
  document.querySelectorAll("[data-nav]").forEach((b) => b.classList.toggle("on", b.dataset.nav === view));
  void signedIn;
}

/* Bank: what is in it, what waits for review, the files and sources it came from */
async function openBank() {
  if (!S.isParent) return goHome();
  await goParent({ quiet: true });      // paints the exam counts and the files from the one read
  await ensureExamCounts();
  show("bank");
  renderPExams();
  renderAmbiguous();
  loadTraining();
  loadPapersToRead();
}


async function renderScans() {
  const box = $("scanList");
  if (!box) return;
  const { data: v, error } = await sb.rpc("scans_view");
  if (error) { box.innerHTML = `<div class="sub">Could not read them: ${esc(error.message)}</div>`; return; }
  const when = (t) => t ? new Date(t).toLocaleString("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "not yet";
  const f = v?.formats ?? {}, si = v?.sites, tp = v?.topup, reads = v?.reads ?? [], cron = v?.cron ?? {};
  const row = (name, what, schedule, last, result, run) => `
    <div style="padding:10px 0;border-bottom:1px solid var(--line)">
      <div class="bar" style="justify-content:space-between;align-items:baseline;gap:8px">
        <b>${esc(name)}</b>${run ? `<button class="ghost small" data-action="runScan" data-a0="${run}">Run now</button>` : ""}</div>
      <div class="sub">${esc(what)}</div>
      <div class="sub" style="margin-top:4px"><b>When:</b> ${esc(schedule)} · <b>Last:</b> ${esc(last)}</div>
      <div style="margin-top:4px;font-size:14px">${result}</div>
    </div>`;
  const fmtLast = cron["quest-learn-exams"]?.last_run && (!f.last_run || cron["quest-learn-exams"].last_run > f.last_run) ? cron["quest-learn-exams"].last_run : f.last_run;
  // 24 Dec: "a change is waiting for you" did not say what, or where to go. Now it says both, with the button there.
  const fmtResult = (f.exams ?? []).map((e) => e.waiting
      ? `<div class="needInline"><b>Needs you — ${esc(e.exam)}:</b> its official website now gives a different format (sections,
          minutes or number of questions) from the Exams page. Open that exam's card on Exams, read what changed, and press
          <b>Use it</b> (the plan and practice papers follow the new format) or <b>Keep ours</b>.
          <button class="go small" data-action="openFormats">Show me on Exams →</button></div>`
      : `${esc(e.exam)}: ${esc(e.note ?? "not checked yet")}`).join("<br>");
  const siteLast = si?.last_run ?? cron["quest-read-sites"]?.last_run;
  const siteResult = si ? `${si.read} of ${si.sites} sites read${si.failed ? `, ${si.failed} could not be opened${(si.failed_names ?? []).length ? ` (${esc(si.failed_names.join(", "))})` : ""}` : ""}${si.status === "failed" && si.error ? ` — ${esc(si.error)}` : ""}.` : "Not run yet.";
  const readResult = reads.length ? reads.map((r) => `${esc(r.title)}: ${r.stage === "done" ? `read — ${r.ready} ready, ${r.to_review} for you to review` : esc(r.detail ?? r.stage)}`).join("<br>") : "No files yet.";
  const topResult = tp ? `${esc(String(tp.exam ?? ""))}: asked for ${tp.asked}, wrote ${tp.made}${tp.reason ? ` — ${esc(tp.reason)}` : ""}.` : "Not needed yet.";
  box.innerHTML =
    row("Exam formats", "Reads each exam's official page and compares sections, minutes and questions with the Exams page. Unchanged pages cost nothing; a change waits for your yes.",
        "every Monday, about 7:15 am", when(fmtLast), fmtResult, "formats") +
    row("Websites Ananya reads", "Fetches the text of each site in Settings → Websites she reads, so her questions draw on it. No AI.",
        "every Monday, about 7:35 am", when(siteLast), siteResult, "sites") +
    row("Reading an upload", "Reads the paper and its answer key, then solves every question again and compares it with the key.",
        "straight after each upload", reads[0] ? when(reads[0].uploaded) : "not yet", readResult, "") +
    row("Keeping questions ready", "When any part of an exam has fewer than 15 questions he has not tried (3 prompts for writing), Ananya writes more for that part and checks each one — nearest exam first, two parts at a time.",
        "every hour, at about 23 past", tp ? when(tp.last_run) : "not yet", topResult, "");
  const waiting = (f.exams ?? []).filter((e) => e.waiting).length;
  if ($("scanSum")) $("scanSum").textContent = waiting ? `needs you: ${waiting} exam format${waiting === 1 ? "" : "s"} to decide` : "nothing needs you";
}

/* which exam he is inside, shown beside the title — and nothing on the home screen */
function paintExamTag(view) {
  const tag = $("ctxExam");
  if (!tag) return;
  // the bar above the chat already says which exam is running; a tag beside "Quest Coach" only went stale ("· Olympiad" while he talked about AAS)
  const inside = ["chapter", "track", "exam", "results"].includes(view ?? S.view);
  const fam = S.track ? (TRACKS.find((t) => t.id === S.track) ?? {}).name : "";
  if (!inside || !fam) { tag.classList.add("hidden"); tag.textContent = ""; return; }
  tag.textContent = " · " + fam;
  tag.classList.remove("hidden");
}

function show(id) {
  S.view = id;
  document.body.classList.toggle("watching", !!S.preview && id === "session");
  if (!(S.preview && id === "session")) clearInterval(S.watchTimer);
  if (!S.restoring) saveRoute();
  ["boot", "signin", "landing", "track", "session", "chapter", "exam", "results",
   "parent", "pchat", "dash", "journal", "formula", "paper", "help", "bank", "settings", "writing", "warmup"]
    .forEach((m) => { const el = $(m); if (el) el.classList.add("hidden"); });
  const signing = id === "signin";
  document.body.classList.toggle("signing", signing);
  if (!signing) document.body.style.background = "";   // back to plain white
  const want = $(id);
  if (!want) { console.warn("no screen called", id); return; }
  want.classList.remove("hidden");
  paintExamTag(id);
  paintIllos();
  paintNav(id);
  paintBackAnanya();
  window.scrollTo(0, 0);
}

const S = {
  track: "olympiad", plan: [], chat: [], qs: [], i: 0,
  chapter: null, chapterTitle: "", startedAt: 0, ticker: null, nudged: 0,
  examId: null, profile: null, readiness: [], ctx: null,
};

/* how each exam is introduced. Anything registered in exam_banks appears,
   whether or not it is listed here — this only supplies the friendly words. */
const TRACK_LOOK = {
  olympiad: { name: "Olympiad", school: "Chosen by his school", note: "The book's topics, then the contests" },
  amc:      { name: "AMC", school: "Australian Maths Competition", note: "Australian Maths Competition" },
  aas:      { name: "AAS", school: "Camberwell Grammar", note: "Scholarship test — the first one" },
  edutest:  { name: "Edutest", school: "Kilvington Grammar", note: "Scholarship test — a week after Camberwell" },
  icas:     { name: "ICAS", school: "ICAS Mathematics", note: "ICAS Mathematics" },
  elms:     { name: "ELMS", school: "Edutest · McKinnon Secondary College", note: "Enhanced Learning in Maths" },
};

let TRACKS = [
  { id: "olympiad", ...TRACK_LOOK.olympiad },
];

/* rebuilt from the database as soon as we know what exams exist */
function buildTracks(banks) {
  const seen = new Set();
  const out = [];
  const order = ["olympiad", "amc", "apsmo", "aas", "edutest", "icas", "elms"];
  const byFamily = {};
  (banks ?? []).forEach((b) => {
    const fam = (b.family ?? b.kind ?? "").toLowerCase();
    if (!fam) return;
    byFamily[fam] = byFamily[fam] ?? [];
    byFamily[fam].push({ kind: b.kind, exam: b.exam, school: b.school ?? "" });
  });

  Object.entries(byFamily).forEach(([fam, members]) => {
    const look = { ...(TRACK_LOOK[fam] ?? { name: fam, school: "", note: "" }) };
    const schools = members.map((m) => m.school).filter(Boolean);
    out.push({
      id: fam,
      ...look,
      // the family's own line if it has one, otherwise the schools beneath it
      school: look.school || (schools.length ? schools.join(" · ") : ""),
      members,
    });
  });
  out.sort((a, b) => (order.indexOf(a.id) + 99 * (order.indexOf(a.id) < 0)) - (order.indexOf(b.id) + 99 * (order.indexOf(b.id) < 0)));
  if (out.length) TRACKS = out;
  return TRACKS;
}

/* a figure is drawn without being asked for, when the words need one */
function needsFigure(text) {
  const t = String(text ?? "");
  if (/diagram in the paper|see the (diagram|figure)|shown (below|above)|in the figure|as shown/i.test(t)) return true;
  return /\b(diagram|figure|shape|grid|triangle|square|circle|rectangle|polygon|angle|graph|chart|table|number line|shaded|perimeter|area|volume|net|cube|pattern of|sequence of shapes|matches|sticks)\b/i.test(t);
}

/* a question taken from a paper carries that page: the figure is on it */
async function showPaperPage(box, q) {
  if (!box || !q?.paper_id) return false;
  box.innerHTML = `<div class="diagram" style="color:var(--mut);font-size:13px">Fetching the page…</div>`;
  const { data: row } = await sb.from("papers").select("path,title,pages").eq("id", q.paper_id).maybeSingle();
  if (!row) { box.innerHTML = ""; return false; }
  const { data: blob } = await sb.storage.from("papers").download(row.path);
  if (!blob) { box.innerHTML = ""; return false; }
  try {
    const pages = await pdfToImages(blob, 40);
    const want = Math.max(1, Math.min(pages.length, q.paper_page || 1));
    const url = URL.createObjectURL(pages[want - 1]);
    box.innerHTML = `<div class="diagram paperShot">
        <img src="${url}" alt="page ${want} of the paper">
      </div>
      <div class="hint" style="margin-top:4px">${esc(row.title)} · page ${want} of ${pages.length} — the figure is on this page.</div>`;
    return true;
  } catch (_) { box.innerHTML = ""; return false; }
}

/* the figure for a question, in order of what is most trustworthy:
   1. a drawing we made and that passed its own check
   2. our drawing, compared against the real figure — used only if it matches
   3. the real figure, cut out of the uploaded page
   4. the page itself, where the figure sits                                      */
/* the temples on the sign-in screen, with the credit their licence requires */
const TEMPLES = [
  { name: "Brihadeeswarar Temple", place: "Thanjavur, Tamil Nadu", file: "temple-1.jpg" },
  { name: "Brihadeeswarar Temple", place: "Thanjavur, Tamil Nadu", file: "temple-2.jpg" },
  { name: "Nandi and lingam, Lepakshi", place: "Lepakshi, Andhra Pradesh", file: "temple-3.jpg" },
  { name: "Nandi monolith, Lepakshi", place: "Lepakshi, Andhra Pradesh", file: "temple-4.jpg" },
  { name: "Temple shikhara", place: "north India", file: "temple-5.jpg" },
];

function paintTemple() {
  const band = $("artBand"), tag = $("templeTag");
  if (!band) return;
  const t = TEMPLES[Math.floor(Math.random() * TEMPLES.length)];
  band.style.backgroundImage = `url("./assets/temples/${t.file}")`;
  if (tag) tag.innerHTML = `<b>${esc(t.name)}</b><span>${esc(t.place)}</span>`;
}

/* the figure as it appears on the page, cropped by CSS — no drawing, no invention */
async function pageCrop(chapter, idx, boxId) {
  const el = document.getElementById(boxId);
  if (!el) return false;
  const { data } = await sb.rpc("figure_crop", { p_chapter: Number(chapter), p_idx: Number(idx) });
  if (!data || !data.path || !data.box) return false;
  const { data: pub } = sb.storage.from("papers").getPublicUrl(data.path);
  const url = pub?.publicUrl;
  if (!url) return false;
  const b = data.box;
  const w = Number(b.w ?? 0), h = Number(b.h ?? 0);
  if (!(w > 0.02 && h > 0.02)) return false;
  el.innerHTML = `<div style="width:100%;max-width:420px;aspect-ratio:${(w * 100).toFixed(1)}/${(h * 100).toFixed(1)};background-image:url('${url}');background-size:${(100 / w).toFixed(2)}% ${(100 / h).toFixed(2)}%;background-position:${(b.x / Math.max(0.0001, 1 - w) * 100).toFixed(2)}% ${(b.y / Math.max(0.0001, 1 - h) * 100).toFixed(2)}%;background-repeat:no-repeat;border:1px solid var(--line);border-radius:10px"></div>`;
  return true;
}

const FIGURES_FROM_BANK = true;

async function autoFigure(kind, key, targetId, prompt, existing, q) {
  const box = $(targetId);
  if (!box) return;

  if (existing) { box.innerHTML = `<div class="diagram">${existing}</div>`; return; }

  // Figures now come only from the question bank on GitHub (bank/figures), set in diagram_svg.
  // No figure is invented and no paper is downloaded: a question without one shows none.
  if (FIGURES_FROM_BANK) { box.innerHTML = ""; return; }

  const wantsFigure = q?.diagram_url || q?.diagram_box || q?.diagram_kind || needsFigure(prompt);
  const hasRealFigure = !!(q?.diagram_box && q?.paper_id);

  // the real figure, cut from the page it lives on (which may not be the question's page)
  const cut = hasRealFigure ? await cutFromPage(q) : null;

  if (wantsFigure) {
    box.innerHTML = `<div class="diagram" style="color:var(--mut);font-size:13.5px">Drawing the figure…</div>`;
    let svg = "";
    try {
      const { data } = await sb.functions.invoke("draw-figure", {
        body: {
          chapter: S.chapter, kind,
          n: kind === "example" ? key : null,
          idx: kind === "question" ? key : null,
          question: prompt,
        },
      });
      svg = data?.svg ?? "";
    } catch (_) { /* fall through */ }

    if (svg && !cut) { box.innerHTML = `<div class="diagram">${svg}</div>`; return; }

    if (svg && cut) {
      // does our drawing say the same thing as the paper's figure?
      box.innerHTML = `<div class="diagram" style="color:var(--mut);font-size:13.5px">Checking the figure…</div>`;
      let ok = true;
      try {
        const { data } = await sb.functions.invoke("check-figure", {
          body: { question: prompt, svg, crop: cut.b64 },
        });
        ok = data?.match !== false;
      } catch (_) { ok = false; }
      if (ok) { box.innerHTML = `<div class="diagram">${svg}</div>`; return; }
      // our drawing was not faithful: show the paper's own figure
      box.innerHTML = cut.html + `<div class="hint" style="margin-top:4px">The figure as it appears in the paper.</div>`;
      return;
    }

    if (svg) { box.innerHTML = `<div class="diagram">${svg}</div>`; return; }
  }

  if (cut) { box.innerHTML = cut.html; return; }

  if (q?.diagram_url) {
    const { data: signed } = await sb.storage.from("papers").createSignedUrl(q.diagram_url, 3600);
    if (signed?.signedUrl) {
      box.innerHTML = `<div class="diagram figureShot"><img src="${signed.signedUrl}" alt="the figure from the paper"></div>`;
      return;
    }
  }

  if (q?.paper_id) { if (await showPaperPage(box, q)) return; }

  box.innerHTML = "";
}

/* cut the figure out of the page it sits on — the question's page, or the next one */
async function cutFromPage(q) {
  try {
    const { data: row } = await sb.from("papers").select("path,title").eq("id", q.paper_id).maybeSingle();
    if (!row?.path) return null;
    const { data: blob } = await sb.storage.from("papers").download(row.path);
    if (!blob) return null;

    const pages = await pdfToImages(blob, 40);
    const want = Math.max(1, Math.min(pages.length, q.figure_page || q.paper_page || 1));
    const url = URL.createObjectURL(pages[want - 1]);

    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });

    const b = q.diagram_box ?? {};
    const sx = Math.max(0, Math.round((b.x ?? 0.05) * img.naturalWidth));
    const sy = Math.max(0, Math.round((b.y ?? 0.05) * img.naturalHeight));
    const sw = Math.max(40, Math.round((b.w ?? 0.9) * img.naturalWidth));
    const sh = Math.max(30, Math.round((b.h ?? 0.4) * img.naturalHeight));
    const pad = 10;
    const cw = Math.min(img.naturalWidth - sx, sw + pad * 2);
    const ch = Math.min(img.naturalHeight - sy, sh + pad * 2);

    const canvas = document.createElement("canvas");
    canvas.width = cw; canvas.height = ch;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(img, sx - pad, sy - pad, cw, ch, 0, 0, cw, ch);
    URL.revokeObjectURL(url);

    const b64 = canvas.toDataURL("image/png").split(",")[1];
    const dataUrl = canvas.toDataURL("image/png");
    return {
      b64,
      html: `<div class="diagram figureShot"><img src="${dataUrl}" alt="the figure from the paper"></div>`,
    };
  } catch (_) { return null; }
}

/* ---------------------------------------------------------- the flight --- */
/* Where he is in the season, drawn: stars, a flight path, planets for the real
   exams, a rocket at today. Everything comes from journey(). */
/* the road to his exams: one flat line from today to the last exam, a badge at each exam's date.
   Read from exam_board, so his Progress page and the parent's Today page show the same thing. */
function roadHtml(b, tappable) {
  const exams = (b?.exams ?? []).filter((e) => e.exam_on && e.days_left >= 0).sort((x, y) => x.days_left - y.days_left);
  if (!exams.length) return `<div class="sub">No exam dates yet.</div>`;
  const span = Math.max(30, exams[exams.length - 1].days_left);
  const at = (days) => 4 + (92 * days) / span;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  // month marks along the line
  const ticks = [];
  for (let m = new Date(today.getFullYear(), today.getMonth() + 1, 1); (m - today) / 86400000 <= span; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
    if (at((m - today) / 86400000) < 11) continue;   // too close to "Today" to read
    ticks.push(`<span class="rdTick" style="left:${at((m - today) / 86400000).toFixed(2)}%">${m.toLocaleDateString("en-AU", { month: "short" })}</span>`);
  }
  // badges that would sit on top of each other go up a level
  const lastAt = [];
  const pins = exams.map((e) => {
    const x = at(e.days_left);
    let lvl = 0;
    while (lastAt[lvl] !== undefined && x - lastAt[lvl] < 9) lvl++;
    lastAt[lvl] = x;
    const tip = `${e.name} · ${longDay(e.exam_on)} · ${e.days_left} days · ${e.strong} of ${e.total} topics strong`;
    return { lvl, html: `<${tappable ? "button" : "div"} class="rdPin" ${tappable ? `data-action="openTrack" data-a0="${esc(e.family)}"` : ""}
        title="${esc(tip)}" style="left:${x.toFixed(2)}%;--lvl:LVL">
        <span class="badge sm" style="background:${esc(e.colour)}">${esc(e.badge)}</span><span class="rdDays">${e.days_left}d</span></${tappable ? "button" : "div"}>` };
  });
  const levels = Math.max(...pins.map((p) => p.lvl)) + 1;
  const next = exams[0];
  return `<div class="road" style="height:${44 + levels * 50}px">
      <div class="rdLine"></div>
      <span class="rdToday" title="Today"></span><span class="rdTick rdNow" style="left:0">Today</span>
      ${ticks.join("")}
      ${pins.map((p) => p.html.replace("LVL", String(p.lvl))).join("")}
    </div>
    <div class="sub" style="margin-top:6px">Next: <b>${esc(next.name)}</b> in ${next.days_left} day${next.days_left === 1 ? "" : "s"} ·
      ${exams.length} exam${exams.length === 1 ? "" : "s"} in the next ${Math.round(span / 30)} months</div>`;
}


/* ------------------------------------------------------------- the pad --- */
/* The iPad's own keyboard covers the whole screen, so we bring our own: three
   short rows, half the height, and the question stays visible above it. */
let padTarget = null, padKind = "num", padShift = false;

const PAD_KEYS = {
  // numbers and maths signs: what he types is what the marking reads (the minus key types "-")
  num: [
    ["7", "8", "9", "÷", "⌫"],
    ["4", "5", "6", "×", "("],
    ["1", "2", "3", "-", ")"],
    ["0", ".", "/", "+", "="],
    [":", "%", "²", ",", "done"],
  ],
  text: [
    ["q","w","e","r","t","y","u","i","o","p"],
    ["a","s","d","f","g","h","j","k","l"],
    ["z","x","c","v","b","n","m","'"],
  ],
};

/* a laptop has a real keyboard; the pad is for a finger on a tablet */
function onLaptop() {
  const coarse = window.matchMedia?.("(pointer: coarse)")?.matches ?? false;
  const touchPoints = navigator.maxTouchPoints ?? 0;
  return !coarse && touchPoints === 0;      // no finger, so there is a real keyboard
}

function openPad(el, kind) {
  if (onLaptop()) {
    el.readOnly = false;
    el.setAttribute("inputmode", kind === "num" ? "decimal" : "text");
    el.focus();
    return;
  }
  padTarget = el;
  padKind = kind ?? "num";
  $("pad").classList.remove("hidden");
  $("pad").setAttribute("aria-hidden", "false");
  document.body.classList.add("padOpen");
  $("padWho").textContent = kind === "num" ? "Your answer" : "Type to Ananya";
  paintPad();
  // the pad sits at the bottom, so nothing needs to move; just keep the box visible
  const y = window.scrollY;
  setTimeout(() => { if (Math.abs(window.scrollY - y) > 4) window.scrollTo(0, y); }, 80);
}

function closePad() {
  document.body.classList.remove("padOpen");
  $("pad")?.classList.add("hidden");
  $("pad")?.setAttribute("aria-hidden", "true");
  padTarget = null;
}

function paintPad() {
  const rows = PAD_KEYS[padKind].map((row) => row.map((k) => {
    const label = k === "⌫" ? "⌫" : k === "done" ? "Done" : k === " " ? "space" : k === "-" ? "−" : (padShift && /^[a-z]$/.test(k) ? k.toUpperCase() : k);
    const wide = k === "done" ? " wide" : k === "⌫" ? " del" : "";
    return `<button class="pk${wide}" data-action="padKey" data-a0="${k}">${esc(label)}</button>`;
  }).join(""));

  // each pad switches to the other one, and both can clear the box
  const extras = padKind === "text"
    ? [`<button class="pk on" data-action="padSwitch" data-a0="num" title="Numbers and maths signs">123</button>`,
       `<button class="pk space" data-action="padKey" data-a0=" ">space</button>`,
       `<button class="pk${padShift ? " on" : ""}" data-action="padShift">⇧</button>`,
       `<button class="pk del" data-action="padKey" data-a0="⌫">⌫</button>`,
       `<button class="pk del" data-action="padClear">Clear</button>`,
       `<button class="pk wide" data-action="padDone">Done</button>`]
    : [`<button class="pk on" data-action="padSwitch" data-a0="text" title="Letters">abc</button>`,
       `<button class="pk space" data-action="padKey" data-a0=" ">space</button>`,
       `<button class="pk del" data-action="padClear">Clear</button>`];

  const body = padKind === "num"
    ? `<div class="pkGrid">${rows.join("")}</div>`
    : rows.map((r) => `<div class="pkRow">${r}</div>`).join("");
  $("padKeys").innerHTML = body + (extras.length ? `<div class="pkRow">${extras.join("")}</div>` : "");
}

function growSay(el) {
  const y = window.scrollY;
  el.style.height = "auto";
  el.style.height = Math.min(140, Math.max(48, el.scrollHeight)) + "px";
  if (window.scrollY !== y) window.scrollTo(0, y);   // the box grows, the page does not move
}

function padKey(k) {
  if (!padTarget) return;
  if (k === "⌫") {
    padTarget.value = padTarget.value.slice(0, -1);
  } else if (k === "done") {
    return padDone();
  } else {
    const ch = padShift && /^[a-z]$/.test(k) ? k.toUpperCase() : k;
    padTarget.value += ch;
    if (padShift) { padShift = false; paintPad(); }
  }
  padTarget.dispatchEvent(new Event("input", { bubbles: true }));
  if (padTarget.id === "say") growSay(padTarget);
}

/* the escape hatch: hand this one field to the iPad's own keyboard */
function useSystemKeyboard() {
  const el = padTarget;
  closePad();
  if (!el) return;
  el.removeAttribute("readonly");
  el.focus();
  el.addEventListener("blur", () => el.setAttribute("readonly", "readonly"), { once: true });
}

/* ---- the scratch pad: he writes with his finger, Quest reads it (read-scribble) and puts it in the box ---- */
const SCR = { target: null, strokes: [], cur: null, busy: false };
function openScribble(targetId) {
  closePad();
  SCR.target = targetId === "say" ? "say" : "ans";
  SCR.strokes = []; SCR.cur = null;
  $("scribbleWho").textContent = SCR.target === "ans" ? "Write your answer with your finger" : "Write or draw with your finger";
  $("scribbleDrawBtn")?.classList.toggle("hidden", SCR.target !== "say");   // a drawing goes to Ananya, in the chat
  $("scribbleSaid").textContent = "";
  $("scribble").classList.remove("hidden"); $("scribble").setAttribute("aria-hidden", "false");
  document.body.classList.add("scribbleOpen");
  const c = $("scribbleCanvas");
  const r = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
  const g = c.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawScribble();
  if (!c.dataset.wired) {
    c.dataset.wired = "1";
    const at = (e) => { const b = c.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    c.addEventListener("pointerdown", (e) => { e.preventDefault(); c.setPointerCapture?.(e.pointerId); SCR.cur = [at(e)]; SCR.strokes.push(SCR.cur); drawScribble(); });
    c.addEventListener("pointermove", (e) => { if (!SCR.cur) return; e.preventDefault(); SCR.cur.push(at(e)); drawScribble(); });
    const end = () => { SCR.cur = null; };
    c.addEventListener("pointerup", end); c.addEventListener("pointercancel", end); c.addEventListener("pointerleave", end);
  }
}
function drawScribble(g = $("scribbleCanvas").getContext("2d"), w, h, dx = 0, dy = 0, k = 1) {
  const c = $("scribbleCanvas");
  if (w === undefined) { g.clearRect(0, 0, c.width, c.height); }
  g.strokeStyle = "#1F1E1D"; g.lineWidth = 5 * k; g.lineCap = "round"; g.lineJoin = "round";
  for (const st of SCR.strokes) {
    g.beginPath();
    st.forEach(([x, y], i) => { const X = (x - dx) * k, Y = (y - dy) * k; if (i) g.lineTo(X, Y); else { g.moveTo(X, Y); g.lineTo(X + 0.1, Y + 0.1); } });
    g.stroke();
  }
}
function closeScribble() {
  $("scribble")?.classList.add("hidden"); $("scribble")?.setAttribute("aria-hidden", "true");
  document.body.classList.remove("scribbleOpen");
}
/* only the writing, cut to its edges on white, so it reads well */
function scribbleImage() {
  const pts = SCR.strokes.flat();
  if (!pts.length) return null;
  const pad = 24, xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad, w = Math.max(...xs) + pad - x0, h = Math.max(...ys) + pad - y0;
  const k = Math.min(3, 900 / Math.max(w, h));
  const out = document.createElement("canvas"); out.width = Math.round(w * k); out.height = Math.round(h * k);
  const g = out.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, out.width, out.height);
  drawScribble(g, w, h, x0, y0, k);
  return new Promise((res) => out.toBlob(res, "image/png"));
}
async function scribbleUse() {
  if (SCR.busy) return;
  const blob = await scribbleImage();
  if (!blob) { $("scribbleSaid").textContent = "Write something first."; return; }
  SCR.busy = true; $("scribbleUseBtn").disabled = true; $("scribbleSaid").textContent = "Reading it…";
  try {
    const { data: { user } } = await sb.auth.getUser();
    const path = `${user.id}/scribble-${Date.now()}.png`;
    const up = await sb.storage.from("working").upload(path, blob, { upsert: true, contentType: "image/png" });
    if (up.error) throw new Error(up.error.message);
    const { data, error } = await sb.functions.invoke("read-scribble", { body: { path, kind: SCR.target === "ans" ? "answer" : "chat" } });
    if (error || data?.error) throw new Error(data?.error || error.message);
    if (!data?.text) { $("scribbleSaid").textContent = "I could not read that — write it a bit bigger and try again."; return; }
    const box = $(SCR.target);
    box.value = SCR.target === "say" && box.value.trim() ? `${box.value.trim()} ${data.text}` : data.text;
    box.dispatchEvent(new Event("input", { bubbles: true }));
    closeScribble();
    if (SCR.target === "ans") {
      const fb = $("qfb");
      if (fb && !/fb (right|wrong)/.test(fb.innerHTML)) fb.innerHTML = `<div class="sub">${data.sure ? `I read <b>${esc(data.text)}</b>. Tap Check — or write it again if that is not it.`
        : `I am not sure I read it right: <b>${esc(data.text)}</b>. If that is not it, tap ✕ and write it again.`}</div>`;
    } else {
      growSay(box);
      const st = $("micState"); if (st) { st.style.display = ""; st.textContent = data.sure ? "Check it, then tap send." : "I am not sure I read every word — check it, then tap send."; }
    }
  } catch (e) {
    $("scribbleSaid").textContent = "That did not work — try again in a moment.";
  } finally { SCR.busy = false; $("scribbleUseBtn").disabled = false; }
}

/* he draws a diagram (a bar model, a number line, a shape) to show how he understands a question: it is described
   exactly as drawn, shown in the chat, and Ananya judges his understanding from it (rule 28 — Pooja, 22 Dec) */
async function scribbleDrawing() {
  if (SCR.busy) return;
  const blob = await scribbleImage();
  if (!blob) { $("scribbleSaid").textContent = "Draw something first."; return; }
  SCR.busy = true; $("scribbleDrawBtn").disabled = true; $("scribbleSaid").textContent = "Looking at your drawing…";
  try {
    const { data: { user } } = await sb.auth.getUser();
    const path = `${user.id}/drawing-${Date.now()}.png`;
    const up = await sb.storage.from("working").upload(path, blob, { upsert: true, contentType: "image/png" });
    if (up.error) throw new Error(up.error.message);
    const { data, error } = await sb.functions.invoke("read-scribble", { body: { path, kind: "drawing" } });
    if (error || data?.error) throw new Error(data?.error || error.message);
    if (!data?.text) { $("scribbleSaid").textContent = "I could not make that out — draw it a bit bigger and try again."; return; }
    closeScribble();
    // his drawing in the chat, as he drew it
    const d = bubble("me", "My drawing:");
    const img = document.createElement("img");
    img.src = URL.createObjectURL(blob); img.alt = "His drawing"; img.className = "drawingThumb";
    d.appendChild(img); stickBottom();
    const said = `I drew it for you. What my drawing shows: ${data.text}`;
    keepChat("atharv", `✎ My drawing — ${data.text}`, "child");
    S.chat.push({ role: "atharv", text: said });
    bubble("think", "…");
    const reply = await callCoach({ mode: "reply", note: `He has just sent a DRAWING from the scratch pad (rule 28 — a drawing to show his understanding). A careful reader describes it exactly as drawn: "${data.text}". Judge what it shows about his understanding of the idea in the question you were on — not its neatness. Name one thing in it that is right; if the idea is wrong or missing, point to that one part with one question (never the answer). If it shows he has the idea, say so and set the next step.` });
    document.querySelector(".msg.think")?.remove();
    if (reply) { const rd = bubble("coach", reply, replySpoken); practiceClock(rd, reply); S.chat.push({ role: "coach", text: reply }); }
    else bubble("coach", S.lastCoachWhy || "I could not reach the coach just then. Try again in a moment.");
  } catch (e) {
    $("scribbleSaid").textContent = "That did not work — try again in a moment.";
  } finally { SCR.busy = false; const b = $("scribbleDrawBtn"); if (b) b.disabled = false; }
}

/* empty the box the pad is typing into (or the one a clear button names) */
function padClear(el) {
  const box = el ?? padTarget;
  if (!box) return;
  box.value = "";
  box.dispatchEvent(new Event("input", { bubbles: true }));
  if (box.id === "say") growSay(box);
}
function clearField(id) {
  padClear($(id));
  const st = $("micState"); if (id === "say" && st) st.textContent = "";
}

function padDone() {
  const el = padTarget;
  closePad();
  if (!el) return;
  if (el.id === "say") sendMe();
  else if (el.id === "ans") check();
  el.blur();
}

/* tapping anywhere else puts the pad away */
document.addEventListener("pointerdown", (e) => {
  if (!$("pad") || $("pad").classList.contains("hidden")) return;
  if (e.target.closest("#pad") || e.target.closest("input") || e.target.closest("#micBtn")) return;
  closePad();
});

/* ---------------------------------------------------------- formatting --- */
/* Turns a method into steps: numbers in a tinted chip, operators in colour,
   one line per step, indented under a small number. */
function rich(text) {
  let t = String(text ?? "").trim();
  if (!t) return "";

  // escape first, then turn numeric entities back into characters so the
  // number highlighter cannot eat "&#39;" and mangle it
  t = esc(t).replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)));

  // operators first, then numbers: the tags the second pass adds contain "=" and
  // would otherwise be mangled by the first
  const decorate = (x) => x
    .replace(/([×÷+\-−=≈%])/g, '<span class="op">$1</span>')
    .replace(/(\d{1,2}:\d{2}|\d[\d,\s]*\d|\d)/g, (m) => `<span class="num">${m.trim()}</span>`);

  const parts = t.split(/\s*(?:→|=>|;\s+|\.\s+(?=[A-Z0-9£$]))\s*/).filter(Boolean);
  if (parts.length <= 1) return `<div class="work">${decorate(t)}</div>`;
  return `<ol class="steps">${parts.map((x) => `<li>${decorate(x)}</li>`).join("")}</ol>`;
}



/* everything he might need, in the conversation itself */
function paintActions() {
  const box = $("chatActions");
  if (!box) return;
  const btns = [];
  const c = S.ctx ?? {};

  // a placement only ever appears until he has been placed once
  if (c.placement_due && !S.script?.length) btns.push(`<button class="go small" data-action="startPlacement">Check where I am</button>`);

  // the chapter the coach has just sent him to
  const plan = S.planAction;
  if (plan?.chapter && plan.action === "quest" && !S.script?.length) {
    const t = (TRACKS.find((x) => x.id === S.track) ?? {});
    btns.push(`<button class="go small" data-action="startChapter" data-a0="${plan.chapter}">${esc(plan.title ? `Start ${plan.title}` : "Start")} →</button>`);
    btns.push(`<button class="ghost small" data-action="skipChapter" data-a0="${plan.chapter}"
      title="Not this one? She will offer two other chapters, then decide.">Skip this chapter</button>`);
  }

  if (c.mock?.due) btns.push(`<button class="go small" data-action="startMock">Paper is due — sit it</button>`);

  if (S.script && S.si < S.script.length) btns.push(`<button class="ghost small" data-action="advance">Skip this one</button>`);
  if (S.chapter && S.script?.length && S.si >= S.script.length) btns.push(`<button class="ghost small" data-action="startQuiz">Chapter quiz</button>`);
  box.innerHTML = btns.join("");
  // nothing to tap in the conversation: these live in "What's next ▾" (and he can just say them to Ananya)
  S.menuActions = btns;
  if (!$("nextMenu")?.classList.contains("hidden")) paintNextMenu();
}

/* ---- the top of the session: what he is doing (exam · topic · question), how far, what is next ---- */
const EXAM_CHIP = { aas: "AAS", edutest: "Edutest", olympiad: "Olympiad", amc: "AMC", icas: "ICAS", elms: "ELMS", apsmo: "APSMO" };
function paintDoing() {
  const t = $("doingText"); if (!t) return;
  const ex = $("doingExam"), sub = $("doingSub"), bar = $("doingBar"), prog = $("doingProg");
  const chip = EXAM_CHIP[String(S.track ?? "").toLowerCase()] ?? "";
  ex.textContent = chip; ex.classList.toggle("hidden", !chip);
  const qs = (S.script ?? []).map((x, i) => ({ ...x, i })).filter((x) => x.type === "question");
  if (qs.length && S.si < (S.script ?? []).length) {
    const nth = qs.filter((x) => x.i <= S.si).length || 1;
    const right = qs.filter((x) => x.i < S.si && x.data?.lastOk).length;
    t.textContent = `${S.chapterTitle || "Practice"} · Question ${Math.min(nth, qs.length)} of ${qs.length}`;
    sub.textContent = nth > 1 ? `${right} right so far` : "Let's go";
    prog.classList.remove("hidden");
    bar.style.width = `${Math.round(((nth - 1) / qs.length) * 100)}%`;
  } else {
    const next = (S.todayPlan?.items ?? []).find((x) => !x.finished);
    t.textContent = qs.length ? `${S.chapterTitle || "Practice"} · done` : `Talking with ${COACH}`;
    sub.textContent = next ? `Next today: ${next.title}` : "";
    prog.classList.toggle("hidden", !qs.length);
    bar.style.width = qs.length ? "100%" : "0%";
  }
}
async function toggleNext() {
  const m = $("nextMenu"), b = $("nextBtn"); if (!m) return;
  const open = m.classList.contains("hidden");
  m.classList.toggle("hidden", !open); b?.setAttribute("aria-expanded", String(open));
  if (b) b.textContent = open ? "What’s next ▴" : "What’s next ▾";
  if (!open) return;
  m.innerHTML = `<div class="sub">Working out today's plan…</div>`;
  if (!S.todayPlan) { const { data } = await sb.rpc("today_plan"); if (data) S.todayPlan = data; }
  paintNextMenu();
}
function paintNextMenu() {
  const m = $("nextMenu"); if (!m) return;
  const items = S.todayPlan?.items ?? [];
  // what he is doing now, even when it is not on today's plan (Ananya chose it): always shown first
  const qs = (S.script ?? []).filter((x) => x.type === "question");
  const doingNow = qs.length && S.si < (S.script ?? []).length;
  const title = S.chapterTitle || "Practice";
  const inPlan = doingNow && items.find((x) => !x.finished && String(x.title ?? "").toLowerCase().includes(title.toLowerCase().slice(0, 12)));
  const now = doingNow ? inPlan : items.find((x) => !x.finished);
  const chip = EXAM_CHIP[String(S.track ?? "").toLowerCase()] ?? "";
  const nowRow = doingNow && !inPlan ? `<div class="nstep isNow"><span class="ndot n-now">▶</span><div><b>${esc(chip ? `${chip} · ${title}` : title)}</b>
      <span class="sub">· now · ${qs.length} questions</span><div class="nwhy">not on today's plan — ${COACH} chose it from your conversation</div></div></div>` : "";
  const rows = items.map((it, i) => {
    const st = it.finished ? "done" : it === now ? "now" : "later";
    const prog = it.target > 1 ? ` · ${Math.min(it.done ?? 0, it.target)} of ${it.target}` : "";
    return `<div class="nstep ${st === "now" ? "isNow" : ""}"><span class="ndot n-${st}">${st === "done" ? "✓" : st === "now" ? "▶" : i + 1}</span>
      <div><b>${esc(it.title)}</b> <span class="sub">· ${st === "now" ? "now · " : ""}about ${it.minutes} min${prog}</span>
      ${it.why && (S.isParent || S.preview) ? `<div class="nwhy">${esc(it.why)}</div>` : ""}</div></div>`;   // the reasons are the parent's (audit 23 Dec)
  }).join("");
  const extra = (S.menuActions ?? []).join("");
  const pend = S.pendingResume ? pendingFacts(S.pendingResume) : null;
  const pendRow = pend ? `<div class="nstep isNow"><span class="ndot n-now">↺</span><div><b>${esc(pend.name)}</b>
      <span class="sub">· from last time · question ${pend.at} of ${pend.qs}</span><div class="nwhy">left half-way last time — first, before today's plan</div></div></div>` : "";
  const pk = readParked();
  const pkF = pk ? pendingFacts(pk) : null;
  const parkRow = pkF ? `<div class="nstep"><span class="ndot n-later">↺</span><div><b>${esc(pkF.name)}</b>
      <span class="sub">· put aside · question ${pkF.at} of ${pkF.qs}</span><div class="nwhy">we come back to this as soon as the current thing is done</div></div></div>` : "";
  m.innerHTML = `<div class="nhead">Today’s plan</div>${pendRow}${nowRow}${parkRow}${rows || `<div class="sub">Nothing planned today.</div>`}
    <div class="sub" style="margin-top:8px">Want to change the order? Just tell ${COACH}.</div>
    ${extra ? `<div class="nextExtra">${extra}</div>` : ""}`;
}

/* she sends him to a chapter; when he is done he comes back to her */
async function startChapter(n, atIdx) {
  S.startAt = atIdx ? Number(atIdx) : null;
  await startSolo(n);
  S.returnToCoach = true;
}

/* out of a topic and back to the shelf it came from */
async function backToTopics() {
  clearInterval(S.budgetTimer);
  $("budgetBar")?.classList.add("hidden");
  $("backToTabs")?.classList.add("hidden");
  S.script = []; S.si = 0; S.workMode = null; S.returnToCoach = false;
  $("chatWrap").innerHTML = "";
  const track = S.track ?? S.chapter ?? null;
  if (track) await openTrack(track); else show("landing");
}

async function backToCoach() {
  S.returnToCoach = false;
  const done = (S.script ?? []).slice(0, S.si).filter((x) => x.type === "question").length;
  const right = (S.script ?? []).slice(0, S.si).filter((x) => x.type === "question" && x.data?.lastOk).length;
  show("session");
  const note = `He has just finished chapter ${S.chapter} on his own — ${done} questions. Assess how he did and tell him what is next, in two or three lines.`;
  const reply = await callCoach({ mode: "reply", note });
  if (reply) bubble("coach", reply, replySpoken);
  S.script = []; S.si = 0;
  paintActions();
}


/* --------------------------------------------------------------- mic --- */
/* Two ways to speak. Answering: he says "submit" and it is marked. Thinking
   aloud: the microphone stays open, and every time he pauses she answers him —
   no word needed, because he is talking to her, not answering. */
const MAX_LISTEN_MS = 5 * 60 * 1000;
const THINK_QUIET_MS = 2500;

let micArmed = false, listening = false, recog = null;
let heard = "";
let thinkMode = false, thinkBuf = "", thinkTimer = null;

/* The iPad hears "8" as "ate", "hey", "eat"… When he says a number on its own, the words become digits, and of the
   iPad's alternative hearings the one that is a number wins. Longer sentences are left alone (Ananya reads them). */
const SAY_UNITS = { zero: 0, nought: 0, one: 1, won: 1, two: 2, to: 2, too: 2, three: 3, tree: 3, free: 3, four: 4, for: 4, fore: 4,
  five: 5, fife: 5, six: 6, sex: 6, sicks: 6, seven: 7, eight: 8, ate: 8, eat: 8, hate: 8, ait: 8, nine: 9, nein: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const SAY_TENS = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
function spokenDigits(text) {
  let t = String(text ?? "").toLowerCase().replace(/[,!?]/g, " ").replace(/\b(um+|uh+|er+|hmm+|so|okay|ok|it'?s|it is|i think|the answer is|answer|is|equals)\b/g, " ")
    .replace(/\s+/g, " ").trim().replace(/\.$/, "");
  if (!t) return null;
  if (/^-?\d+(\.\d+)?(\/\d+)?$/.test(t)) return t;
  const neg = /^(minus|negative) /.test(t); if (neg) t = t.replace(/^(minus|negative) /, "");
  const [whole, frac] = t.split(/ point /);
  const words = whole.replace(/-/g, " ").split(" ").filter((w) => w && w !== "and" && w !== "a");
  let total = 0, cur = 0, started = false;
  // "twenty" + "eight" = 28 and "100" + "50" = 150 (also when the iPad sent them as two pieces), but "3 4" is not 7
  const add = (v) => {
    if (!started) { cur = v; started = true; return true; }
    if (v < 10 && cur % 10 === 0 && cur % 100 !== 0) { cur += v; return true; }
    if (v < 100 && cur > 0 && cur % 100 === 0) { cur += v; return true; }
    return false;
  };
  for (const w of words) {
    if (/^\d+$/.test(w)) { if (!add(Number(w))) return null; }
    else if (w in SAY_UNITS) { if (!add(SAY_UNITS[w])) return null; }
    else if (w in SAY_TENS) { if (!add(SAY_TENS[w])) return null; }
    else if (w === "hundred") { cur = (cur || 1) * 100; started = true; }
    else if (w === "thousand") { total += (cur || 1) * 1000; cur = 0; started = false; }
    else return null;                       // a word that is not a number: not a number phrase
  }
  if (!words.length) return null;
  let out = String(total + cur);
  if (frac !== undefined) {
    const ds = frac.split(" ").map((w) => (/^\d$/.test(w) ? w : w in SAY_UNITS && SAY_UNITS[w] < 10 ? String(SAY_UNITS[w]) : null));
    if (!ds.length || ds.includes(null)) return null;
    out += "." + ds.join("");
  }
  return (neg ? "-" : "") + out;
}
/* of the iPad's hearings of one stretch of speech, a number said on its own beats a word that sounds like it */
function bestHearing(result) {
  const alts = [...Array(result.length).keys()].map((i) => result[i].transcript);
  const top = alts[0] ?? "";
  if (spokenDigits(top) !== null) return top;
  if (top.trim().split(/\s+/).length <= 3) for (const a of alts.slice(1)) if (spokenDigits(a) !== null) return a;
  return top;
}

const SUBMIT_WORDS = /\b(submit|send it|send|done|finished|that'?s it)\b[.!]?\s*$/i;
/* "I'm not done", "almost finished", "how many did you send" must not send his half-said answer */
function isSubmitSpeech(text) {
  const t = String(text || "").trim();
  if (!SUBMIT_WORDS.test(t)) return false;
  const before = t.replace(SUBMIT_WORDS, "").trim();
  if (/\b(not|n't|almost|nearly|never|yet|haven'?t|wasn'?t|isn'?t|you|did|didn'?t|are|is it|when|if)\s*$/i.test(before)) return false;
  if (/\b(when|if|once|after|until|before)\b(\s+\S+){0,2}\s*$/i.test(before)) return false;   // "when I'm done"
  return true;
}
/* he thinks slowly and out loud: a pause after "and", "so", "times", a lone number or "um" means he is not finished */
function thinkWait(text) {
  const t = String(text || "").trim().toLowerCase();
  if (/\b(and|so|then|because|but|um+|uh+|er+|hmm+|like|plus|minus|times|divided|by|over|equals|is|of|the|a|wait|hold on|let me|i think)\s*$/.test(t)) return 7000;
  if (/\d\s*$/.test(t) && !/\b(answer|it'?s|is)\s+\S+\s*$/.test(t)) return 5000;
  return 4000;
}
/* only filler or a few stray words (the TV, his sister) is not a turn */
function isFillerOnly(text) {
  return /^(\s*(um+|uh+|er+|hmm+|ah+|oh+|okay|ok|so|like|yeah|wait|hold on|the|a|and)[\s,.!?]*)*$/i.test(String(text || ""));
}

function paintMic() {
  const m = $("micBtn"), st = $("micState");
  if (m) {
    m.innerHTML = listening ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><rect x="7" y="7" width="10" height="10" rx="2"/></svg>` : `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
           stroke-linecap="round"><path d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3Z"/>
        <path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/></svg>`;
    m.classList.toggle("on", !!listening);
    m.title = listening ? (thinkMode ? "Stop thinking aloud" : "Stop listening") : "Tap to talk";
  }
  if (st) {
    const show = listening;
    st.style.display = show ? "" : "none";
    st.textContent = show
      ? (thinkMode ? "Listening — think out loud, I will answer each pause." : "Listening — say “submit” when finished.")
      : "";
  }
}

function isStandalone() {
  return window.navigator.standalone === true ||
    window.matchMedia?.("(display-mode: standalone)")?.matches === true;
}

/* Ask iOS for the microphone first. In a home-screen app the permission prompt
   only appears for a real capture request, so this is the one thing that can
   unblock it — and if it is refused, we say which setting to change. */
async function askForMic() {
  try {
    if (!navigator.mediaDevices?.getUserMedia) return "unavailable";
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());     // we only wanted the permission
    return "granted";
  } catch (e) {
    const name = e?.name ?? "";
    if (name === "NotAllowedError" || name === "SecurityError") return "denied";
    if (name === "NotFoundError") return "no-mic";
    return "failed";
  }
}

function micHelp(why) {
  const open = `<a href="${location.href}" target="_blank" rel="noopener">Open it in Safari</a>`;
  const steps =
    "On the iPad, two settings have to allow it: " +
    "<b>Settings → Privacy &amp; Security → Microphone → Safari</b> on, and " +
    "<b>Settings → Safari → Settings for Websites → Microphone → Ask</b>. " +
    "If it was ever refused, also clear the site: Settings → Safari → Advanced → Website Data → " +
    "remove akshaybangalorekar.github.io, then try again.";

  if (why === "denied") {
    return `The microphone is switched off for this site on this device. ${steps}`;
  }
  if (why === "no-mic") return "I cannot find a microphone on this device.";
  if (why === "silent") {
    return isStandalone()
      ? `No prompt appeared. iOS only asks once, and it does not ask inside a home-screen app. ${steps} Or ${open} and use the mic there.`
      : `No prompt appeared. ${steps}`;
  }
  if (why === "unavailable") {
    return `This device will not offer a microphone here. ${open} and the mic will work there — or type instead.`;
  }
  return `The microphone would not start. ${steps}`;
}

function startListening(asThink) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    $("micState").innerHTML = `This browser cannot listen. ${micHelp("unavailable")}`;
    openPad($("say"), "text");
    return;
  }
  if (listening) { if (asThink && !thinkMode) { thinkMode = true; paintMic(); } return; }

  $("micState").textContent = "Asking for the microphone…";
  const silent = setTimeout(() => {
    if (!listening) $("micState").innerHTML = micHelp("silent");
  }, 6000);
  askForMic().then((state) => {
    clearTimeout(silent);
    if (state === "denied" || state === "no-mic" || state === "unavailable") {
      $("micState").innerHTML = micHelp(state);
      if (state === "unavailable") openPad($("say"), "text");
      return;
    }
    beginRecognition(asThink);
  });
}

let lastInterim = "";
function beginRecognition(asThink) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return;
  thinkMode = !!asThink;
  recog = new SR();
  recog.lang = "en-AU";
  recog.interimResults = true;
  recog.continuous = true;
  recog.maxAlternatives = 5;

  heard = thinkMode ? "" : $("say").value; lastInterim = "";
  listening = true; paintMic();

  recog.onresult = (e) => {
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) heard = (heard + " " + bestHearing(r)).replace(/\s+/g, " ").trim();
      else interim += r[0].transcript;
    }
    lastInterim = interim;
    const whole = (heard + " " + interim).replace(/\s+/g, " ").trim();

    if (thinkMode) {
      thinkBuf = whole;
      $("micState").textContent = whole ? `I am listening — “${whole.slice(-70)}”` : "I am listening.";
      clearTimeout(thinkTimer);
      thinkTimer = setTimeout(flushThink, Math.max(THINK_QUIET_MS, thinkWait(whole)));
      return;
    }

    $("say").value = spokenDigits(whole) ?? whole;
    growSay($("say"));
    $("say").scrollTop = $("say").scrollHeight;
    if (isSubmitSpeech(whole)) {
      const clean = whole.replace(SUBMIT_WORDS, "").trim();
      $("say").value = clean;
      stopListening(false);
      if (clean) sendMe();
    }
  };

  recog.onstart = () => { $("micState").textContent = "Listening — go ahead."; };

  // say plainly why it did not work, instead of going quiet
  recog.onerror = (e) => {
    const why = e?.error ?? "";
    const said = {
      "not-allowed": "I am not allowed to use the microphone. On the iPad: Settings → Safari → Microphone, allow it, then tap Talk again.",
      "service-not-allowed": "The microphone is blocked for this site. Check Settings → Safari → Microphone.",
      "audio-capture": "I cannot find a microphone on this device.",
      "no-speech": "I did not hear anything. Tap Talk, then speak.",
      "network": "The microphone needs a working connection.",
      "aborted": "",
    }[why] ?? ("The microphone stopped: " + why);
    // the iPad stops by itself after a quiet moment: that is not a reason to switch the microphone off — it restarts
    if (listening && ["no-speech", "aborted", "network"].includes(why)) return;
    stopListening(true);
    // an old home-screen icon still opens Quest as its own app, where an iPad never offers the microphone
    const homeApp = navigator.standalone === true || window.matchMedia?.("(display-mode: standalone)").matches;
    if (homeApp && /not-allowed/.test(why)) { $("micState").textContent = "The microphone only works when Quest opens in Safari. Delete this Quest icon, open Quest in Safari, then Share → Add to Home Screen again."; return; }
    if (said) $("micState").textContent = said;
  };
  recog.onend = () => {
    if (!listening) return;
    // what it was still hearing when it stopped ("solved" half-heard) is kept, not thrown away
    if (lastInterim.trim()) {
      heard = (heard + " " + lastInterim).replace(/\s+/g, " ").trim(); lastInterim = "";
      if (thinkMode) thinkBuf = heard; else { $("say").value = spokenDigits(heard) ?? heard; growSay($("say")); }
    }
    setTimeout(() => {
      if (!listening || !recog) return;
      try { recog.start(); } catch (_) { try { beginRecognition(thinkMode); } catch (__) { stopListening(true); } }
    }, 250);
  };

  try {
    recog.start();
  } catch (e) {
    listening = false; paintMic();
    $("micState").textContent = "The microphone would not start (" + e.message + "). Tap Talk again, or type.";
    return;
  }
  setTimeout(() => { if (listening) stopListening(true); }, MAX_LISTEN_MS);
}

/* every pause in his thinking becomes a turn in the conversation */
async function flushThink() {
  const said = (thinkBuf || "").trim();
  thinkBuf = ""; heard = "";
  if (!said || said.length < 2 || isFillerOnly(said)) return;
  bubble("me", said);
  S.chat.push({ role: "atharv", text: said });
  const think = bubble("think", "…");
  const reply = await callCoach({
    mode: "reply",
    note: "He is thinking aloud (spoken, so the words came through iPad dictation and may be misheard — rule 24) in the middle of a question and has just said the above. Answer in one or two short lines that move him one step: name what he has right, then ask the single next question, or give the first line of the method and stop. Never the final answer.",
  });
  think.remove();
  if (reply) { bubble("coach", reply, replySpoken); S.chat.push({ role: "coach", text: reply }); }
  paintMic();
}

function stopListening(keepText) {
  listening = false;
  clearTimeout(thinkTimer);
  try { recog?.stop(); } catch (_) {}
  recog = null;
  if (!keepText) heard = "";
  thinkBuf = "";
  paintMic();
}

/* send pressed: every mic goes off at once, and nothing it was still hearing lands in the box afterwards */
function micsOffForSend() {
  if (listening || recog) { listening = false; clearTimeout(thinkTimer); try { recog?.abort(); } catch (_) {} recog = null; heard = ""; lastInterim = ""; thinkBuf = ""; paintMic(); }
  if (ansRec) { const r = ansRec; ansRec = null; try { r.abort(); } catch (_) {} document.querySelectorAll(".on[data-action='answerMic'], #ansMic.on").forEach((b) => b.classList.remove("on")); }
  if (S.pMicOn) { try { S.pMic?.abort(); } catch (_) {} S.pMicOn = false; $("pMic")?.classList.remove("on"); }
}

function toggleMic() {
  micArmed = true;
  if (listening) { stopListening(true); return; }
  startListening(false);          // his words are written into the box; it is never focused
}

function startThinking() {
  micArmed = true;
  startListening(true);
}

/* ---------------------------------------------------------------- art --- */
function warliTile() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
    <rect width="160" height="160" fill="#8c3b1e"/>
    <g stroke="#f6efe3" fill="none" stroke-width="2" stroke-linecap="round" opacity=".95">
      <path d="M80 62 L68 96 L92 96 Z" fill="#f6efe3" stroke="none"/>
      <circle cx="80" cy="52" r="6" fill="#f6efe3" stroke="none"/>
      <path d="M68 96 L62 120 M92 96 L98 120 M70 72 L58 82 M90 72 L102 82"/>
      <path d="M18 18 l10 12 l-10 12 l-10 -12 Z" fill="#f6efe3" opacity=".22" stroke="none"/>
      <path d="M142 18 l10 12 l-10 12 l-10 -12 Z" fill="#f6efe3" opacity=".22" stroke="none"/>
      <path d="M18 142 l10 12 l-10 12 l-10 -12 Z" fill="#f6efe3" opacity=".22" stroke="none"/>
      <path d="M142 142 l10 12 l-10 12 l-10 -12 Z" fill="#f6efe3" opacity=".22" stroke="none"/>
      <circle cx="80" cy="132" r="3" fill="#e8b23a" stroke="none"/>
    </g>
  </svg>`;
}

function madhubaniTile() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
    <rect width="160" height="160" fill="#f7f1e3"/>
    <g stroke="#1b3a6b" stroke-width="2" fill="none" opacity=".95">
      <path d="M52 80 C64 66 96 66 108 80 C96 94 64 94 52 80 Z" fill="#e8b23a"/>
      <path d="M108 80 L122 68 L122 92 Z" fill="#c0392b"/>
      <circle cx="66" cy="77" r="2.4" fill="#1b3a6b"/>
      <path d="M72 72 C80 77 80 83 72 88"/>
      <circle cx="30" cy="30" r="4" fill="#c0392b" stroke="none"/>
      <circle cx="130" cy="30" r="4" fill="#c0392b" stroke="none"/>
      <circle cx="30" cy="130" r="4" fill="#c0392b" stroke="none"/>
      <circle cx="130" cy="130" r="4" fill="#c0392b" stroke="none"/>
      <path d="M20 140 q10 -14 20 0" stroke="#c0392b"/>
    </g>
  </svg>`;
}

function paintArt() {
  const day = Math.floor(Date.now() / 86400000);
  const warli = day % 2 === 0;
  const svg = warli ? warliTile() : madhubaniTile();
  const uri = "url(\"data:image/svg+xml," + encodeURIComponent(svg) + "\")";

  const band = $("artBand");
  band.style.background = (warli ? "#8c3b1e" : "#f7f1e3");
  band.style.backgroundImage = uri;
  band.style.backgroundSize = "160px 160px";
  band.style.backgroundRepeat = "repeat";
  band.innerHTML = `<div class="frame" style="border-color:${warli ? "#f6efe3" : "#c0392b"}"></div>
                    <div class="frame inner" style="border-color:${warli ? "#e8b23a" : "#1b3a6b"}"></div>`;
  if (document.body.classList.contains("signing")) {
    document.body.style.background = warli ? "#8c3b1e" : "#f7f1e3";
  }
  const foot = document.querySelector(".authFoot");
  if (foot) {
    foot.style.color = warli ? "rgba(255,255,255,.82)" : "rgba(27,58,107,.75)";
    foot.style.textShadow = warli ? "0 1px 2px rgba(0,0,0,.3)" : "none";
  }
}

/* --------------------------------------------------------------- auth --- */
/* what the device is actually running, so a stale copy is visible at a glance */
async function paintDiag() {
  const box = $("diag");
  if (!box) return;
  let sw = "none";
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    sw = reg ? (reg.active ? "active" : "installing") : "not registered";
  } catch (_) { sw = "blocked"; }
  let sess = "none";
  try {
    const { data } = await sb.auth.getSession();
    sess = data?.session ? "signed in" : "none";
  } catch (_) { sess = "unknown"; }
  const ios = (navigator.userAgent.match(/OS (\d+)[._](\d+)/) || []);
  const iosVer = ios[1] ? `iOS ${ios[1]}.${ios[2] ?? 0}` : "not iOS";
  const mode = isStandalone() ? "home-screen app" : "browser tab";
  box.innerHTML = `Version <b>${APP_VERSION}</b> · ${iosVer} · ${mode}<br>offline cache: ${sw} · session: ${sess}` +
    `<br>If this is not the version I told you about, tap the button below.`;
}

/* drop the offline copy and load the newest file from the site */
/* ask for the microphone on its own, and report exactly what came back */
async function testMic() {
  const out = $("micTest");
  if (!out) return;
  out.textContent = "Asking…";
  const state = await askForMic();
  const words = {
    granted: "The microphone works on this device.",
    denied: "Refused. " + micHelp("denied"),
    "no-mic": "No microphone found.",
    unavailable: "This browser does not offer a microphone to pages.",
    failed: "The request failed. " + micHelp("failed"),
  };
  out.innerHTML = words[state] ?? state;
}

async function freshCopy() {
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.map((r) => r.unregister()));
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => caches.delete(k)));
  } catch (_) {}
  location.replace(location.pathname + "?v=" + Date.now());
}

async function signIn() {
  const btn = document.querySelector("#signin button.go");
  $("err").textContent = "";
  if (!createClient) { $("err").textContent = "The app has no database library loaded. Reload the page."; return; }
  const typed = $("email").value.trim(), password = $("pw").value;
  if (!typed || !password) { $("err").textContent = "Type your name and the password."; return; }

  const wantRemember = $("remember")?.checked !== false;
  localStorage.setItem(REMEMBER_KEY, wantRemember ? "1" : "0");
  if (btn) { btn.disabled = true; btn.textContent = "Signing in…"; }
  const waitNote = setTimeout(() => {
    if (btn?.disabled) $("err").textContent = "Still working — the server is slow to answer.";
  }, 3000);

  let error = null;
  try {
    if (typed.includes("@")) {
      const res = await sb.auth.signInWithPassword({ email: typed, password });
      error = res.error;
    } else {
      // a short name: look up the account, then sign in the ordinary way.
      // No function in the middle, so there is nothing to wait on.
      const { data: found, error: lookErr } = await sb.rpc("login_email", { p_name: typed.toLowerCase() });
      if (lookErr) {
        error = { message: "Could not check that name. Check the connection and try again." };
      } else if (!found) {
        error = { message: `There is no one called “${typed}” here. Check the name, or use your full email address.` };
      } else {
        const res = await sb.auth.signInWithPassword({ email: found, password });
        error = res.error;
      }
    }
  } catch (e) {
    error = { message: "Could not reach the server: " + (e?.message ?? e) };
  }
  if (!error && !typed) error = { message: "Type your name first." };
  clearTimeout(waitNote);
  if ($("err").textContent.startsWith("Still working")) $("err").textContent = "";

  if (error) {
    if (btn) { btn.disabled = false; btn.textContent = "Sign in"; }
    $("err").textContent = /invalid|credentials|do not match/i.test(error.message)
      ? "That name and password do not match. Check the password, or use “Forgot the password?”."
      : error.message;
    return;
  }
  rememberUser(typed);
  if (!wantRemember) sessionStorage.setItem("quest.mem-only", "1");
  start();
}

async function forgotPassword() {
  const email = $("email").value.trim();
  if (!email) { $("err").textContent = "Type the email first, then press it again."; return; }
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
  $("err").textContent = "";
  $("signHint").textContent = error
    ? "Could not send it: " + error.message
    : "If that address has an account, a reset link is on its way. Open it on this device.";
}

async function saveNewPassword() {
  const pw = $("newPw").value;
  if (pw.length < 6) { $("newPwErr").textContent = "Six characters at least."; return; }
  const { error } = await sb.auth.updateUser({ password: pw });
  if (error) { $("newPwErr").textContent = error.message; return; }
  $("newPwErr").textContent = "";
  $("newPassCard").classList.add("hidden");
  start();
}
async function signOut() { await sb.auth.signOut(); location.reload(); }
$("appTitleText").textContent = "Quest Coach";

async function start() {
  // a watchdog: if the app is still on the boot card after ten seconds,
  // put a screen up rather than leaving "One moment…" for ever
  // 24 Dec: on a slow start this put HIS Home up before the role was known, so a parent saw the child's page for a
  // few seconds. Until the role is confirmed the boot card stays, with a note; only then is a screen chosen.
  const roleKnown = () => S.isParent === true || S.isParent === false;
  const bootNote = (text) => {
    if (!$("boot")) return;
    show("boot");
    $("boot").innerHTML = `<div class="card" style="text-align:center;padding:34px"><div class="k">Quest Coach</div>
      <div class="sub">${esc(text)}</div></div>`;
  };
  const watchdog = setTimeout(() => {
    if (!$("boot") || $("boot").classList.contains("hidden")) return;
    if (!roleKnown()) { bootNote("Still starting — the connection is slow. If nothing changes in a minute, reload."); return; }
    try { goLanding(); } catch (_) { show("signin"); }
    const note = $("err");
    if (note) note.textContent = "The app was slow to start. Tap Start, and if that fails, reload.";
  }, 10000);

  try {
    await bootInner();
  } catch (e) {
    if (!roleKnown()) bootNote("Something went wrong starting up: " + (e?.message ?? e) + ". Reload to try again.");
    else {
      try { goLanding(); } catch (_) { show("signin"); }
      const note = $("err");
      if (note) note.textContent = "Something went wrong starting up: " + (e?.message ?? e);
    }
  } finally {
    clearTimeout(watchdog);
  }
}

async function bootInner() {
  paintTemple();   // the sign-in screen is the first thing anyone sees
  show("boot");    // nothing else until we know whether this is a parent or the child
  if (location.hash.includes("type=recovery")) {
    show("signin");
    $("newPassCard").classList.remove("hidden");
    return;
  }
  const { data: { user } } = await sb.auth.getUser();
  if (!user) { show("signin"); $("signOut").style.display = "none"; return; }
  $("signOut").style.display = "inline-block";
  // the role and the context are independent: ask for both at once
  const [ctxRes, roleRes] = await Promise.all([
    loadContext().catch((e) => { console.warn("context load failed:", e?.message); return null; }),
    sb.rpc("is_parent"),
  ]);
  let isP = roleRes?.data;
  if (roleRes?.error || isP === null || isP === undefined) {
    // one more try: a wrong guess here is the child's screen appearing to a parent
    const again = await Promise.resolve(sb.rpc("is_parent")).catch(() => ({ data: null }));
    isP = again?.data ?? null;
  }
  if (isP === null || isP === undefined) {
    show("boot");
    $("boot").innerHTML = `<div class="card" style="text-align:center;padding:34px">
      <div class="k">Quest Coach</div>
      <div class="sub">Could not confirm your account. Check the connection, then reload.</div></div>`;
    return;
  }
  S.isParent = !!isP;
  $("appTitleText").textContent = S.isParent ? "Quest Coach · parent" : "Quest Coach";
  paintNav(S.view);
  if (S.isParent) { await loadParent(); goParent(); return; }

  let route = null;
  try { route = JSON.parse(localStorage.getItem(ROUTE_KEY) || "null"); } catch (_) {}
  if (route && route.view === "track" && route.track) {
    S.restoring = true;
    await openTrack(route.track);
    S.restoring = false;
    return;
  }
  // a reset on any device must win over the conversation saved on this one
  const { data: ctx } = await sb.rpc("coach_context");
  const resetStamp = ctx?.reset_at ?? null;
  const lastStamp = (() => { try { return localStorage.getItem("quest.resetAt"); } catch (_) { return null; } })();

  if (resetStamp && resetStamp !== lastStamp) {
    clearSession();
    try { localStorage.setItem("quest.resetAt", resetStamp); } catch (_) {}
    try { localStorage.removeItem(ROUTE_KEY); } catch (_) {}
  }

  // never placed? then today starts with the placement, not an old chat —
  // and he still gets a screen to look at
  if (ctx?.placement_due) { clearSession(); goLanding(); return; }

  // a page reload in the middle of working (under 20 minutes) carries straight on; after a real break he lands on
  // Home, and when he talks to Ananya she says what is pending before anything resumes (never silently)
  const st0 = restorableSession();
  if (st0 && !st0.done && Date.now() - (st0.at ?? 0) < 20 * 60 * 1000) { resumeSession(); return; }
  if (st0 && !st0.done) { goLanding(); return; }

  if (route && route.view === "chapter" && route.chapter) {
    S.restoring = true;
    await openChapter(route.chapter);
    S.restoring = false;
    return;
  }
  goLanding();
}

async function loadBanks() {
  // the family is what folds two banks into one card: it must be fetched
  const { data: banks } = await sb.from("exam_banks")
    .select("exam, kind, family, school, chapter_from, chapter_to").order("chapter_from");
  const { data: counts } = await sb.from("chapters").select("n, source, practice");
  const byKind = {};
  (counts ?? []).forEach((c) => { byKind[c.source] = (byKind[c.source] ?? 0) + (c.practice ?? 0); });
  const data = (banks ?? []).map((b) => ({ ...b, count: byKind[b.kind] ?? 0 }));
  await ensureExamProfiles();
  buildTracks(data);
}

/* keep 20 untried questions in front of him, in the exams the coach writes for */

async function loadContext() {
  await loadBanks();
  const { data: fresh } = { data: (S.TR ?? {}).freshness ?? null };
  S.freshness = fresh ?? [];
  await checkReset();
  checkRunningJob();
  paintNote();   // the strips at the top, on every start (they were painted only after an upload finished reading)
  // reading is never resumed just by opening the app: each page read is a paid model call,
  // so it runs only after a parent uploads or presses "read again"
  const { data } = await sb.rpc("coach_context");
  S.ctx = data ?? {};
  const { data: prof } = await sb.from("profiles").select("*").limit(1).maybeSingle();
  S.profile = prof;
  const { data: plan } = await sb.from("plan_days").select("*").eq("day", todayISO()).order("seq");
  S.plan = plan ?? [];
  const { data: ready } = await sb.from("v_exam_readiness").select("*");
  S.readiness = ready ?? [];
}

/* -------------------------------------------------------------- parent -- */
const BANK_FAMILY = {
  "AAS numerical reasoning": "AAS",
  "AMC Upper Primary": "AMC",
  "APSMO Division J": "Olympiad",
  "Olympiad book": "Olympiad",
  "Edutest numerical reasoning": "Edutest",
  "ELMS": "Edutest",
  "ICAS Maths": "ICAS",
};

const FAMILY_EXAM = {
  "Olympiad": "Olympiad book",
  "Edutest": "ELMS",
  "AAS": "AAS numerical reasoning",
  "ICAS": "ICAS Maths",
  "AMC": "AMC Upper Primary",
  // the same, by exam key (exam_board's family)
  olympiad: "Olympiad book", edutest: "ELMS", elms: "ELMS", aas: "AAS numerical reasoning", icas: "ICAS Maths", amc: "AMC Upper Primary",
};

/* write more questions for one exam, on demand */
/* after any write, the screen that shows the result is re-read */
async function afterWrite(where) {
  lastRefresh = 0;                       // the throttle must not swallow our own change
  if (where === "parent" && S.isParent) return goParent();
  if (where === "track" && S.track) return paintTrackCard(S.track);
  if (where === "help") return loadTraining();
}

async function generateFor(fam, count, btn) {
  const exam = FAMILY_EXAM[fam] ?? fam;
  if (btn) { btn.disabled = true; btn.textContent = "Writing…"; }

  // the other parts of this exam (reasoning, reading, writing) get their own questions too — only where it has them
  let extra = 0;
  try {
    const famKey = Object.entries(TRACK_LOOK).find(([, v]) => v.name === fam)?.[0] ?? String(fam).toLowerCase();
    const subjects = [...new Set(((S.board?.exams ?? []).find((e) => e.family === famKey)?.topics ?? [])
      .map((t) => t.subject).filter((x) => x && x !== "maths"))];
    if (["aas", "edutest"].includes(famKey)) subjects.push("writing");
    for (const subject of [...new Set(subjects)]) {
      const r = await sb.functions.invoke("make-questions", { body: { exam, subject, count: subject === "reading" ? 5 : subject === "writing" ? 2 : 6 } });
      extra += r?.data?.added ?? 0;
    }
  } catch (_) {}

  // every question is solved again by a second call inside make-questions before it is kept
  const { data, error } = await sb.functions.invoke("make-questions", { body: { exam, count } });
  const added = (data?.added ?? 0) + extra;
  const figs = data?.figures ?? 0;
  // when nothing came back, say why — a silent "nothing added" hides the fault
  let why = "";
  if (!added) {
    let body = null;
    try { body = error?.context ? await error.context.clone().json() : null; } catch (_) {
      try { body = { error: (await error.context.text()).slice(0, 200) }; } catch (_) { body = null; }
    }
    why = String([body?.error, body?.detail].filter(Boolean).join(": ") || data?.rejected || data?.error || error?.message || "").slice(0, 200);
    console.error("make-questions added nothing:", why || "(no reason given)");
  }
  await sb.rpc("log_topup", {
    p_exam: exam, p_asked: count, p_made: added,
    p_reason: added ? `asked for from the parent screen, ${figs} with a figure` : (why || "nothing came back"),
  });
  if (btn) {
    btn.disabled = false;
    btn.textContent = added ? `Added ${added}${figs ? ` · ${figs} with a figure` : ""}` : `Nothing added${why ? ` — ${why}` : ""}`;
  }
  lastRefresh = 0;
  // stay where the parent is: only the counts on this screen are refreshed, the screen never jumps
  await ensureExamCounts(true);
  void btn;   // the button keeps its result; the counts refresh the next time the card is opened
}

/* a printable sheet of what is in an exam, so a parent can see what he is doing */
async function printQuestions(fam) {
  // the questions for this exam, read the same way every other count is read
  const key = String(fam ?? "").toLowerCase().replace(/[^a-z]/g, "") === "olympiad" ? "olympiad"
    : String(fam ?? "").toLowerCase().includes("edutest") ? "edutest"
    : String(fam ?? "").toLowerCase().includes("aas") ? "aas"
    : String(fam ?? "").toLowerCase().includes("icas") ? "icas"
    : String(fam ?? "").toLowerCase().includes("amc") ? "amc" : String(fam ?? "").toLowerCase();

  const { data: rows, error } = await sb.rpc("print_rows", { p_exam: key });
  if (error) { alert("Could not read the questions: " + error.message); return; }
  if (!rows?.length) { alert(`There is nothing to print for ${fam} yet — the bank holds no questions for it.`); return; }

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(fam)} — questions</title>
    <style>
      body{font-family:system-ui,sans-serif;margin:32px;color:#111;line-height:1.5}
      h1{font-size:20px;margin:0 0 4px}h2{font-size:14px;margin:22px 0 8px;color:#444;
        border-bottom:1px solid #ddd;padding-bottom:4px}
      .q{margin:0 0 10px;page-break-inside:avoid}
      .n{color:#777;font-size:12px}
      .tag{font-size:10px;color:#7a5405;background:#fdf3dc;border:1px solid #f0dfae;border-radius:999px;padding:1px 6px;margin-left:4px}
      .src{font-size:10.5px;color:#666;margin:2px 0 6px}
      .fig{margin:8px 0 4px;page-break-inside:avoid}
      .fig svg{max-width:320px;height:auto}
      @media print{.fig svg{max-width:260px}}
      .opt{color:#333;font-size:13px;margin-left:14px}
      .src{font-size:11px;color:#888}
      .key{margin-top:26px;border-top:1px solid #ccc;padding-top:10px;font-size:12px;color:#333}
</style></head><body>
    <h1>${esc(fam)} — the questions in the bank</h1>
    <div class="src">Printed ${new Date().toLocaleDateString("en-AU")} · ${rows.length} questions</div>
    ${[...new Set(rows.map((r) => r.chapter))].map((n) => `
      <h2>${esc((rows.find((r) => r.chapter === n)?.strand) ?? ("Chapter " + n))}</h2>
      ${rows.filter((r) => r.chapter === n).map((r, i) => `
        <div class="q"><span class="n">${i + 1}.</span> ${esc(r.prompt)}
          <span class="tag">${r.status === "cleared" ? "verified" : r.status === "provisional" ? "not verified" : r.status === "failed" ? "held back" : "unchecked"}</span>
          ${r.diagram_svg ? `<div class="fig">${r.diagram_svg}</div>` : r.diagram_url ? `<div class="fig"><img src="${esc(r.diagram_url)}" alt="the picture for this question" style="max-width:360px"></div>` : ""}
          <div class="src">${r.derived_from
            ? `${esc(r.source_ref ?? "variation")} — original: “${esc(String(r.derived_from).slice(0, 70))}”`
            : `${r.source_kind === "upload" ? "From your file" : "From the web"}: ${esc(r.source_ref ?? "written by the coach, no source recorded")}`}${r.source_url && !r.derived_from ? ` — ${esc(r.source_url)}` : ""}</div>
          ${Array.isArray(r.options) ? r.options.map((o) => `<div class="opt">${esc(o)}</div>`).join("") : ""}
          ${r.paper_id ? `<div class="src">from an uploaded paper</div>` : `<div class="src">written by the coach</div>`}
          ${r.answer_by === "llm" ? `<div class="src" style="color:#7a5405">answer worked out by the coach — not taken from your file</div>` : ""}
        </div>`).join("")}`).join("")}
    <div class="key"><b>Answers</b><br>${rows.map((r, i) =>
      `${i + 1}. ${esc(r.answer ?? "—")}${r.answer_by === "llm" ? " (coach's answer)" : ""}`).join(" · ")}</div>
    </body></html>`;

  const w = window.open("", "_blank");
  if (!w) { alert("Your browser blocked the print window. Allow pop-ups for this site."); return; }
  w.document.write(html);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 400);
}

/* three wipes: everything, the files, or the coach's own questions */
async function wipe(kind) {
  // the two wipes in Start again replaced every old path; this stays only as a guard
  console.warn("the old wipe path was called with:", kind);
  const msg = $("resetMsg");
  if (msg) msg.textContent = "Use Start again: wipe his history, or wipe the questions.";
}



/* a parent can ask for the mock early; printing questions never sets one */
async function askForEarlyMock() {
  if (!confirm("Ask the coach to set a paper now? She will only do it if she thinks he is ready.")) return;
  const { data, error } = await sb.functions.invoke("coach-chat", {
    body: { mode: "decide", note: "parent asks for an early mock", forceMock: true, track: S.track },
  });
  if (error || data?.error) { alert(data?.error ?? error?.message ?? "That did not work."); return; }
  await goParent();
}

/* a parent sets the date the moment the school publishes it */
/* the name you sign in with, and the password, changed from here */
async function loadAlertTo() {
  const box = $("alertToList");
  if (!box) return;
  const { data } = await sb.rpc("list_alert_recipients");
  const rows = data ?? [];
  box.innerHTML = rows.length
    ? rows.map((r) => `<div class="upRow"><span class="upName">${esc(r.email)}</span>
        <button class="mini" data-mail="${esc(r.email)}" data-action="removeAlertTo" data-mail="${esc(r.email)}">Remove</button></div>`).join("")
    : `<div class="sub">No addresses yet.</div>`;
}

async function addAlertTo() {
  const v = $("alertTo").value.trim();
  if (!v) return;
  const { error } = await sb.rpc("add_alert_recipient", { p_email: v });
  if (error) { $("alertToMsg").textContent = error.message; return; }
  $("alertTo").value = ""; $("alertToMsg").textContent = "Added.";
  loadAlertTo();
}

async function testAlertEmail() {
  $("alertToMsg").textContent = "Sending…";
  const { data, error } = await sb.functions.invoke("exam-watch", { body: { mode: "test" } });
  if (error) { $("alertToMsg").textContent = "Could not reach the mail service: " + error.message; return; }
  if (data?.sent) {
    const bad = (data.failed ?? []).map((f) => f.to);
    $("alertToMsg").textContent = `Sent to ${(data.to ?? []).join(", ")}.` +
      (bad.length ? ` Not to ${bad.join(", ")} — ${data.failed[0].detail ?? "refused"}` : "");
  } else {
    const first = (data?.failed ?? [])[0];
    $("alertToMsg").textContent = first
      ? `Not sent — ${first.detail ?? "refused"}`
      : `Not sent — ${data?.reason ?? "the mail key is not set yet"}.`;
  }
}

async function removeAlertTo(email) {
  await sb.rpc("remove_alert_recipient", { p_email: email });
  loadAlertTo();
}

async function loadAccount() {
  const { data } = await sb.rpc("my_account");
  if ($("accName") && data?.name) $("accName").value = data.name;
}

async function saveName() {
  const name = $("accName").value.trim().toLowerCase();
  const { error } = await sb.rpc("set_username", { p_name: name });
  $("accMsg").textContent = error ? error.message : `Done — sign in as “${name}” from now on.`;
  if (!error) { try { localStorage.setItem(LAST_KEY, name); } catch (_) {} }
}

/* the papers, and a way to read one again when it failed */
let papersPoll = null;
async function loadPapersToRead() {
  if (papersPoll) { clearTimeout(papersPoll); papersPoll = null; }
  const box = $("pPapers");
  if (!box) return;
  const { data } = await sb.rpc("papers_list");
  const rows = data ?? [];
  if (!rows.length) { box.innerHTML = `<div class="sub">No papers yet.</div>`; return; }
  const words = { waiting: "not read yet", reading: "reading the questions", answers: "reading the answer key",
                  saving: "saving", checking: "checking every answer", filing: "sorting into topics", done: "read", stopped: "stopped" };
  const titleOf = Object.fromEntries(rows.map((r) => [r.id, r.title]));
  void titleOf;
  // a paper and its answer key were uploaded together, so they are one entry: the key is a line inside it
  box.innerHTML = rows.filter((r) => !(r.role === "answers" && titleOf[r.answers_for])).map((r) => {
    const busy = ["reading", "answers", "saving", "checking", "filing"].includes(r.stage);
    const facts = r.questions
      ? `${r.questions} questions · ${r.ready} ready${r.to_review ? ` · ${r.to_review} for you to review` : ""}`
      : "";
    return `<div class="fileRow">
      <div class="fileTop"><span class="fileDot ${r.stage === "done" ? "read" : busy ? "reading" : r.stage === "stopped" ? "stopped" : ""}"></span>
        <span class="fileName">${esc(r.title)}</span>${r.by_child ? ` <span class="chip byChild">uploaded by ${esc(S.pctx?.student?.name ?? "him")}</span>` : ""}${r.other_subject ? ` <span class="chip byChild">other paper · ${esc(r.other_subject)}</span>` : ""}
        <span class="filePages">${r.uploaded_at ? `uploaded ${esc(new Date(r.uploaded_at).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" }))} · ` : ""}${esc(words[r.stage] ?? r.stage)}</span></div>
      ${r.detail && r.stage !== "done" ? `<div class="fileFacts">${esc(r.detail)}</div>` : ""}
      ${r.key_title ? `<div class="fileFacts">With its answer key: ${esc(r.key_title)}</div>` : ""}
      ${facts ? `<div class="fileFacts">${esc(facts)}${r.key_title ? "" : " · no answer key — Ananya worked out the answers"}</div>` : ""}
      <div class="bar" style="gap:6px;margin-top:10px">
        ${r.to_review ? `<button class="ghost small" data-action="openReview">Review</button>` : ""}
        <button class="ghost small dangerText" data-action="deletePaper" data-a0="${r.id}">Delete</button>
      </div></div>`;
  }).join("");
  // no "Read it" button: a paper that never started, or stopped part-way, is started again by itself — once per
  // visit, carrying on from where it stopped, so nothing already read is paid for twice
  S.autoStarted = S.autoStarted ?? new Set();
  for (const r of rows) {
    const stuck = (r.stage === "waiting" && !r.questions) || r.stage === "stopped";
    if (r.role !== "answers" && stuck && !S.autoStarted.has(r.id)) {
      S.autoStarted.add(r.id);
      sb.functions.invoke("read-paper", { body: { paper_id: Number(r.id) } }).then(() => {}, () => {});
      r.stage = "reading";
    }
  }
  // questions still in an upload's holding tab are put into the exam's topics, once per visit (an empty one costs nothing)
  S.autoFiled = S.autoFiled ?? new Set();
  for (const r of rows) {
    if (r.role !== "answers" && r.stage === "done" && r.questions && !S.autoFiled.has(r.id)) {
      S.autoFiled.add(r.id);
      sb.functions.invoke("read-paper", { body: { paper_id: Number(r.id), file: true } }).then(() => {}, () => {});
    }
  }
  // only while something is being read: a quiet database look every 5 seconds, no AI
  if (rows.some((r) => ["reading", "answers", "saving", "checking", "filing"].includes(r.stage))) papersPoll = setTimeout(loadPapersToRead, 5000);
}

/* read the rest of a paper, or all of it, from the parent view */
async function retryReading(paperId, all) {
  const { data: pages } = await sb.rpc("papers_to_read");
  const row = (pages ?? []).find((p) => p.id === paperId);
  if (!row) return;

  // no page images yet? make them here, then hand the reading to the server
  if ((row.pages_total ?? 0) === 0) { await preparePages(paperId); }

  const { error } = await sb.rpc("restart_reading", { p_paper: paperId, p_all: !!all });
  if (error) { alert(error.message); return; }

  paintTopProgress(0, 1, "Reading…");
  S.readingStarted = true; queueFails = 0;
  runServerQueue();
  loadPapersToRead();
}

/* remove a sample: the file, its pages and the questions that came from it */
async function deletePaper(paperId) {
  if (!confirm("Delete this file (and its answer key, if it has one) and everything that came from it — its questions, answers and any record of him answering them? This cannot be undone.")) return;

  // the files go first, then the records: nothing is left behind either way
  if (paperId === null || paperId === undefined || Number.isNaN(Number(paperId))) {
    alert("That file has no id, so nothing was deleted. Reload the page and try again.");
    return;
  }
  const { data: paths } = await sb.rpc("paper_objects", { p_id: Number(paperId) });
  const { data, error } = await sb.rpc("delete_paper", { p_id: Number(paperId) });
  if (error) {
    // never a blind delete: say which file failed and why, and leave everything in place
    alert(`Could not delete that file: ${error.message}\nNothing was removed.`);
    console.error("delete_paper failed", { paperId, error });
    return;
  }

  const files = [...new Set([...(paths ?? []), ...(data?.paths ?? [])])];
  for (let i = 0; i < files.length; i += 100) {
    await sb.storage.from("papers").remove(files.slice(i, i + 100)).then(() => {}, () => {});
  }

  const bits = [];
  if (data?.questions_removed) bits.push(`${data.questions_removed} questions`);
  if (data?.answers_removed) bits.push(`${data.answers_removed} answers`);
  if (data?.attempts_removed) bits.push(`${data.attempts_removed} answers he gave`);
  if (!bits.length) bits.push("nothing left behind");

  await loadPapersToRead();

  const box = $("pPapers");
  if (box) {
    const note = document.createElement("div");
    note.className = "upRow";
    note.style.borderColor = "#cfe6d5";
    note.style.background = "#f6fbf7";
    note.innerHTML = `<span class="upName">Deleted</span><span class="upState">removed ${esc(bits.join(" · "))}</span>`;
    box.prepend(note);
    setTimeout(() => note.remove(), 9000);
  }
}

/* turn the stored original back into page images, so the server can read them */
async function preparePages(paperId) {
  const { data: row } = await sb.from("papers").select("*").eq("id", paperId).maybeSingle();
  if (!row) return;
  const { data: b64 } = await sb.rpc("upload_bytes", { p_id: paperId });
  if (!b64) { alert("That file could not be read back."); return; }
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const file = new File([bytes], row.title || "paper.pdf", { type: row.mime || "application/pdf" });

  const { data: owner } = await sb.rpc("my_student_id");
  const pages = await pdfToImages(file, 40);
  paintTopProgress(0, pages.length, `Saving page 0 of ${pages.length}`);
  for (let i = 0; i < pages.length; i++) {
    const path = `${owner}/page-${paperId}-${i + 1}.jpg`;
    const up = await sb.storage.from("papers").upload(path, pages[i], { upsert: true, contentType: "image/jpeg" });
    if (up.error) { alert(`Page ${i + 1} could not be stored: ${up.error.message}`); return; }
    await sb.from("paper_pages").upsert({ paper_id: paperId, page_no: i + 1, path }, { onConflict: "paper_id,page_no" });
    paintTopProgress(i + 1, pages.length, `Saving page ${i + 1} of ${pages.length}`);
  }
}

/* the topics costing him marks, worst first — the same list she is given */
async function loadTough() {
  const box = $("pTough");
  if (!box) return;
  const rows = (S.TR ?? {}).tough_topics ?? [];
  if (!rows.length) { box.innerHTML = ""; return; }
  box.innerHTML = `<div class="k" style="margin-bottom:4px">What the app has noticed</div>`;
  const cls = (v) => v === "struggling" ? "red" : v === "shaky" ? "amber"
    : v === "slow" ? "amber" : v === "coping" ? "ok" : "grey";
  box.innerHTML += rows.map((r) => `
    <div class="upRow">
      <span class="upName">${esc(String(r.title).split(" · ").pop())}</span>
      <span class="upState">${r.correct}/${r.tries} right · ${r.accuracy}%${
        r.avg_seconds ? ` · ${r.avg_seconds}s a question` : ""} ·
        <span class="pill ${cls(r.verdict)}">${esc(r.verdict)}</span></span>
    </div>`).join("");
}

/* what he has asked her for, and what came of it */
async function loadRequests() {
  const card = $("reqCard"), box = $("pRequests");
  if (!card || !box) return;
  const { data } = await sb.from("question_topups")
    .select("exam, asked_for, made, reason, at").order("at", { ascending: false }).limit(8);
  const rows = data ?? [];
  if (!rows.length) { card.style.display = "none"; return; }
  card.style.display = "";
  box.innerHTML = rows.map((r) => {
    const when = new Date(r.at).toLocaleDateString("en-AU", { day: "numeric", month: "short" });
    const who = /asked for more questions/i.test(r.reason ?? "") ? "He asked the coach" : "You asked";
    return `<div class="upRow"><span class="upName">${esc(who)} · ${esc(r.exam)}</span>
      <span class="upState">${esc(when)} · asked ${r.asked_for} · added ${r.made}</span></div>`;
  }).join("");
}

/* the adults who can see this child */
async function loadParents() {
  const box = $("parentList");
  if (!box) return;
  const rows = (S.TR ?? {}).accounts?.accounts ?? [];
  if (!rows.length) { box.textContent = "Nobody linked yet."; return; }

  const kid = (S.TR ?? {}).child ?? {};

  box.innerHTML = rows.map((a) => {
    const work = a.is_child
      ? `${kid.questions_answered ?? 0} questions answered · ${kid.right ?? 0}% right · ` +
        `${kid.chapters_mastered ?? 0} topics mastered · ${kid.sessions ?? 0} sessions`
      : a.sees_child ? "Can see this child" : "No access to this child";
    return `<div class="acctRow">
      <div style="flex:1 1 200px">
        <div><b>${esc(a.name ?? a.email)}</b>${
          a.is_you ? `<span class="pill ok" style="margin-left:6px">signed in here</span>` : ""}${
          a.role === "child" ? `<span class="pill grey" style="margin-left:6px">child</span>` : ""}</div>
        <div class="sub">${esc(work)}</div>
      </div>
      ${a.is_you ? "" : `<button class="ghost small" style="border-color:#f2c9c9;color:#b8383d"
          data-del="${a.user_id}" data-kid="${a.role === "child" ? "1" : ""}">Delete</button>`}
    </div>`;
  }).join("");

  box.querySelectorAll("[data-del]").forEach((btn) => {
    btn.onclick = () => startDeleteAccount(btn.dataset.del, btn.dataset.kid === "1");
  });
}

/* deleting a child needs the child's own password; deleting a parent does not */
async function startDeleteAccount(userId, isChild) {
  let password = "";
  if (isChild) {
    const data = (S.TR ?? {}).child ?? {};
    const k = data ?? {};
    const msg = `This deletes ${k.name ?? "the child"}'s account and everything recorded under it:\n\n` +
      `${k.questions_answered ?? 0} questions answered, ${k.right ?? 0}% right\n` +
      `${k.chapters_mastered ?? 0} topics mastered, ${k.sessions ?? 0} sessions, ${k.tests ?? 0} tests\n\n` +
      `This cannot be undone. Type the child's password to go ahead.`;
    password = prompt(msg) ?? "";
    if (!password) return;
  } else if (!confirm("Delete this parent account? It cannot be undone.")) {
    return;
  }

  const { data, error } = await sb.functions.invoke("manage-student", {
    body: { action: "delete-account", user_id: userId, password },
  });
  if (error || data?.error) { alert(data?.error ?? error?.message ?? "That did not work."); return; }
  loadParents();
}

async function removeParent(parentId) { startDeleteAccount(parentId, false); }

/* add a child, or remove one */
async function loadChildren() {
  const { data } = { data: S.TR ?? {} };
  const kids = data?.student ? [{ name: data.student, id: data.student_id }] : [];
  if ($("kidList")) {
    $("kidList").textContent = kids.length
      ? `Looking after: ${kids.map((k) => k.name).join(", ")}`
      : "No child linked yet — add one below.";
  }
}

async function createChild() {
  const name = $("newKidName").value.trim();
  const email = $("newKidEmail").value.trim();
  const password = $("newKidPw").value;
  $("newKidMsg").textContent = "Creating…";
  const { data, error } = await sb.functions.invoke("manage-student", {
    body: { action: "create", name, email, password },
  });
  if (error || data?.error) {
    $("newKidMsg").textContent = data?.error ?? error?.message ?? "That did not work.";
    return;
  }
  $("newKidMsg").textContent = `Created. ${name} signs in as ${email} — or set a short name under “Your account”.`;
  $("newKidName").value = ""; $("newKidEmail").value = ""; $("newKidPw").value = "";
}

/* the account list above does the deleting now */
async function deleteChild() {
  const { data } = { data: S.TR ?? {} };
  if (data?.student_id) startDeleteAccount(data.student_id, true);
}

/* a parent sets the child's password, for when it is forgotten */
async function saveChildPassword() {
  const pw = $("kidPw").value;
  if (pw.length < 8) { $("kidMsg").textContent = "Use at least 8 characters."; return; }
  $("kidMsg").textContent = "Setting it…";
  const { data, error } = await sb.functions.invoke("set-child-password", { body: { password: pw } });
  if (error || data?.error) {
    $("kidMsg").textContent = data?.error ?? error?.message ?? "That did not work.";
    return;
  }
  $("kidPw").value = "";
  $("kidMsg").textContent = "Done. He can sign in with his name and that password now.";
}

async function savePassword() {
  const pw = $("accPw").value;
  if (pw.length < 8) { $("accMsg").textContent = "Use at least 8 characters."; return; }
  const { error } = await sb.auth.updateUser({ password: pw });
  $("accMsg").textContent = error ? error.message : "Password changed.";
  if (!error) $("accPw").value = "";
}

/* the pencil turns the date into a picker, in place */
function editDate(id, exam, current) {
  const cell = $("dl" + id)?.parentElement;
  if (!cell) return;
  cell.innerHTML = `<input type="date" value="${current ?? ""}" style="font:inherit;padding:5px 7px;border:1px solid var(--line);border-radius:9px">`;
  const input = cell.querySelector("input");
  input.onchange = () => setExamDate(exam, input.value);
  input.focus();
}

async function setExamDate(exam, value) {
  if (!exam || !value) return;
  const { error } = await sb.rpc("set_exam_date", { p_exam: exam, p_on: value, p_confirmed: true });
  if (error) { alert(error.message); return; }
  await loadParent();
  goParent();
}

async function loadSync() {
  try {
    const { data } = await sb.rpc("sync_view");
    S.sync = data ?? null;
    const { data: pipe } = await sb.rpc("exam_pipeline");
    S.pipeline = pipe ?? [];
  } catch (e) { console.error("sync_view failed:", e); S.sync = null; }
  return S.sync;
}

/* the count for one exam, from the shared view; -1 means "the view has not loaded yet" */
function syncCount(key, field) {
  const ex = (S.sync?.exams ?? []).find((x) => String(x.key).toLowerCase() === String(key).toLowerCase());
  return ex ? Number(ex[field] ?? 0) : -1;
}

/* what each exam looks like — ONE source: exam_profiles, kept true to each exam's official site */
async function ensureExamProfiles(force) {
  const fresh = S.examProfilesAt && (Date.now() - S.examProfilesAt) < 300000;
  if (!force && (S.examProfiles ?? []).length && fresh) return S.examProfiles;
  try { const { data } = await sb.rpc("exam_profiles_view"); S.examProfiles = data ?? []; S.examProfilesAt = Date.now(); }
  catch (e) { S.examProfiles = S.examProfiles ?? []; console.error("exam_profiles_view failed:", e); }
  return S.examProfiles;
}

/* the paper he practises for an exam: its first practised section with a size, straight from the profile */
function examShape(fam) {
  const p = (S.examProfiles ?? []).find((x) => x.family === fam);
  if (!p) return null;
  const sec = (p.sections ?? []).find((x) => x.practised !== false && x.questions && x.minutes);
  if (!sec) return null;
  const estimate = (sec.from && sec.from !== "official") || sec.count_from;
  return { name: p.name, part: sec.part, questions: Number(sec.questions), minutes: Number(sec.minutes), estimate: !!estimate,
           line: `${sec.questions} questions, ${sec.minutes} minutes${estimate ? " (estimate)" : ""}` };
}

async function ensureExamCounts(force) {
  const fresh = S.examCountsAt && (Date.now() - S.examCountsAt) < 30000;
  if (!force && (S.examCounts ?? []).length && fresh) return S.examCounts;
  try { const { data } = await sb.rpc("exam_counts"); S.examCounts = data ?? []; S.examCountsAt = Date.now(); }
  catch (e) { S.examCounts = []; console.error("exam_counts failed:", e); }
  return S.examCounts;
}

async function loadParent() {
  // the two reads that the screen cannot be drawn without, at the same time
  const [syncRes, truthRes] = await Promise.all([
    loadSync(),
    sb.rpc("truth"),
  ]);
  const data = truthRes?.data;
  S.TR = data ?? {};
  S.studentId = data?.student?.id ?? S.studentId ?? null;
  S.pctx = data ?? {};
  S.schoolReadiness = (data?.families ?? []).map((f) => ({
    exam: f.label, school: f.schools, sits_on: f.exam_on, headline: f.verdict,
    sits_minutes: 0, measured_minutes: 0, sections: [], calendar_name: "",
  }));

  // the cards further down the page, fetched together rather than one after another
  await Promise.allSettled([loadAccount(), loadChildren(), loadParents(), loadPapersToRead()]);
  S.parentLoadedAt = Date.now();
}

/* audit 23 Dec: what is waiting for the parent's decision, first on Today — the marking and the bank only work when
   these are answered: questions held for review, a mark that needs her check, an upload that stopped */
async function paintNeedsYou(el) {
  if (!el) return;
  const [amb, pcs, ups] = await Promise.all([
    Promise.resolve(sb.rpc("ambiguous_questions", { p_limit: 200 })).then((r) => r.data ?? [], () => []),
    Promise.resolve(sb.rpc("paper_check_view")).then((r) => r.data ?? [], () => []),
    Promise.resolve(sb.rpc("papers_list")).then((r) => r.data ?? [], () => []),
  ]);
  const seen = new Set();
  const latest = [...pcs].sort((a, b) => Number(b.id) - Number(a.id))
    .filter((pc) => { const k = String(pc.title ?? pc.id); if (seen.has(k)) return false; seen.add(k); return true; });
  const held = latest.filter((pc) => (pc.held ?? []).length);
  const stopped = (ups ?? []).filter((r) => r.stage === "stopped");
  const rows = [];
  if (amb.length) rows.push(`<div class="needRow"><span><b>${amb.length}</b> question${amb.length === 1 ? "" : "s"} waiting for your review — never shown to him until you decide</span>
      <button class="go small" data-action="openReview">Review →</button></div>`);
  held.forEach((pc) => rows.push(`<div class="needRow"><span><b>${pc.held.length}</b> mark${pc.held.length === 1 ? "" : "s"} for your check in <b>${esc(pc.title ?? "a paper")}</b> — the key and his answer disagree</span>
      <button class="go small" data-action="openNeedPaper" data-a0="${esc(String(pc.id))}">Check →</button></div>`));
  const att = await Promise.resolve(sb.rpc("attention")).then((r) => r.data ?? {}, () => ({}));
  (att.exam_changes ?? []).forEach((name) => rows.push(`<div class="needRow"><span><b>${esc(name)}</b>: the official website now gives a different format — choose Use it or Keep ours</span>
      <button class="go small" data-action="openFormats">See it →</button></div>`));
  if (stopped.length) rows.push(`<div class="needRow"><span><b>${stopped.length}</b> upload${stopped.length === 1 ? "" : "s"} stopped part-way: ${esc(stopped.map((r) => r.title ?? "a file").join(", ").slice(0, 120))}</span>
      <button class="ghost small" data-action="openNeedUploads">See →</button></div>`);
  el.style.display = rows.length ? "" : "none";
  el.innerHTML = rows.length ? `<div class="k">Needs you</div>${rows.join("")}` : "";
}

/* audit 23 Dec (pillar 4): his papers — practice papers and the papers he sent — on the parent's Today page, newest
   first: the score in one line, the whole report card (with the right answers and why) one tap away */
async function paintPapersDone(el) {
  if (!el) return;
  const { data } = await sb.rpc("paper_check_view");
  // the same paper checked again (sent twice) shows once: its newest check
  const seenT = new Set();
  const list = [...(data ?? [])].sort((a, b) => Number(b.id) - Number(a.id))
    .filter((pc) => { const k = String(pc.title ?? pc.id); if (seenT.has(k)) return false; seenT.add(k); return true; }).slice(0, 5);
  if (!list.length) { el.style.display = "none"; return; }
  el.style.display = "";
  el.innerHTML = `<div class="k">His papers</div>` + list.map((pc) => {
    const set = Number(pc.paper_total) || 0, answered = Number(pc.total) || 0, right = Number(pc.right) || 0;
    const pct = set ? Math.round((100 * right) / set) : answered ? Math.round((100 * right) / answered) : 0;
    return `<details class="paperDone" data-id="${esc(String(pc.id))}" style="border-top:1px solid var(--line);padding:10px 0">
      <summary style="cursor:pointer">
        <b>${esc(pc.title ?? "Paper")}</b> <span class="sub">· ${esc(pc.at ?? "")}</span>
        <span class="sub" style="float:right;white-space:nowrap">${right} right of ${set || answered}${set && answered < set ? ` · ${set - answered} not done` : ""} · ${pct}%</span>
      </summary>
      <div style="margin-top:10px">${paperCardHtml(pc, true)}</div>
    </details>`;
  }).join("");
}

const BANK_LABEL = {
  "Olympiad book": "Olympiad topics",
  "APSMO Division J": "APSMO Division J",
  "AAS numerical reasoning": "AAS · Camberwell Grammar",
  "Edutest numerical reasoning": "Edutest · Kilvington",
  "ICAS Maths": "ICAS · Maths",
  "ELMS": "ELMS · Edutest, McKinnon",
};

async function goParent(opts) {
  // boot already loaded it a moment ago; do not pay for it twice
  const fresh = S.parentLoadedAt && (Date.now() - S.parentLoadedAt) < 5000;
  if (!fresh) await loadParent();
  loadBoard().then((b) => { if ($("pFlight")) $("pFlight").innerHTML = roadHtml(b, false); });
  loadParentWriting();
  paintNeedsYou($("pNeeds"));
  paintPlan($("pPlan"), true);
  paintPapersDone($("pPapersDone"));
  paintPractice($("pPractice"));
  if (!opts?.quiet) { show("parent"); S.view = "parent"; renderHard(); }
  const c = S.pctx ?? {};
  const me = (await sb.auth.getUser()).data?.user?.email ?? "";
  void me;
  $("pWho").textContent = "Parent view";
  if ($("hello")) $("hello").textContent = "Hello,";
  $("pChild").textContent = `${c.student?.name ?? "your child"} — how it is going`;
  const a = c.attempts ?? {}, se = c.sessions ?? {}, st = c.student ?? {};
  void a; void se; void st;
  // the same figures his Home and Progress show, from the same read
  loadBoard().then(async (b) => {
    const wu = warmupToday(await Promise.resolve(sb.rpc("practice_status")).then((r) => r.data, () => null));
    $("pSummary").textContent = `${b.today?.answered ?? 0} questions answered today${wu ? ` (and the warm-up: ${wu.text})` : ""} · ${b.week?.answered ?? 0} in the last 7 days` +
      `${b.week?.right_pct === null || b.week?.right_pct === undefined ? "" : ` · ${b.week.right_pct}% right`} · ` +
      `${b.streak ?? 0} day${(b.streak ?? 0) === 1 ? "" : "s"} in a row`;
  });

  const words = { ready: "Enough to judge", too_early: "Just started",
                  in_progress: "Building up", thin: "Too few to judge",
                  no_content: "No questions yet" };

  // one source of truth: every number below comes from a single read of the truth function
  const TR = S.TR ?? {};
  const rows = TR.families ?? [];
  if (!TR.exam_counts) {
    try { const res = await sb.rpc("exam_counts"); TR.exam_counts = res?.data ?? []; }
    catch (e) { TR.exam_counts = []; console.error("exam_counts failed:", e); }
  }
  S.examCounts = TR.exam_counts ?? [];
  // the Bank screen's one summary line; the per-exam cards now live in its Exams fold
  if (!$("pExams")) {
    const sl = $("pExamSum");
    if (sl) {
      const t = (S.examCounts ?? []).reduce((x, r) => x + Number(r.total ?? 0), 0);
      const rd = (S.examCounts ?? []).reduce((x, r) => x + Number(r.ready ?? 0), 0);
      sl.textContent = `${t.toLocaleString()} questions · ${rd.toLocaleString()} ready for him.`;
    }
    return;
  }
  const banks = TR.content?.banks ?? [];
  const specs = TR.specs ?? [];
  const topicMap = {};
  for (const f of rows) {
    const { data } = await sb.rpc("topic_readiness", { p_family: String(f.family) });
    topicMap[f.family] = data ?? [];
  }

  const cls = (v) => v === "solid" ? "ok" : v === "needs work" ? "red"
    : v === "partly measured" ? "amber" : "grey";

  const SOURCE_SECTION = {
    edutest: "Numerical reasoning", elms: "Mathematics", aas: "Mathematics",
    icas: "Whole paper", amc: "Whole paper", book: "Each contest", apsmo: "Each contest",
  };

  $("pExams").innerHTML = rows.map((f) => {
    const fam = f.label;
    // the count comes from the shared view, so this card and the child's agree
    const syncKey = String(f.family ?? fam).toLowerCase();
    const cRow2 = (S.examCounts ?? []).find((r) => String(r.exam).toLowerCase() === syncKey) ?? {};
    const fallback2 = syncCount(syncKey, "servable") >= 0 ? syncCount(syncKey, "servable") : (f.items ?? 0);
    const examCount = Number(cRow2.total ?? fallback2);
    const examReady = Number(cRow2.ready ?? fallback2);
    const pipeRow = (S.pipeline ?? []).find((p) => String(p.key).toLowerCase() === syncKey) ?? {};
    const pipeTone = examCount === 0 ? "orange" : examCount < 30 ? "amber" : "green";
    const pipeTip = examCount === 0
      ? "No questions for this exam yet — she writes them from what she reads, or from a file you upload."
      : `${examCount} questions for this exam${Number(pipeRow.solved ?? 0) ? ` · ${pipeRow.solved} attempted so far` : ""}. The five exams add up to the total in Help.`;
    const mine = specs.filter((x) => x.family === fam);
    const topics = topicMap[f.family] ?? [];
    const myBanks = (banks ?? []).filter((b) => b && (BANK_FAMILY[b.exam] ?? b.exam) === fam);
    const totalQ = myBanks.reduce((a, b) => a + (b.questions ?? 0), 0);
    const files = myBanks.map((b) => b.from_files).filter(Boolean);

    const when = f.exam_on
      ? new Date(f.exam_on).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" })
      : "no date";

    const sitsMin = Math.max(0, ...(f.schools_list ?? []).map((x) => x.sits_minutes ?? 0));
    const coveredMin = Math.max(0, ...(f.schools_list ?? []).map((x) => x.measured_minutes ?? 0));
    const pct = sitsMin ? Math.round((coveredMin / sitsMin) * 100) : 0;

    const pipeRowE = (S.pipeline ?? []).find((p) => String(p.key).toLowerCase() === syncKey) ?? {};
    const pipeLeft = Math.max(0, examCount - Number(cRow2.attempted ?? 0));
    const pipeSolved = Number(pipeRowE.solved ?? 0);

    // empty is a flag on the one card, not a second copy of it
    const isEmpty = !examCount;

    const schools = (f.schools_list ?? []).map((r, i) => {
      const d = r.sits_on
        ? new Date(r.sits_on).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" })
        : "no date";
      const dd = r.sits_on ? Math.round((new Date(r.sits_on) - new Date()) / 86400000) : null;
      const spec = mine.find((y) => y.sits === r.school) ?? mine[0] ?? {};
      const sections = (spec.sections ?? [{ part: "Whole paper", minutes: r.sits_minutes ?? 0 }]).map((sec) => {
        const own = topics.filter((t) => (SOURCE_SECTION[t.source] ?? "Whole paper") === sec.part && (t.questions ?? 0) > 0);
        const loaded = own.reduce((a2, t) => a2 + (t.questions ?? 0), 0);
        return `<div class="ttSection">
          <div class="ttSectionHead">${esc(sec.part)} <span class="sub">· ${sec.minutes} min in the exam</span>
            <span class="sub" style="float:right">${loaded ? `${loaded} questions` : "none yet"}</span></div>
          ${own.map((t) => `<div class="ttRow">
              <span class="dot ${t.preparedness >= 60 ? "green" : t.preparedness > 0 ? "amber" : "grey"}"></span>
              <span class="ttTopic">${esc(String(t.title).split(" · ").pop())}
                <span class="sub">${t.questions} questions${t.by_coach ? ` · ${t.by_coach} by the coach` : ""}${t.from_files ? ` · ${t.from_files} from files` : ""}</span></span>
              <span class="ttTarget">${t.tried ? `${t.correct}/${t.tried} right` : "not tried"}</span>
              <span class="bar2" style="width:80px"><i style="width:${t.preparedness}%"></i></span>
            </div>`).join("")}
        </div>`;
      }).join("");

      return `<details class="ttMore"><summary>${esc(r.school)} — ${r.sits_minutes ?? 0} min in the exam</summary>
        <div class="ttPaperHead" style="display:none">${esc(r.school)}
          <span class="exDate" id="dl${fam}${i}" style="font-weight:400">${esc(d)}${dd !== null ? ` · ${dd}d` : ""}</span>
          <button class="pencil" title="Change the date" data-action="editDate" data-a0="${fam}${i}" data-a1="${esc(r.school ?? "")}" data-a2="${esc(r.sits_on ?? "")}"
                  data-exam="${esc(r.calendar_name ?? "")}" data-on="${r.sits_on ?? ""}">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
                 stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/>
              <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></button>
        </div>${sections}</details>`;
    }).join("");

    return `<div class="card ttExam">
      <div class="ttHead">
        <span class="ttName">${esc(fam)}</span>
        <span class="chip ${toneForCount(pipeRow.left_to_solve ?? examCount)}"
              title="${examCount} questions · ${pipeRow.solved ?? 0} solved · ${pipeRow.left_to_solve ?? examCount} left to solve. ${(pipeRow.left_to_solve ?? examCount) === 0 ? "Nothing left to practise on." : (pipeRow.left_to_solve ?? examCount) < 30 ? "Thinning: under 30 unsolved." : "A healthy queue."}">
          <b>${examCount}</b> question${examCount === 1 ? "" : "s"}${examReady < examCount ? ` · ${examReady} ready` : ""}</span>
        <span class="chip grey" title="${esc(fam)} sits on ${esc(when)}"><b>${f.days_left ?? 0}</b> days</span>
      </div>
      ${isEmpty ? `<div class="sub" style="margin:8px 0 0">No questions in this exam's bank yet — none uploaded,
        none written.</div>` : `<details class="ttMore"><summary>What is in the bank, topic by topic</summary>
        ${topics.filter((t) => (t.questions ?? 0) > 0).map((t) => `<div class="ttRow">
          <span class="dot ${t.preparedness >= 60 ? "green" : t.preparedness > 0 ? "amber" : "grey"}"></span>
          <span class="ttTopic">${esc(String(t.title).split(" · ").pop())}
            <span class="sub">${t.questions} questions${t.by_coach ? ` · ${t.by_coach} by the coach` : ""}${t.from_files ? ` · ${t.from_files} from files` : ""}</span></span>
          <span class="ttTarget">${t.tried ? `${t.correct}/${t.tried} right` : "not tried"}</span>
        </div>`).join("")}</details>`}
      <div class="bar" style="margin-top:10px">
        <button class="mini" data-gen="${esc(fam)}">Generate 20</button>
        <button class="mini" data-print="${esc(fam)}">Print</button>
      </div>
    </div>`;
  }).join("") || `<div class="sub">Nothing loaded yet.</div>`;

  const sumLine = $("pExamSum");
  if (sumLine) {
    const total = (S.examCounts ?? []).reduce((a, r) => a + Number(r.total ?? 0), 0)
                  || (S.sync?.totals?.questions ?? 0);
    const ready = (S.examCounts ?? []).reduce((a, r) => a + Number(r.ready ?? 0), 0)
                  || (S.sync?.totals?.questions ?? 0);
    const heldBack = Number(S.sync?.totals?.failed ?? 0);
    void heldBack;
    sumLine.textContent = `${total.toLocaleString()} questions across ${(S.examCounts ?? []).filter((r) => Number(r.total ?? 0) > 0).length} exams · ${ready.toLocaleString()} ready for him.`;
  }

  $("pExams").querySelectorAll("[data-gen]").forEach((b) => {
    b.onclick = () => generateFor(b.dataset.gen, 20, b);
  });
  $("pExams").querySelectorAll("[data-print]").forEach((b) => {
    b.onclick = () => printQuestions(b.dataset.print);
  });

}

function strandMode() {
  return document.querySelector('input[name="strandMode"]:checked')?.value ?? "";
}

async function strandModeChanged() {
  // retired Dec 2026: the upload is one form now (openUpload → uploadPaper → read-paper on the server)
  return openUpload();
}

/* where an upload lands: one list, for the parent's upload form and for his paperclip, so both land in the same place */
const UPLOAD_EXAMS = [
  { exam: "AAS numerical reasoning", label: "AAS — Camberwell Grammar" },
  { exam: "ELMS", label: "Edutest — Kilvington (and McKinnon)" },
  { exam: "Olympiad book", label: "Olympiad" },
  { exam: "ICAS Maths", label: "ICAS Mathematics" },
  { exam: "AMC Upper Primary", label: "AMC" },
  { exam: "__other", label: "Something else — school, tutor, a book" },
];
/* a school / tutor paper is saved under his nearest exam, so it is read, checked and served the same way */
function nearestUploadExam() {
  const e = (S.board?.exams ?? []).find((x) => x.exam_on && x.days_left >= 0) ?? (S.board?.exams ?? [])[0];
  return FAMILY_EXAM[e?.family] ?? "AAS numerical reasoning";
}
/* what the first page (or the file's name) says it is — a suggestion he confirms, never a silent choice */
async function guessUploadExam(file) {
  let text = String(file?.name ?? "");
  if (/pdf$/i.test(file?.type ?? "") || /\.pdf$/i.test(file?.name ?? "")) {
    try { text += " " + ((await pdfToPages(file, 1))[0]?.text ?? ""); } catch (_) {}
  }
  const t = text.toLowerCase();
  const hit = /\baas\b|academic assessment|camberwell/.test(t) ? "AAS numerical reasoning"
    : /edutest|kilvington|\belms\b|mckinnon/.test(t) ? "ELMS"
    : /olympiad|apsmo|moems/.test(t) ? "Olympiad book"
    : /\bicas\b|unsw global/.test(t) ? "ICAS Maths"
    : /\bamc\b|australian mathematics competition/.test(t) ? "AMC Upper Primary" : null;
  return hit ? UPLOAD_EXAMS.find((x) => x.exam === hit) : null;
}
function toggleOtherSubject() {
  const other = $("upBank")?.value === "__other";
  $("upOtherSubject")?.classList.toggle("hidden", !other);
}

function openUpload() {
  const panel = $("upPanel"), host = $("upHost");
  if (!panel || !host) return;
  host.appendChild(panel);
  host.closest("details")?.setAttribute("open", "");   // opened from anywhere, the form is never inside a closed fold
  panel.classList.remove("hidden");
  // one option per exam family (the same list his paperclip offers)
  const FAMILIES = UPLOAD_EXAMS;
  const sel = $("upBank");
  if (sel && sel.options.length <= 1) {
    sel.innerHTML = `<option value="">Choose an exam…</option>` +
      FAMILIES.map((f) => `<option value="${esc(f.exam)}">${esc(f.label)}</option>`).join("");
  }
  if ($("upMsg")) $("upMsg").textContent = "";
  panel.scrollIntoView({ block: "center", behavior: "smooth" });
}

/* one paper (and its answer key): saved, turned into pages with their text, then read on the server */
async function uploadPaper() {
  const exam = $("upBank")?.value;
  const qFiles = [...($("upQ")?.files ?? [])], aFiles = [...($("upA")?.files ?? [])];
  const msg = $("upMsg"), btn = $("uploadBtn");
  if (!exam) { msg.textContent = "Choose the exam first."; return; }
  if (!qFiles.length) { msg.textContent = "Choose the question paper."; return; }
  const isImg = (f) => /^image\//.test(f.type || "") || /\.(jpe?g|png|heic|webp)$/i.test(f.name);
  // several photos together are the pages of one paper; several other files are separate papers
  const photosAsOne = qFiles.length > 1 && qFiles.every(isImg);
  const papers = photosAsOne ? [qFiles.sort((x, y) => x.name.localeCompare(y.name, undefined, { numeric: true }))]
                             : qFiles.map((f) => [f]);
  if (aFiles.length && papers.length > 1) {
    msg.textContent = "An answer key goes with one paper. Upload the papers one at a time when each has its own key.";
    return;
  }
  // an answer key on its own would be read as a paper of questions — stop that before anything is saved
  const keyLike = papers.flat().find((f) => /answer|key|solution/i.test(f.name));
  if (keyLike && !aFiles.length) {
    msg.textContent = `"${keyLike.name}" looks like an answer key. Put the question paper in box 1 and this file in box 2, then upload them together.`;
    return;
  }
  const official = !!$("upOfficial")?.checked && exam !== "__other";
  const otherSubject = exam === "__other" ? ($("upOtherSubject")?.value || "maths") : null;
  const examSaved = otherSubject ? nearestUploadExam() : exam;
  const examKey = /aas/i.test(exam) ? "aas" : /elms|edutest/i.test(exam) ? "edutest" : /icas/i.test(exam) ? "icas"
    : /amc/i.test(exam) ? "amc" : "olympiad";
  btn.disabled = true;
  let done = 0;
  for (const files of papers) {
    const first = files[0];
    const label = files.length > 1 ? `${first.name} and ${files.length - 1} more page${files.length > 2 ? "s" : ""}` : first.name;
    let qId = null;
    try {
      msg.textContent = `Saving ${label}…`;
      qId = await savePaperFile(first, examSaved, { role: "questions",
        strand_hint: (otherSubject ? "From school / tutor · " : "") + first.name.replace(/\.[a-z0-9]+$/i, "").trim(),
        authority: official ? `official_${examKey}` : null });
      if (otherSubject) await sb.rpc("set_paper_other", { p_id: Number(qId), p_subject: otherSubject });
      let aId = null;
      if (aFiles.length) {
        msg.textContent = "Saving the answer key…";
        aId = await savePaperFile(aFiles[0], examSaved, { role: "answers", answers_for: qId });
      }
      await preparePaperPages(qId, files, (i, n) => { msg.textContent = `${label}: preparing page ${i} of ${n}…`; });
      if (aId) await preparePaperPages(aId, aFiles, (i, n) => { msg.textContent = `Answer key: preparing page ${i} of ${n}…`; });
      // the server reads it; this only starts it. If the start is lost, the file list starts it again by itself.
      sb.functions.invoke("read-paper", { body: { paper_id: qId } }).then(() => {}, () => {});
      done++;
    } catch (e) {
      // a half-saved upload is removed, so the list never shows a file that cannot be read
      if (qId) await Promise.resolve(sb.rpc("delete_paper", { p_id: Number(qId) })).then(() => {}, () => {});
      msg.textContent = `${label} did not work, and nothing of it was kept: ` + (e?.message ?? e);
      btn.disabled = false;
      loadPapersToRead();
      return;
    }
  }
  msg.textContent = `${done === 1 ? "Reading" : `Reading ${done} papers`} on the server — you can close this. Each question is checked${aFiles.length ? " against the answer key" : ""}; anything that does not match goes to your review list.`;
  $("upQ").value = ""; if ($("upA")) $("upA").value = "";
  btn.disabled = false;
  loadPapersToRead();
}

/* 30 Dec: the original goes straight into storage (no size limit, no database timeout), then one small call records
   it. Sending the whole file through the database as text timed out on a bigger PDF and nothing was kept. */
async function storeOriginal(file, exam) {
  const { data: owner } = await sb.rpc("my_student_id");
  if (!owner) throw new Error("could not find whose papers these are — sign in again");
  const path = `${owner}/orig-${Date.now()}-${safeName(file.name || "upload")}`;
  const mime = file.type || "application/octet-stream";
  const up = await sb.storage.from("papers").upload(path, file, { upsert: true, contentType: mime });
  if (up.error) throw new Error(`${file.name} could not be stored: ${up.error.message}`);
  const { data: id, error } = await sb.rpc("register_upload", { p_exam: exam, p_name: file.name || "upload", p_mime: mime, p_path: path, p_size: file.size ?? 0 });
  if (error || !id) {
    sb.storage.from("papers").remove([path]).then(() => {}, () => {});
    throw new Error(`${file.name} could not be saved: ${error?.message ?? "no id"}`);
  }
  return id;
}

async function savePaperFile(file, exam, extra) {
  const id = await storeOriginal(file, exam);
  // saved by the server: a direct update is silently refused, because the row is the child's
  const { error: e2 } = await sb.rpc("set_paper_details", {
    p_id: Number(id), p_role: extra.role, p_strand: extra.strand_hint ?? null,
    p_authority: extra.authority ?? null, p_answers_for: extra.answers_for ? Number(extra.answers_for) : null });
  if (e2) throw new Error(`${file.name}: ${e2.message}`);
  return id;
}

/* a PDF becomes page pictures plus each page's own text; a photo is one page; a text file is one page of text */
async function preparePaperPages(paperId, fileOrFiles, onPage) {
  const files = Array.isArray(fileOrFiles) ? fileOrFiles : [fileOrFiles];
  const { data: owner } = await sb.rpc("my_student_id");
  let no = 0;
  const put = async (blob, text, ext, type) => {
    no += 1;
    const path = `${owner}/page-${paperId}-${no}.${ext}`;
    const up = await sb.storage.from("papers").upload(path, blob, { upsert: true, contentType: type });
    if (up.error) throw new Error(`page ${no} could not be stored: ${up.error.message}`);
    const rec = await sb.from("paper_pages").upsert({ paper_id: paperId, page_no: no, path, text: text || null, done: false },
      { onConflict: "paper_id,page_no" });
    if (rec.error) throw new Error(`page ${no} could not be recorded: ${rec.error.message}`);
  };
  for (const file of files) {
    if (fileKind(file) === "pdf") {
      const pages = await pdfToPages(file, 40);
      if (pages.cut) throw new Error(`${file.name} has ${pages.length + pages.cut} pages; up to 40 can be read at once. Split it into parts and upload each.`);
      for (let i = 0; i < pages.length; i++) { onPage?.(no + 1, pages.length); await put(pages[i].blob, pages[i].text, "jpg", "image/jpeg"); }
    } else if ((file.type || "").startsWith("image/") || /\.(jpe?g|png|webp)$/i.test(file.name)) {
      onPage?.(no + 1, files.length); await put(file, "", "jpg", file.type || "image/jpeg");
    } else {
      // audit 23 Dec: a web page or text file was one "page" and the reader sees at most 12,000 characters of a page,
      // so a long practice page lost every question past the first few. Now it is split, at question boundaries,
      // into pages the reader can take whole; a drawing inside a question is named, never silently dropped.
      const chunks = textPages(await file.text(), /\.html?$/i.test(file.name) || /html/.test(file.type || ""));
      for (const c of chunks) { onPage?.(no + 1, chunks.length); await put(new Blob([c], { type: "text/plain" }), c, "txt", "text/plain"); }
    }
  }
}

/* a web page or text file as reader-sized pages: question blocks kept whole, about 9,000 characters a page */
function textPages(raw, isHtml, size = 9000) {
  let blocks = [];
  if (isHtml && typeof DOMParser !== "undefined") {
    const doc = new DOMParser().parseFromString(String(raw ?? ""), "text/html");
    doc.querySelectorAll("script, style, noscript").forEach((n) => n.remove());
    doc.querySelectorAll("svg, img, canvas").forEach((n) => n.replaceWith(doc.createTextNode(" [this question has a drawing] ")));
    // a page that is not drawn has no line breaks in its text: put one after every block, so questions stay apart
    doc.querySelectorAll("p, div, li, br, h1, h2, h3, h4, h5, h6, tr, section, article").forEach((n) => n.after(doc.createTextNode("\n")));
    const qs = [...doc.querySelectorAll(".q, .question, [class*='question']")].filter((n) => !n.parentElement?.closest(".q, .question"));
    const clean = (t) => String(t ?? "").replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
    blocks = qs.length >= 3 ? qs.map((n) => clean(n.innerText || n.textContent)) : clean(doc.body?.innerText || doc.body?.textContent || "").split(/\n{2,}|\n(?=\s*(?:Q(?:uestion)?\s*)?\d{1,3}[.)]\s)/);
  } else {
    blocks = String(raw ?? "").split(/\n\s*\n|\n(?=\s*(?:Q(?:uestion)?\s*)?\d{1,3}[.)]\s)/);
  }
  const pages = []; let cur = "";
  for (const b of blocks.map((x) => x.trim()).filter(Boolean)) {
    // a single block longer than a page (a long reading passage) is cut at sentence ends
    const parts = b.length <= size ? [b] : b.match(new RegExp(`[\\s\\S]{1,${size}}(?:[.!?](?=\\s)|$)`, "g")) ?? [b];
    for (const part of parts) {
      if (cur && cur.length + part.length + 2 > size) { pages.push(cur); cur = ""; }
      cur = cur ? `${cur}\n\n${part}` : part;
    }
  }
  if (cur) pages.push(cur);
  return pages.length ? pages : [String(raw ?? "").slice(0, size)];
}

/* the PDF reader, kept with the app (assets/vendor/pdfjs, pdf.js 4.6.82 "legacy" build): the normal build needs
   Promise.withResolvers, which an iPad on iOS before 17.4 does not have — "promise with resolvers is not a function"
   (21 Dec). The legacy build carries what older Safari lacks; the line below covers the page itself too. */
if (typeof Promise.withResolvers !== "function") {
  Promise.withResolvers = function () { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
}
let pdfjsLib = null;
async function loadPdfjs() {
  if (pdfjsLib) return pdfjsLib;
  const base = new URL("vendor/pdfjs/", import.meta.url ?? location.href).href;
  pdfjsLib = await import(base + "pdf.min.mjs");
  pdfjsLib.GlobalWorkerOptions.workerSrc = base + "pdf.worker.min.mjs";
  return pdfjsLib;
}

/* each page: a picture for layout and figures, and its own text so nothing is mis-read */
async function pdfToPages(file, maxPages) {
  const pdfjs = await loadPdfjs();
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const out = [];
  for (let i = 1; i <= Math.min(doc.numPages, maxPages); i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    const text = tc.items.map((it) => (it.str ?? "") + (it.hasEOL ? "\n" : " ")).join("").replace(/[ \t]+/g, " ").trim();
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(2.5, 1400 / base.width) });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height);
    await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
    out.push({ blob: await new Promise((res) => canvas.toBlob(res, "image/jpeg", 0.82)), text });
  }
  out.cut = Math.max(0, doc.numPages - maxPages);    // pages past the limit: said out loud, never dropped in silence
  return out;
}

function closeUpload() {
  $("upPanel")?.classList.add("hidden");
  loadPapersToRead();
}

/* any file: images and pdf pages go up as pictures, documents are read as words */
/* read a file into base64, so the database can hold the original */
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(new Error("could not read the file"));
    r.readAsDataURL(file);
  });
}

/* every upload is kept exactly as it arrived, in the database, before parsing */
async function saveOriginal(file, userId, exam) {
  try { return await storeOriginal(file, exam); } catch (_) { return null; }
}

/* the file is stored as a paper first, so there is something to open later */
async function keepPaper(file, userId, exam, pages, questions, savedId) {
  try {
    const clean = safeName(file.name || "paper.pdf");
    const path = `${userId}/${Date.now()}-${clean}`;
    const up = await sb.storage.from("papers").upload(path, file, { upsert: true, contentType: file.type || "application/pdf" });
    if (up.error && !savedId) return null;

    if (savedId) {
      // the original is already in the database; this just points at a copy for reading
      await sb.from("papers").update({ path, pages, questions }).eq("id", savedId);
      return savedId;
    }
    const { data } = await sb.from("papers").insert({
      student_id: userId, exam, title: file.name || "Paper", path, pages, questions,
      mime: file.type || null, size_bytes: file.size || null,
    }).select("id").single();
    return data?.id ?? null;
  } catch (_) { return null; }
}

/* one button: save the file with a progress bar, then read it in the background */
/* the Photo button: either his working, or a question he cannot start */
function askPhotoReason() {
  return new Promise((resolve) => {
    const wrap = document.createElement("div");
    wrap.className = "qcard";
    wrap.innerHTML = `<div class="q" style="font-size:16px">What have you sent me?</div>
      <div class="bar">
        <button class="go small" data-a="working">My working, so far</button>
        <button class="ghost small" data-a="stuck">A question I am stuck on</button>
        <button class="ghost small" data-a="paper">My answers to a paper I just did</button>
        <button class="ghost small" data-a="newpaper">A new question paper (to add to Quest)</button>
      </div>
      <div class="hint" style="margin-top:8px">If you are in the middle of a question I already know it is your
        working — this is only for when you send something else.</div>`;
    $("chatWrap").appendChild(wrap);
    stickBottom();
    wrap.querySelectorAll("button").forEach((b) => {
      b.onclick = () => { wrap.remove(); resolve(b.dataset.a); };
    });
  });
}

/* choosing a file is not uploading it: show what was chosen, then let them press Upload */
let stagedFiles = [];
function stageFiles(input) {
  // retired Dec 2026: the upload is one form now (openUpload → uploadPaper → read-paper on the server)
  return openUpload();
}

async function uploadAndRead(input) {
  // retired Dec 2026: the upload is one form now (openUpload → uploadPaper → read-paper on the server)
  return openUpload();
}

/* the reading is the server's job now; this just keeps asking it for the next page */
async function readInBackground(file, userId, exam, paperId, strand = "") {
  // retired Dec 2026: the upload is one form now (openUpload → uploadPaper → read-paper on the server)
  return openUpload();
}

/* ask the server to read page after page; never call it done while pages remain */
let queueTimer = null;
let queueFails = 0;             // consecutive failures; every retry is a paid model call, so it stops at 3
function retryQueueLater() {
  queueFails++;
  if (queueFails >= 3) {
    paintTopProgress(0, 0);
    S.lastReadError = `Reading stopped after 3 failed tries (${S.lastReadError || "no reason given"}). Upload the file again to retry.`;
    loadPapersToRead();
    return;
  }
  queueTimer = setTimeout(runServerQueue, 25000);
  loadPapersToRead();
}
async function runServerQueue() {
  if (queueTimer) { clearTimeout(queueTimer); queueTimer = null; }

  for (let guard = 0; guard < 40; guard++) {
    const { data: next } = await sb.rpc("next_parse_page");
    if (!next) break;

    const { data: prog0 } = await sb.rpc("parse_progress");
    if (prog0) {
      paintTopProgress(prog0.pages_done ?? 0, prog0.pages_total || 1,
        `Reading ${prog0.pages_done ?? 0} of ${prog0.pages_total ?? 1}`);
    }

    const { data, error } = await sb.functions.invoke("parse-page", {
      body: { paper_id: next.paper_id, page: next.page_no },
    });

    // the function reports its own failures in the body, with the reason
    if (data?.error) {
      S.lastReadError = data.detail ? `${data.error}: ${String(data.detail).slice(0, 120)}` : data.error;
      retryQueueLater();
      return;
    }
    if (error) {
      S.lastReadError = error.message ?? "the reader did not answer";
      retryQueueLater();
      return;
    }
    S.lastReadError = "";
    queueFails = 0;
  }

  const { data: prog } = await sb.rpc("parse_progress");
  if (prog && (prog.remaining ?? 0) > 0) {
    // there is still work: leave the bar up and come back to it
    paintTopProgress(prog.pages_done ?? 0, prog.pages_total || 1,
      `Reading ${prog.pages_done ?? 0} of ${prog.pages_total ?? 1} — paused`);
    queueTimer = setTimeout(runServerQueue, 20000);
    return;
  }

  paintTopProgress(0, 0);
  loadPapersToRead();
}


/* cut the figure out of the page, and keep it as its own picture */
async function cropDiagram(pageBlob, box, userId) {
  try {
    const url = URL.createObjectURL(pageBlob);
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const sx = Math.round(box.x * img.naturalWidth);
    const sy = Math.round(box.y * img.naturalHeight);
    const sw = Math.max(40, Math.round(box.w * img.naturalWidth));
    const sh = Math.max(30, Math.round(box.h * img.naturalHeight));

    const pad = 12;
    const cw = Math.min(img.naturalWidth - sx, sw + pad * 2);
    const ch = Math.min(img.naturalHeight - sy, sh + pad * 2);

    const canvas = document.createElement("canvas");
    canvas.width = cw * 2; canvas.height = ch * 2;          // twice the size, so it stays sharp
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, sx - pad, sy - pad, cw, ch, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise((res) => canvas.toBlob(res, "image/png"));
    URL.revokeObjectURL(url);
    if (!blob) return null;

    const path = `${userId}/fig-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.png`;
    const up = await sb.storage.from("papers").upload(path, blob, { upsert: true, contentType: "image/png" });
    return up.error ? null : path;
  } catch (_) { return null; }
}


async function readPaper(input) {
  // retired Dec 2026: the upload is one form now (openUpload → uploadPaper → read-paper on the server)
  return openUpload();
}

function safeName(n) { return n.replace(/[^a-z0-9.]/gi, "").slice(-40) || "file"; }

function fileKind(f) {
  const t = (f.type || "").toLowerCase();
  const n = (f.name || "").toLowerCase();
  if (t.startsWith("image/")) return "image";
  if (t === "application/pdf" || n.endsWith(".pdf")) return "pdf";
  if (n.endsWith(".docx")) return "docx";
  if (n.endsWith(".html") || n.endsWith(".htm") || t === "text/html") return "html";
  if (n.endsWith(".md") || n.endsWith(".txt") || n.endsWith(".csv") || n.endsWith(".json") ||
      t.startsWith("text/")) return "text";
  return "unknown";
}

document.addEventListener("change", (e) => {
  if (e.target && (e.target.id === "upStrandPick" || e.target.name === "strandMode" || e.target.name === "authMode")) updateDest();
});

function updateDest() {
  // retired Dec 2026: the upload is one form now (openUpload → uploadPaper → read-paper on the server)
  return openUpload();
}

async function extractOne(blob, uid, name, onStrand) {
  const path = `${uid}/${name}`;
  const up = await sb.storage.from("papers").upload(path, blob, { upsert: true, contentType: blob.type || "image/jpeg" });
  if (up.error) throw new Error(up.error.message);
  return await callExtract({ path }, onStrand);
}

async function extractText(text, onStrand) {
  if (!text || text.trim().length < 20) throw new Error("no readable text in it");
  return await callExtract({ text: text.slice(0, 60000) }, onStrand);
}

async function callExtract(body, onStrand) {
  // retired Dec 2026: the upload is one form now (openUpload → uploadPaper → read-paper on the server)
  return openUpload();
}

async function pdfToImages(file, maxPages) {
  const pdfjs = await loadPdfjs();
  const buf = await file.arrayBuffer();
  const doc = await pdfjs.getDocument({ data: buf }).promise;
  const out = [];
  const n = Math.min(doc.numPages, maxPages);
  for (let i = 1; i <= n; i++) {
    const page = await doc.getPage(i);
    // scale so the page is about 1400 px wide: legible for the model, small enough to send
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(2.5, 1400 / base.width);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height);
    await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
    const blob = await new Promise((res) => canvas.toBlob(res, "image/jpeg", 0.82));
    out.push(blob);
  }
  return out;
}

async function solveBlanks() {
  // retired Dec 2026: the upload is one form now (openUpload → uploadPaper → read-paper on the server)
  return openUpload();
}

async function submitUpload() {
  // retired Dec 2026: the upload is one form now (openUpload → uploadPaper → read-paper on the server)
  return openUpload();
}

/* from the chat, a parent can drop in a paper or a photo of one */
async function addFromChat() {
  await openBank();
  openUpload();
}

function parentDictate() {
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const btn = $("pMic");
  if (!Rec) { btn.disabled = true; btn.title = "This browser cannot listen"; return; }
  if (S.pMicOn) { S.pMic?.stop(); return; }
  const r = new Rec();
  r.lang = "en-AU"; r.interimResults = true; r.continuous = true;
  r.onresult = (e) => {
    let said = "";
    for (let i = e.resultIndex; i < e.results.length; i++) said += e.results[i][0].transcript;
    $("pSay").value = said.trim();
  };
  r.onend = () => { S.pMicOn = false; btn.classList.remove("on"); };
  r.onerror = () => { S.pMicOn = false; btn.classList.remove("on"); };
  S.pMic = r; S.pMicOn = true; btn.classList.add("on");
  r.start();
}

async function openParentChat() {
  show("pchat");
  await loadChat("pchatWrap", true);
}

/* the whole conversation, kept for good, read from the one place */
async function loadChat(boxId, parentSide) {
  const box = $(boxId);
  if (!box) return;
  const { data } = await sb.rpc("truth");
  const history = (parentSide ? data?.parent_chat : data?.chat) ?? [];
  // the parent's conversation goes with every question, so she continues it instead of starting over each time
  if (parentSide) S.pHist = history.slice(-10).map((m) => ({ role: m.role === "atharv" ? "atharv" : "coach", content: String(m.body ?? "") }));
  box.innerHTML = "";
  if (!history.length) {
    const hello = parentSide
      ? "Hello. Ask me anything about how he is going — what he has done this week, which technique is costing him marks, or what to add next."
      : "Hello — good to see you. Ready when you are.";
    if (parentSide) pBubble("coach", hello); else bubble("coach", hello);
    return;
  }
  history.forEach((m) => {
    const role = m.role === "atharv" ? "me" : "coach";
    if (parentSide) {
      const d = document.createElement("div");
      d.className = "msg " + role;
      d.innerHTML = formatCoachHtml(m.body);
      if (m.created_at) { ensureDayLine(box, m.created_at); stampTime(d, m.created_at); }
      box.appendChild(d);
      if (role === "coach") { showMistakePhotos(d); fillPaperCards(d); showQuestionCards(d); }   // [[paper:22]] showed as text in older messages
    } else {
      bubble(role, m.body, undefined, m.created_at ?? null);
    }
  });
  box.scrollTop = box.scrollHeight;
}

/* every message is kept, not just the last few */
async function keepChat(role, body, thread) {
  try {
    const { error } = await sb.rpc("save_chat", {
      p_role: role, p_body: body, p_thread: thread ?? "child",
    });
    if (error) console.warn("the message was not saved:", error.message);
  } catch (e) { console.warn("the message was not saved:", e?.message); }
}

function pBubble(role, text, at) {
  const d = document.createElement("div");
  d.className = "msg " + role;
  d.innerHTML = role === "coach" ? (formatCoachHtml(text) || esc(text)) : esc(text);
  if (role !== "think") { const when = at ?? Date.now(); ensureDayLine($("pchatWrap"), when); stampTime(d, when); }
  $("pchatWrap").appendChild(d);
  if (role === "coach") { showMistakePhotos(d); fillPaperCards(d); showQuestionCards(d); }
  stickBottom();
  return d;
}

/* [[q:215:7]] in a coach message = that question, drawn as he would get it: its words, its grid, its picture (a drawn
   figure or the piece cut from the paper's page) and its options. 23 Dec: asked to "show the questions with the
   diagrams like you would present it to my son", she could only describe them — the chat had no way to draw them. */
function showQuestionCards(el) {
  if (!el || !/\[\[q:\d+:\d+\]\]/.test(el.innerHTML)) return;
  el.innerHTML = el.innerHTML.replace(/\[\[q:(\d+):(\d+)\]\]/g,
    (_, c, i) => `<div class="qcard chatQ" data-ch="${c}" data-idx="${i}" style="border-width:1px;border-color:var(--line);margin:10px 0"><div class="sub">Loading the question…</div></div>`);
  el.querySelectorAll(".chatQ").forEach(async (box) => {
    try {
      const { data, error } = await sb.from("problems").select("chapter, idx, prompt, options, diagram_svg, diagram_url, diagram_box, status")
        .eq("chapter", Number(box.dataset.ch)).eq("idx", Number(box.dataset.idx)).maybeSingle();
      if (error || !data) { box.innerHTML = `<div class="sub">(That question could not be found.)</div>`; return; }
      const { passage, question } = splitPassage(data.prompt);
      // options stored with their letters ("A 9", "B 12" …) keep one letter, not two
      const raw = Array.isArray(data.options) ? data.options.map(String) : [];
      const lettered = raw.length > 1 && raw.every((o, k) => new RegExp(`^\\s*\\(?${"ABCDE"[k]}(?:[).:]|\\s)`).test(o));
      const opts = lettered ? raw.map((o) => o.replace(/^\s*\(?[A-E](?:[).:]\s*|\s+)/, "")) : raw;
      box.innerHTML = (passage ? `<div class="sub" style="white-space:pre-wrap;margin-bottom:8px">${esc(passage)}</div>` : "") +
        `<div class="q" style="font-size:16px;white-space:pre-wrap">${promptHtml(question)}</div>` +
        (data.diagram_svg ? `<div class="diagram">${data.diagram_svg}</div>`
          : data.diagram_url ? `<div class="diagram"><img src="${esc(data.diagram_url)}" alt="the picture for this question" loading="lazy"></div>`
          : data.diagram_box ? `<div class="diagram" id="chatCrop-${data.chapter}-${data.idx}">Loading the picture…</div>` : "") +
        (opts.length ? `<div class="optList" style="display:grid;gap:6px;margin-top:8px">${opts.map((o, k) =>
          `<div style="border:1px solid var(--line);border-radius:10px;padding:8px 10px"><b>${"ABCDE"[k] ?? k + 1}</b>&nbsp; ${esc(o)}</div>`).join("")}</div>` : "") +
        `<div class="sub" style="margin-top:6px">Question ${data.idx} · topic ${data.chapter}${data.status === "cleared" || data.status === "provisional" ? "" : " · not given to him (" + esc(data.status) + ")"}</div>`;
      if (!data.diagram_svg && !data.diagram_url && data.diagram_box
          && !(await pageCrop(data.chapter, data.idx, `chatCrop-${data.chapter}-${data.idx}`))) {
        const c = document.getElementById(`chatCrop-${data.chapter}-${data.idx}`); if (c) c.textContent = "(The picture could not be opened.)";
      }
    } catch (_) { box.innerHTML = `<div class="sub">(That question could not be shown.)</div>`; }
  });
}

/* [[photo:123]] in a coach message to a parent = his own page, from a mistake he keeps making. The database only
   hands over a photo of HIS working, and only while it is kept (6 months); the picture is a short-lived private link. */
function showMistakePhotos(el) {
  if (!el || !/\[\[photo:\d+\]\]/.test(el.innerHTML)) return;
  el.innerHTML = el.innerHTML.replace(/\[\[photo:(\d+)\]\]/g,
    (_, id) => `<span class="mistakePhoto" data-review="${id}">Loading his page…</span>`);
  el.querySelectorAll(".mistakePhoto").forEach(async (box) => {
    try {
      const { data: path } = await sb.rpc("mistake_photo", { p_review: Number(box.dataset.review) });
      if (!path) { box.textContent = "(That photo is no longer kept — photos of his working are deleted after 6 months.)"; return; }
      const { data: url } = await sb.storage.from("working").createSignedUrl(path, 3600);
      if (!url?.signedUrl) { box.textContent = "(The photo could not be opened.)"; return; }
      box.innerHTML = `<a href="${esc(url.signedUrl)}" target="_blank" rel="noopener"><img src="${esc(url.signedUrl)}" alt="Atharv's working for this mistake" loading="lazy"></a>`;
    } catch (_) { box.textContent = "(The photo could not be opened.)"; }
  });
}

async function askParent(text) {
  keepChat("atharv", text, "parent");
  pBubble("think", "…");
  S.pHist = [...(S.pHist ?? []), { role: "atharv", content: text }].slice(-12);
  const { data, error } = await sb.functions.invoke("coach-chat", {
    body: {
      mode: "parent",
      messages: S.pHist.slice(-10),
      note: `${text}\n\n(Continue our conversation. Do not greet me as a stranger.)`,
    },
  });
  document.querySelector("#pchatWrap .msg.think")?.remove();
  const said = data?.reply ?? data?.say ?? "";
  if (said) S.pHist = [...S.pHist, { role: "coach", content: said }].slice(-12);
  if (said) keepChat("coach", said, "parent");
  if (error || data?.error) { pBubble("coach", await whyNoCoach(error, data)); return; }
  pBubble("coach", said || "I could not reach the coach. Try again in a moment.");
}

async function sendParent() {
  micsOffForSend();
  const box = $("pSay");
  const text = box.value.trim();
  if (!text) return;
  box.value = "";
  S.forceScroll = true;
  pBubble("me", text);
  await askParent(text);
}

async function scanContent() {
  const btn = $("scanBtn");
  btn.disabled = true;
  $("contentMsg").textContent = "Reading the bank…";
  $("contentList").innerHTML = ""; $("applyBar").style.display = "none";

  // retired: checking and correcting belong to the gate and the aligner
  const data = { items: [] }, error = null;
  btn.disabled = false;
  if (error || data?.error) { $("contentMsg").textContent = "Could not check: " + (error?.message || data?.error); return; }

  const props = data.proposals ?? [];
  $("contentMsg").textContent = props.length
    ? `${props.length} of ${data.checked} checked need a change.`
    : `All ${data.checked} checked came back right.`;

  $("contentList").innerHTML = props.map((p, i) => `
    <div class="trick" style="align-items:flex-start">
      <input type="checkbox" data-i="${i}" checked style="width:22px;height:22px;flex:0 0 22px;margin-top:2px">
      <div>
        <div class="tt">Ch${p.chapter} Q${p.idx} · ${esc(p.verdict)}</div>
        <div class="tp">${esc(p.prompt).slice(0, 160)}</div>
        <div class="sub" style="margin-top:6px">stored: <b>${esc(p.was || "—")}</b> → proposed: <b>${esc(p.answer || "—")}</b></div>
        <div class="sub">${esc(p.why || "")}</div>
        <div class="te">${esc(p.method || "")}</div>
      </div>
    </div>`).join("");
  $("applyBar").style.display = props.length ? "flex" : "none";
  window.__proposals = props;
}

async function applyContent() {
  const props = window.__proposals ?? [];
  const picked = [...document.querySelectorAll("#contentList input:checked")]
    .map((el) => props[Number(el.dataset.i)]).filter(Boolean);
  if (!picked.length) { $("contentMsg").textContent = "Nothing ticked."; return; }

  $("contentMsg").textContent = "Applying…";
  const data = { applied: 0 }, error = null;
  if (error || data?.error) { $("contentMsg").textContent = "Could not apply: " + (error?.message || data?.error); return; }
  $("contentMsg").textContent = `${data.applied} corrected, and logged in content_changes.`;
  $("contentList").innerHTML = ""; $("applyBar").style.display = "none";
}

async function resetProgress() {
  const first = confirm(
    "Reset all progress for Atharv?\n\n" +
    "This deletes every attempt, test score, badge, streak, chat message and weekly note, " +
    "and sets his XP back to zero.\n\n" +
    "The timetable and the question bank stay. This cannot be undone.");
  if (!first) return;

  const word = prompt("Type RESET (in capitals) to confirm.");
  if (word !== "RESET") { $("resetMsg").textContent = "Nothing was deleted."; return; }

  const { data, error } = await sb.rpc("reset_progress", { p_confirm: "RESET" });
  if (error) { $("resetMsg").textContent = error.message; return; }
  $("resetMsg").textContent =
    `Done. ${data.attempts} attempts, ${data.tests} tests, ${data.badges} badges and ` +
    `${data.sessions} sessions removed. XP back to zero.`;
  await goParent();
}

async function parentWeekly() {
  // 23 Dec: the weekly summary is an assessment, like a paper's report card, counted from his own records in one
  // read (weekly_review) — not a paragraph written by the model. The history loads first, so nothing is wiped.
  await openParentChat();
  const ask = "Give me this week's summary.";
  pBubble("me", ask);
  keepChat("atharv", ask, "parent");
  const [{ data: w, error }, board, dq, wud] = await Promise.all([sb.rpc("weekly_review"), loadBoard(),
    Promise.resolve(sb.rpc("doubts_between", { p_days: 7 })).then((r) => r.data ?? null, () => null),
    Promise.resolve(sb.rpc("warmup_days_between", { p_days: 7 })).then((r) => r.data ?? null, () => null)]);
  if (error || !w) { pBubble("coach", "The weekly summary could not be worked out just now: " + (error?.message ?? "no data")); return; }
  const text = weeklyText({ ...w, doubts: dq, warmup_days: wud }, board);
  pBubble("coach", text);
  keepChat("coach", text, "parent");
  S.pHist = [...(S.pHist ?? []), { role: "atharv", content: ask }, { role: "coach", content: text }].slice(-12);
}
function weeklyText(w, board) {
  const name = Object.fromEntries((board?.exams ?? []).map((e) => [e.family, e.badge || e.name]));
  const pct = (r, n) => n ? `${Math.round((100 * r) / n)}%` : "—";
  const top = (x) => `${x.topic}${name[x.exam] ? ` (${name[x.exam]})` : ""}`;
  const L = [];
  L.push(`**This week · ${w.from} – ${w.to}**`);
  L.push(`- ${w.answered} questions, ${w.right} right (${pct(w.right, w.answered)})${w.prev_answered ? ` — the week before: ${w.prev_answered} at ${pct(w.prev_right, w.prev_answered)}` : ""}`);
  const wu = [];
  if (w.tables?.n) wu.push(`${w.tables.n} tables (${w.tables.right} right)`);
  if (w.formulas?.n) wu.push(`${w.formulas.different} formulas and conversions practised`);
  L.push(`- Practised on ${w.days} day${w.days === 1 ? "" : "s"}${wu.length ? ` · warm-up: ${wu.join(", ")}` : ""}${w.writing ? ` · ${w.writing} writing piece${w.writing === 1 ? "" : "s"}` : ""}`);
  if (w.warmup_days != null && w.days) L.push(`- Warm-up done on ${w.warmup_days} of the ${w.days} day${w.days === 1 ? "" : "s"} he practised${w.warmup_days < w.days ? " (Ananya does not bring it up when he only comes with a doubt)" : ""}`);
  L.push("", "**Improved**");
  if ((w.improved ?? []).length) w.improved.slice(0, 5).forEach((x) => L.push(`- ${top(x)}: ${x.now} this week, was ${x.before}`));
  else L.push("- Nothing moved up clearly yet (a topic needs 4 or more answers this week and before to compare).");
  if ((w.strong ?? []).length) { L.push("", "**Strong this week**"); w.strong.slice(0, 5).forEach((x) => L.push(`- ${top(x)}: ${x.now}`)); }
  L.push("", "**Needs work**");
  if ((w.to_improve ?? []).length) w.to_improve.forEach((x) => L.push(`- ${top(x)}: ${x.now} this week${x.before ? ` (before: ${x.before})` : ""}`));
  else L.push("- No topic under 60% this week.");
  if ((w.mistakes ?? []).length) { L.push("", "**Mistakes that came back**"); w.mistakes.slice(0, 4).forEach((m) => L.push(`- ${m.mistake}: ${m.times} times in his working`)); }
  if ((w.papers ?? []).length) {
    L.push("", "**Papers**");
    w.papers.forEach((p) => L.push(`- ${p.title ?? "A paper"} (${p.at}): ${p.right} right of ${p.answered} answered${p.set && p.set > p.answered ? `, ${p.set - p.answered} not done` : ""}`));
  }
  // 31 Dec: the doubts he brought (he often comes only to ask one) — and how often the warm-up was skipped, so a parent
  // knows without Ananya nagging him
  const dq = w.doubts;
  if (dq && Number(dq.n) > 0) {
    const linked = (dq.topics ?? []).filter((t) => t.topic !== "not linked to a topic");
    L.push("", "**Doubts he asked**", `- ${dq.n} doubt${Number(dq.n) === 1 ? "" : "s"} this week${linked.length ? `, most on ${linked.slice(0, 2).map((t) => `${t.topic} (${t.n})`).join(" and ")}` : ""}`);
    (dq.items ?? []).slice(0, 4).forEach((d) => L.push(`- ${d.at}: ${d.about}`));
  }
  const next = [];
  (w.to_improve ?? []).slice(0, 2).forEach((x) => next.push(`practise ${top(x)}`));
  if ((w.mistakes ?? [])[0]) next.push(`fix the habit "${w.mistakes[0].mistake}" (write every step)`);
  const nx = (board?.exams ?? []).find((e) => e.exam_on && e.days_left >= 0);
  if (nx) next.push(`one timed practice paper for ${nx.name} (${nx.days_left} days to go)`);
  if (next.length) { L.push("", "**Next week**"); next.forEach((n) => L.push(`- ${n[0].toUpperCase()}${n.slice(1)}`)); }
  return L.join("\n");
}

/* ------------------------------------------------------------- landing -- */
function goHome() {
  if (S.isParent && !S.preview) return goParent();
  return goLanding();
}

/* picking up exactly where he stopped */
function resumeSession(keepScreen) {
  const st = restorableSession();
  if (!st) return false;
  S.restoring = true;
  S.track = st.track ?? S.track;
  S.chapter = st.chapter; S.workMode = st.workMode ?? "quest"; S.chapterTitle = st.title ?? S.chapterTitle ?? "";
  S.script = st.script; S.si = st.si ?? 0;
  show("session");
  // from the opening conversation (she has just said "let's finish it first"): keep what is on screen
  if (!keepScreen) { S.chat = st.chat ?? []; $("chatWrap").innerHTML = ""; S.drawingHistory = true; S.chat.forEach((m) => bubble(m.role === "atharv" ? "me" : "coach", m.text)); S.drawingHistory = false; }
  if (S.si < S.script.length) {
    const step = S.script[S.si];
    if (step.type === "example") showExample(step.data); else showQuestion(step.data);
  } else {
    paintActions();
  }
  S.restoring = false;
  // a resumed chapter keeps its clock: it was already running when he left
  if (S.script?.length) startBudget(planMinutesLeft());
  paintDoing();
  return true;
}

/* when the tab comes back into view, re-read whatever screen is showing.
   Nothing is cached in the page, so this is a re-read, not an invalidation. */
let lastRefresh = 0;
async function refreshVisible() {
  const now = Date.now();
  if (now - lastRefresh < 15000) return;         // at most once every fifteen seconds
  lastRefresh = now;
  try {
    if (S.isParent && !$("parent").classList.contains("hidden")) { await goParent(); return; }
    if (!$("track").classList.contains("hidden") && S.track) { await paintTrackCard(S.track); return; }
    if (S.isParent && !$("bank").classList.contains("hidden")) { await renderPExams(); return; }
    if (!$("help").classList.contains("hidden")) { await loadTraining(); return; }
    if (!$("pchat").classList.contains("hidden")) { await loadChat("pchatWrap", true); return; }
  } catch (_) {}
}

// The screen is no longer redrawn when the tab regains focus: the full redraw wiped what was on screen and
// felt like the app jumping. Each screen loads fresh when it is opened.
// Help → "What the coach is told": read from the coach's own instructions (one source), never a copy in the page
document.addEventListener("toggle", async (e) => {
  if (e.target?.id !== "rulesFold" || !e.target.open) return;
  const box = $("rulesText");
  box.textContent = "Loading…";
  const [{ data, error }, st] = await Promise.all([
    sb.functions.invoke("coach-chat", { body: { mode: "rules" } }),
    Promise.resolve(sb.rpc("coach_brief_status")).then((r) => r.data ?? {}, () => ({})),
  ]);
  const at = st.at ? new Date(st.at).toLocaleString("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "not yet";
  if ($("rulesHead")) $("rulesHead").innerHTML = `This is read live, now, from the instructions Ananya runs on — the same
    text she is given in full before <b>every</b> reply, so a change to them shows here the moment it goes live
    (${esc(APP_VERSION)}). Before every reply she is also given his live progress: topics, papers, today's plan, the
    warm-up and his board. Every morning at 4:00 am she rebuilds her summary of his progress — last done: <b>${esc(at)}</b>.`;
  box.textContent = error || !data?.child
    ? "Could not load the instructions just now."
    : `WITH ATHARV\n\n${data.child}\n\n\nWITH YOU\n\n${data.parent}\n\n\n${data.manual}`;
}, true);

// (no redraw on focus — see above)

async function checkReset() {
  const { data: ctx } = await sb.rpc("coach_context");
  const stamp = ctx?.reset_at ?? null;
  let last = null;
  try { last = localStorage.getItem("quest.resetAt"); } catch (_) {}
  if (stamp && stamp !== last) {
    clearSession();
    try { localStorage.setItem("quest.resetAt", stamp); } catch (_) {}
    return true;
  }
  return false;
}

/* a parent, on his screen: his conversation with Ananya as it is, read-only, refreshing itself (Pooja, 21 Dec) */
async function watchHisChat() {
  show("session");
  const box = $("chatWrap");
  box.innerHTML = "";
  const head = document.createElement("div");
  head.className = "sysline"; head.textContent = `His chat with ${COACH} — read-only, it updates by itself`;
  box.appendChild(head);
  // only new messages are added on each refresh: the page never rebuilds, so it never jumps back to the top
  let lastAt = "", shown = "";
  const dayOf = (ts) => new Date(ts).toLocaleDateString("en-AU", { timeZone: "Australia/Melbourne" });
  const label = (ts) => { const d = dayOf(ts), today = dayOf(Date.now()); return d === today ? "Today" : d === dayOf(Date.now() - 864e5) ? "Yesterday"
    : new Date(ts).toLocaleDateString("en-AU", { timeZone: "Australia/Melbourne", weekday: "short", day: "numeric", month: "short" }); };
  const toLatest = () => { box.scrollTop = box.scrollHeight; const last = box.lastElementChild; last?.scrollIntoView({ block: "end" }); };
  const paint = async (first) => {
    let list = [];
    try { const { data } = await sb.rpc("truth"); list = (data?.chat ?? []).slice(-80); } catch (_) { return; }
    if (first && !list.length) { const d = document.createElement("div"); d.className = "sysline"; d.textContent = "Nothing yet."; box.appendChild(d); return; }
    const fresh = first ? list : list.filter((m) => String(m.created_at ?? "") > lastAt);
    if (!fresh.length) return;
    S.drawingHistory = true;
    fresh.forEach((m) => bubble(m.role === "atharv" ? "me" : "coach", m.body, undefined, m.created_at ?? null));
    S.drawingHistory = false;
    lastAt = String(fresh[fresh.length - 1].created_at ?? lastAt);
    toLatest();
  };
  await paint(true);
  requestAnimationFrame(toLatest); setTimeout(toLatest, 400);
  clearInterval(S.watchTimer);
  S.watchTimer = setInterval(() => { if (S.preview && S.view === "session" && !document.hidden) paint(false); }, 30000);
}

function runCoachPlan() {
  if (S.preview) return watchHisChat();              // a parent watches, read-only; nothing is sent, Ananya is not called
  if (S.openPaper) { S.openPaper = null; return resumePaper(); }   // a stopped paper comes first
  // a half-finished session is never thrown away — and never resumed silently: she says it is pending, then it
  // resumes when he agrees (or after a paper or doubt he raises first). It also heads What's next as "from last time".
  const half = restorableSession();
  // half-way means he answered at least one: a set still on its first question (22 Dec: "you were on question 1 of 8"
  // of an old Olympiad set) is not pending work, it is a set that never started
  const answered = half ? (half.script ?? []).slice(0, half.si ?? 0).filter((x) => x.type === "question").length : 0;
  S.pendingResume = half && !half.done && (half.si ?? 0) < (half.script?.length ?? 0) && answered >= 1
    && Date.now() - (half.at ?? 0) < 7 * 864e5 ? half : null;
  if (S.pendingResume) { S.planAction = null; return startSession(); }
  const p = S.planAction;
  // from Home the conversation is about everything: no exam or topic left over from an earlier screen
  if (!p) { S.track = null; S.chapter = null; S.chapterTitle = ""; return startSession(); }   // the conversation decides what today is
  if (p.action === "mock") return startMock();
  if (p.action === "placement") return startPlacement();
  if (p.action === "paper") return startTest(null, 60);
  if (p.action === "quiz") return startTest(p.chapter || currentChapter(), 20);
  if (p.action === "drill") return startSession(null, "drill");
  if (p.action === "rest") return;
  return startSession(p.chapter || null);
}



/* --------------------------------------------------------------- track -- */
/* the uploaded papers for this exam, and a way to read them */
/* readiness per section, not one number for the whole thing */

/* what has arrived for this exam lately, and how long ago */
/* two kinds of tab: what you uploaded, and what she wrote. Each shows attempted against new. */
async function loadWhatsNew(family) {
  const card = $("genCard"), box = $("genList");
  if (!card || !box) return;

  const { data } = await sb.rpc("tabs_view", { p_exam: family });
  // his own papers; what she wrote is served by her. A paper with nothing to do and nothing done is not on his shelf
  // (audit 23 Dec: "QA-Answer sheet paper · 0 to do · 0 done")
  const all = (data ?? []).filter((t) => t.kind === "upload" && (Number(t.servable ?? 0) > 0 || Number(t.attempted ?? 0) > 0));
  if (!all.length) { card.style.display = "none"; return; }
  card.style.display = "";
  S.tabs = all;

  // exactly two numbers: not attempted, and attempted
  const tabCard = (t) => {
    const f = tabFacts(t, "child");
    return `
    <button class="tabCard" data-action="openTab" data-a0="${t.chapter}" data-a1="${esc(t.title)}" data-a2="child" data-a3="${t.paper_id ?? ""}"
      style="flex:0 0 190px;text-align:left;border:1px solid var(--line);border-radius:12px;padding:11px 12px;background:#fff">
      <div style="font-weight:600;font-size:13px;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">
        ${esc(t.title)}</div>
      <div class="chipRow" style="margin-top:8px">
        <span class="chip grey">${esc(f.first)}</span>
        <span class="chip ${f.done ? "green" : "grey"}">${esc(f.second)}</span>
      </div>
    </button>`;
  };

  const uploads = all.filter((t) => t.kind === "upload");
  const made = all.filter((t) => t.kind === "generated");

  void made;
  box.innerHTML = `
    <div style="display:flex;gap:10px;overflow-x:auto;padding:0 2px 10px">${uploads.map(tabCard).join("")}</div>
    <div id="tabDetail" style="margin-top:8px"></div>`;
}

/* ONE definition of what a tab says. His screen counts what he can do; the parent's counts what exists. */
function tabFacts(t, audience) {
  const child = audience === "child";
  const total = child ? Number(t.servable ?? 0) : Number(t.questions ?? 0);
  const done = Number(t.attempted ?? 0);
  const pending = Math.max(0, total - done);
  return {
    total,
    done,
    pending,
    first: `${pending} ${child ? "to do" : "not attempted"}`,
    second: `${done} ${child ? "done" : "attempted"}`,
    empty: child ? "Nothing to do here yet." : "Nothing servable in this tab yet.",
    showing: (n) => `Showing ${n} of ${total}`,
  };
}

/* what is inside a tab, and the one button that opens it for him */
async function openTab(n, title, audience, paperId) {
  const box = $("tabDetail");
  if (!box) return;
  const t = (S.tabs ?? []).find((x) => Number(x.chapter) === Number(n)
        && (!title || String(x.title) === String(title))) ?? {};

  // the clicked card turns orange, and only one at a time
  document.querySelectorAll(".tabCard").forEach((el) => {
    const on = el.dataset.a0 === String(n) && (!title || el.dataset.a1 === String(title));
    el.style.borderColor = on ? "#f0a15a" : "var(--line)";
    const name = el.querySelector("div");
    if (name) name.style.color = on ? "#c2691a" : "";
  });

  box.innerHTML = `<div class="sub">Opening…</div>`;
  const paper = paperId ? Number(paperId) : (t.paper_id ?? null);
  const { data } = await sb.rpc("tab_questions", { p_chapter: Number(n), p_limit: 20, p_paper: paper });
  const rows = data ?? [];
  const f = tabFacts(t, audience ?? (S.isParent ? "parent" : "child"));
  const total = f.total || rows.length;
  const shown = rows.length;

  box.innerHTML = `
    <div class="card" style="box-shadow:none;border:1px solid var(--line);padding:12px">
      <div style="font-weight:600;color:#c2691a">${esc(t.title ?? "this tab")}</div>
      ${shown < total ? `<div class="sub" style="margin-bottom:6px">${esc(f.showing(shown))}</div>` : ""}
      <div style="max-height:220px;overflow:auto">
        ${rows.map((q, i) => `<button class="qRow" data-action="startQuestion" data-a0="${Number(q.chapter ?? n)}" data-a1="${q.idx}"
            title="Start here — she picks up from this question"
            style="display:block;width:100%;text-align:left;border:0;background:#fff;border-bottom:1px solid var(--line);padding:9px 0">
          <span class="sub">${i + 1}. ${esc(q.prompt)}${q.has_figure ? " · has a figure" : ""}${
            q.answer_by === "llm" ? " · answer worked out by the coach" : ""}</span>
        </button>`).join("")
          || `<div class="sub">${esc(f.empty)}</div>`}
      </div>
      ${shown ? `<div class="bar" style="margin-top:10px">
        <button class="go small" data-action="startChapter" data-a0="${Number(n)}">Start here →</button>
      </div>` : ""}
    </div>`;
}

async function openPaper(id) {
  const { data: row } = await sb.from("papers").select("*").eq("id", id).maybeSingle();
  if (!row) return;
  show("paper");
  $("paperTitle").textContent = row.title;
  $("paperPages").innerHTML = `<div class="sub">Opening…</div>`;

  let blob = null;
  if (row.path) {
    const dl = await sb.storage.from("papers").download(row.path);
    blob = dl.data ?? null;
  }
  if (!blob) {
    // no storage copy: rebuild it from the original in the database
    const { data: b64 } = await sb.rpc("upload_bytes", { p_id: row.id });
    if (b64) {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      blob = new Blob([bytes], { type: row.mime || "application/pdf" });
    }
  }
  if (!blob) { $("paperPages").innerHTML = `<div class="sub">Could not open that file.</div>`; return; }

  if ((blob.type || "").includes("pdf") || row.path.toLowerCase().endsWith(".pdf")) {
    try {
      const pages = await pdfToImages(blob, 40);
      $("paperPages").innerHTML = pages.map((p, i) =>
        `<div class="paperPage"><div class="k">page ${i + 1}</div><img src="${URL.createObjectURL(p)}" alt="page ${i + 1}"></div>`).join("");
    } catch (e) {
      $("paperPages").innerHTML = `<div class="sub">Could not read that PDF: ${esc(e.message)}</div>`;
    }
  } else {
    $("paperPages").innerHTML = `<div class="paperPage"><img src="${URL.createObjectURL(blob)}" alt="page"></div>`;
  }
}

/* the exam as a card: same shape as the Timetable, on the child's screen too */
/* one mock, shaped like the real thing for that exam */
/* the chapter quiz comes when the chapter is done and done well, not on a streak */
async function quizReady(chapter) {
  const { data } = await sb.rpc("chapter_ready_for_quiz", { p_chapter: chapter });
  return data ?? { ready: false, why: "no answer yet" };
}

async function startMock() {
  const id = S.track;
  await ensureExamProfiles();
  const shape = examShape(id);
  if (!shape) { alert("This exam's format is not known yet — a parent can check it in Bank → What each exam looks like."); return; }
  let chs = [];
  if (id === "olympiad") {
    const { data } = await sb.from("chapters").select("n").eq("source", "apsmo");
    chs = (data ?? []).map((c) => c.n);
    if (!chs.length) { alert("No contest questions loaded yet."); return; }
  } else {
    const { data: shared } = await sb.rpc("chapters_for_exam", { p_exam: id });
    chs = (shared ?? []).filter((n) => typeof n === "number");
    if (!chs.length) {
      const { data } = await sb.from("chapters").select("n").eq("source", id);
      chs = (data ?? []).map((c) => c.n);
    }
    if (!chs.length && id === "amc") {
      // no AMC papers yet: the paper is built from the coach's own questions, and says so plainly
      chs = Array.from({ length: 24 }, (_, i) => i + 1);
      const body = { p_kind: "mock", p_chapters: chs, p_count: shape.questions, p_minutes: shape.minutes, p_pass: 60 };
      await runExam(body, `${shape.name}-style paper · ${shape.line} · written by the coach`);
      return;
    }
    if (!chs.length) { alert("Nothing ready for this exam yet — add questions first."); return; }
  }
  const body = { p_kind: "mock", p_chapters: chs, p_count: shape.questions, p_minutes: shape.minutes, p_pass: 60 };
  await runExam(body, `${shape.name} · ${shape.part} · ${shape.line}`);
}


async function openChapter(n) {
  show("chapter");
  S.chapter = n;
  saveRoute();
  sb.rpc("log_visit", { p_chapter: n, p_source: "book" });
  const { data: c } = await sb.from("chapters").select("*").eq("n", n).single();
  const { data: note } = await sb.from("chapter_notes").select("*").eq("chapter", n).maybeSingle();
  const { data: exs } = await sb.from("examples").select("*").eq("chapter", n).order("n");
  S.chapterTitle = c?.title ?? "";
  $("chNum").textContent = `Chapter ${n} · book pages ${c?.pages ?? "—"}`;
  $("chTitle").textContent = c?.title ?? "";
  const tricks = note?.tricks ?? [];
  $("chIntro").textContent = tricks.length
    ? `${tricks.length} ${tricks.length === 1 ? "idea" : "ideas"} to take away. Tap an example to see it on the page.`
    : "";
  $("chTricks").innerHTML = tricks.length
    ? tricks.map((k, i) => `
      <div class="trick">
        <div class="tn">${i + 1}</div>
        <div>
          <div class="tt">${esc(k.t)}</div>
          <div class="tp">${esc(k.p)}</div>
          <div class="te">${esc(k.e)}</div>
        </div>
      </div>`).join("")
    : `<div class="sub">Notes for this chapter are still being written.</div>`;
  $("chSummary").textContent = note?.summary ?? "";
  $("chMore").style.display = note?.summary ? "" : "none";
  $("chExamples").innerHTML = (exs ?? []).map((e) => `
    <div class="ex" data-action="toggleOpen">
      <b>Example ${e.n}</b> · <span class="sub">tap to see the method</span>
      <div style="margin-top:6px">${esc(e.prompt)}</div>
      <div class="sol">${esc(e.solution)}</div>
    </div>`).join("") || `<div class="sub">No worked examples in this chapter — it goes straight to questions.</div>`;
}


/* straight into the questions: the coach reads the results afterwards */
/* the clock the teacher sets for the session */
/* minutes left today: the plan's unfinished items (and anything left from last time), not a fixed hour */
function planMinutesLeft() {
  const plan = (S.todayPlan?.items ?? []).filter((x) => !x.finished).reduce((t, x) => t + (Number(x.minutes) || 0), 0);
  const pend = S.pendingResume ? Math.round(pendingFacts(S.pendingResume).left * 1.5) : 0;
  const m = plan + pend;
  return m > 0 ? Math.min(120, Math.max(15, m)) : (S.sitting?.minutes ?? 60);
}
/* how the sitting went, including his pace against each question's aim (session_summary) */
async function sittingSummary(kind) {
  const since = new Date(S.sitStart ?? Date.now() - 3600000).toISOString();
  const { data: sm } = await sb.rpc("session_summary", { p_since: since });
  if (!sm || !sm.answered) return false;
  const mm = (x) => `${Math.floor((x ?? 0) / 60)}:${String(Math.round(x ?? 0) % 60).padStart(2, "0")}`;
  const box = document.createElement("div");
  box.className = "msg coach cardMsg";
  box.innerHTML = `<div class="paperCard"><div class="pcHead"><b>${kind === "wrap" ? "So far today" : "Today"}</b></div>
    <div class="pcScore"><span class="pcBig">${sm.right}</span><span> right of ${sm.answered} · about ${sm.minutes} min of work</span></div>
    <div class="pcK">Your pace</div>
    <div class="pcG"><span class="pcGT">Average per question</span><span>${mm(sm.avg_secs)} — aim ${mm(sm.avg_aim)} · <b>${esc(sm.pace)}</b></span></div>
    <div class="pcG"><span class="pcGT">Within the aim</span><span>${sm.within_aim}</span></div>
    <div class="pcG"><span class="pcGT">Over the aim</span><span>${sm.over_aim}${sm.way_over ? ` · ${sm.way_over} over twice the aim` : ""}</span></div>
    ${sm.rushed ? `<div class="pcG"><span class="pcGT">Too quick to have read it</span><span>${sm.rushed} (under 20 s, and wrong)</span></div>` : ""}
    ${(sm.topics ?? []).length > 1 ? `<div class="pcK">Topics</div>${sm.topics.map((t) => `<div class="pcG"><span class="pcGT">${esc(t.title)}</span><span>${t.right} of ${t.answered} right</span></div>`).join("")}` : ""}</div>`;
  $("chatWrap").appendChild(box); stickBottom();
  const note = kind === "wrap"
    ? `About 5 minutes are left today. In two short lines: say so, tell him to finish the question he is on (nothing new now), and say one true thing about his pace from these numbers: ${JSON.stringify(sm)}.`
    : `${kind === "pause" ? "He paused." : "Today's time is up."} In three short lines, from these numbers: one specific thing that went well, one line on his pace (${sm.pace}; ${sm.within_aim} within the aim, ${sm.over_aim + sm.way_over} over it${sm.rushed ? `, ${sm.rushed} too quick to have read the question` : ""}) and what it means he should do next time, and what is left for next time (it will be first on the plan). Numbers: ${JSON.stringify(sm)}.`;
  const reply = await callCoach({ mode: "reply", note });
  S.coachStart = null;
  if (reply) { bubble("coach", reply, replySpoken); S.chat.push({ role: "coach", text: reply }); }
  return true;
}

function startBudget(mins) {
  clearInterval(S.budgetTimer);
  S.sitStart = S.sitStart && Date.now() - S.sitStart < 6 * 3600000 ? S.sitStart : Date.now();
  S.wrapSaid = false;
  const total = Math.max(5, Number(mins) || 30) * 60;
  let left = total;
  const bar = $("budgetBar");
  if (!bar) return;
  bar.classList.remove("hidden");
  const sit = S.sitting;
  $("budgetLabel").textContent = "left today";
  const tick = () => {
    // the session clock only runs while he is in the session, never on Home or Progress
    if ($("session")?.classList.contains("hidden") && left < total) return;
    const m = Math.floor(left / 60), sec = left % 60;
    $("budgetClock").textContent = `${m}:${String(sec).padStart(2, "0")}`;
    bar.classList.toggle("low", left <= 300);
    if (left === 300 && !S.wrapSaid) { S.wrapSaid = true; sittingSummary("wrap"); }
    if (left <= 0) {
      clearInterval(S.budgetTimer);
      sittingSummary("end").then(() => {}, () => bubble("coach", "Time is up for today. Put the pencil down and tell me how far you got."));
      return;
    }
    left--;
  };
  tick();
  S.budgetTimer = setInterval(tick, 1000);
}

async function startSolo(chapterArg) {
  paintExamTag("session");
  const chapter = chapterArg ?? S.chapter;
  if (!chapter) { alert("Open a chapter first, then press Practise."); return; }
  if (S.chapter && chapter !== S.chapter) clearSession();   // a new topic, a fresh page
  sb.rpc("log_visit", { p_chapter: chapter, p_source: "solo-practice" });
  S.workMode = "solo";
  $("backToTabs")?.classList.remove("hidden");
  S.chat = []; S.qs = []; S.i = 0;
  $("chatWrap").innerHTML = "";
  show("session");
  paintActions();
  S.chapter = chapter;
  await planSitting(60);
  startBudget(planMinutesLeft());
  try {
    await buildScript({ lane: "Q", target_questions: S.sitting?.questions ?? 8 }, null);
  } catch (e) {
    bubble("coach", "Something went wrong loading the questions: " + e.message);
    return;
  }
  // start where he pointed, not at the top of the chapter
  if (S.startAt) {
    const want = Number(S.startAt);
    const at = S.script.findIndex((x) => x.type === "question" && Number(x.data?.idx) === want);
    if (at > 0) S.si = at;
    S.startAt = null;
  }
  if (!S.script.length) {
    bubble("coach", "Nothing left in this chapter — every question is answered. Take the quiz, or pick another chapter.");
    const nx = document.createElement("div");
    nx.className = "qcard";
    nx.innerHTML = `<div class="bar">
      <button class="go small" data-action="startQuiz">Chapter quiz</button>
      <button class="ghost small" data-action="openTrack" data-a0="${S.track}">Pick another chapter</button></div>`;
    $("chatWrap").appendChild(nx);
    return;
  }
  nextStep();
}

/* ----------------------------------------------------------- the session - */
/* whatever the server sends, never put a raw JSON blob in front of him */
function cleanCoachText(text) {
  const t = String(text ?? "");
  if (!/\{\s*"?(say|speak|log)"/.test(t)) return t;
  const m = /"say"\s*:\s*"([\s\S]*?)"\s*(?:,\s*"(?:speak|log)"|\})/.exec(t);
  if (m) return m[1].replace(/\\n/g, "\n").replace(/\\"/g, '"').trim();
  return t.replace(/\{.*\}/s, "").trim() || "…";
}

/* follow the newest message only if he is already at the bottom */
function stickBottom() {
  // whichever conversation is on screen — his or the parent's
  const parentOpen = $("pchat") && !$("pchat").classList.contains("hidden");
  const box = parentOpen ? $("pchatWrap") : $("chatWrap");
  if (!box) return;
  const near = box.scrollHeight - box.scrollTop - box.clientHeight < 90;
  if (near || S.forceScroll) box.scrollTop = box.scrollHeight;
  S.forceScroll = false;
}

/* a coach message with "- " lines becomes a proper list, with room between points */
function formatCoachHtml(text) {
  // the model sometimes writes a list on one line ("quarter. - 36 × 100 = 3600"): a dash after a sentence end or a
  // colon starts a new point. A minus sign inside a sum ("12 - 5") is left alone.
  const tidy = String(text ?? "").replace(/([.:!?])[ \t]+[-•][ \t]+(?=\S)/g, "$1\n- ")
    // a bold heading after a sentence ("… pace matters. **AAS answer key:**") starts its own paragraph
    .replace(/([.!?])[ \t]+(\*\*[^*\n]{2,80}:?\*\*)/g, "$1\n$2")
    // a question she sets ("Check question, new numbers: …", "Try this: …", "Your turn: …") starts its own line
    .replace(/[ \t]*\b((?:check question|new question|try this(?: one)?|your turn|now you try|one more)[^:\n]{0,40}:)[ \t]*/gi, "\n$1 ");
  const ASK = /^(check question|new question|try this|your turn|now you try|one more)\b[^:]{0,40}:/i;
  const bold = (x) => esc(x).replace(/\*\*([^*]+?)\*\*/g, "<b>$1</b>").replace(/\*\*/g, "");
  const lines = gridsAsRows(rowsOnOwnLines(tidy)).split(/\n+/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return "";
  const out = [];
  let list = [], rows = [];
  // a grid (a number matrix, a table of values) is drawn as a grid, not read out as text (23 Dec: "it does not show the
  // grid, it shows it in text"): rows written | 6 | * | 12 |, one per line; a |---| line under a header is skipped
  const flushRows = () => {
    if (!rows.length) return;
    out.push(`<table class="msgGrid">${rows.map((r) => `<tr>${r.map((c) => `<td>${bold(c)}</td>`).join("")}</tr>`).join("")}</table>`);
    rows = [];
  };
  const flush = () => {
    if (!list.length) return;
    out.push(`<ul class="msgList">${list.map((x) => `<li>${bold(x)}</li>`).join("")}</ul>`);
    list = [];
  };
  lines.forEach((l) => {
    if (/^\|.*\|$/.test(l)) {
      flush();
      if (!/^\|[\s:|-]+\|$/.test(l)) rows.push(l.slice(1, -1).split("|").map((c) => c.trim()));
      return;
    }
    flushRows();
    const bullet = l.match(/^[-•*]\s+(.*)$/);
    if (bullet) { list.push(bullet[1]); return; }
    flush();
    const ask = l.match(ASK);
    out.push(ask ? `<div class="askQ"><span class="askL">${esc(ask[0].replace(/:$/, ""))}</span>${bold(l.slice(ask[0].length).trim())}</div>`
                 : `<p class="msgP">${bold(l)}</p>`);
  });
  flush(); flushRows();
  return out.join("");
}

/* "[A 3x3 grid: top row 6, *, 12; middle row 9, 12, 15; bottom row ?, 15, 18]" (how a photo's grid is read out) →
   table rows, so it is drawn as the grid it is */
/* a grid row written inside a sentence ("…see it: | 6 | * | 12 |" or "|? | 15 | 18 | That's the…") goes on a line of
   its own, so it is drawn with the other rows instead of being left as text (23 Dec, Pooja's screenshot) */
function rowsOnOwnLines(text) {
  return String(text ?? "").replace(/\|(?:[^|\n]{1,14}\|){2,}/g, (row) => `\n${row}\n`);
}
function gridsAsRows(text) {
  return String(text ?? "").replace(/\[\s*(?:an?\s+)?\d+\s*[x×]\s*\d+\s+grid\s*:\s*([^\]]+)\]/gi, (all, body) => {
    const rows = body.split(";").map((r) => r.replace(/^\s*(?:top|middle|bottom|first|second|third|fourth|fifth|\d+(?:st|nd|rd|th)?)?\s*row\s*\d*\s*:?\s*/i, "").trim()).filter(Boolean);
    if (rows.length < 2) return all;
    return "\n" + rows.map((r) => "| " + r.split(",").map((c) => c.trim()).join(" | ") + " |").join("\n") + "\n";
  });
}

/* a question's words, with any number grid drawn as a grid (23 Dec): rows written "| 6 | * | 12 |" on their own lines,
   or inline as "6, *, 12 / 9, 12, 15 / ?, 15, 18" — Edutest and AAS number matrices are pictures, not sentences */
function promptHtml(text) {
  const t = gridsAsRows(rowsOnOwnLines(String(text ?? ""))).replace(/((?:(?:-?\d+(?:\.\d+)?|[?*])(?:,\s*(?:-?\d+(?:\.\d+)?|[?*])){1,5})(?:\s*\/\s*(?:-?\d+(?:\.\d+)?|[?*])(?:,\s*(?:-?\d+(?:\.\d+)?|[?*])){1,5}){1,5})/g, (m) => {
    const rows = m.split("/").map((r) => r.split(",").map((c) => c.trim()));
    return rows.length >= 2 && rows.every((r) => r.length === rows[0].length) ? "\n" + rows.map((r) => `| ${r.join(" | ")} |`).join("\n") + "\n" : m;
  });
  const out = []; let rows = [];
  const flush = () => { if (rows.length) out.push(`<table class="qGrid">${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</table>`); rows = []; };
  for (const line of t.split("\n")) {
    const l = line.trim();
    if (/^\|.*\|$/.test(l)) { if (!/^\|[\s:|-]+\|$/.test(l)) rows.push(l.slice(1, -1).split("|").map((c) => c.trim())); continue; }
    flush(); out.push(esc(line));
  }
  flush();
  return out.join("\n").replace(/\n*(<table)/g, "\n$1").replace(/(<\/table>)\n*/g, "$1");
}

/* a reading question carries its whole passage ("passage\n\nQuestion: …"). On a paper the passage is shown ONCE, above
   the questions on it, and each question card shows only its own question (23 Dec) */
function splitPassage(text) {
  const m = String(text ?? "").match(/^([\s\S]*)\n\nQuestion:\s*([\s\S]*)$/);
  return m ? { passage: m[1], question: m[2] } : { passage: "", question: String(text ?? "") };
}
function passageCardHtml(passage, from, to) {
  const [title, ...rest] = passage.split("\n\n");
  return `<div class="qcard passageCard" style="border-width:1px;border-color:var(--line);background:var(--paper)">
      <div class="n">Read this, then answer ${from === to ? `Q${from}` : `Q${from}–Q${to}`}</div>
      <div style="font-weight:600;margin:4px 0 8px">${esc(title)}</div>
      <div class="q" style="font-size:16px;white-space:pre-wrap;line-height:1.55">${esc(rest.join("\n\n"))}</div>
    </div>`;
}
/* one paper's question list: a passage card before each new passage, then the questions */
function paperListHtml(items, card) {
  const parts = items.map((q) => splitPassage(q.prompt));
  let out = "";
  items.forEach((q, n) => {
    const p = parts[n];
    if (p.passage && (n === 0 || parts[n - 1].passage !== p.passage)) {
      let to = n; while (to + 1 < items.length && parts[to + 1].passage === p.passage) to++;
      out += passageCardHtml(p.passage, n + 1, to + 1);
    }
    out += card(q, n, p.question);
  });
  return out;
}

/* ---- the paper report card: score, every question as a tile, the wrong ones grouped by kind of slip ---- */
const SLIP_GROUP = { "forgot a step": "Stopped one step early", "calculation slip": "Small calculation slips",
  "copied a number wrong": "Copied a number wrong from the question", "misread the question": "Misread the question",
  "wrong operation": "Used the wrong operation", "order of operations": "Order of operations", "percentage of the wrong amount": "Percentage of the wrong amount",
  "units not converted": "Units not converted", "carrying or borrowing": "Carrying or borrowing", fractions: "Fractions",
  "no working shown": "No working shown — can't see where it went" };
function paperCardHtml(pc, forParent) {
  const right = new Set((pc.right_ns ?? []).map(String)), blank = new Set((pc.blank ?? []).map(String));
  const wrong = pc.wrong ?? [], wrongSet = new Set(wrong.map((w) => String(w.n)));
  const total = Number(pc.paper_total) || 0, answered = Number(pc.total) || 0, nRight = Number(pc.right) || 0;
  const nWrong = wrong.length, nBlank = blank.size, nUnsure = Number(pc.unsure) || 0;
  const all = total || (answered + nBlank);
  const pct = (x) => `${all ? Math.round((100 * x) / all) : 0}%`;
  const nums = total ? Array.from({ length: total }, (_, i) => String(i + 1))
    : [...right, ...wrongSet, ...blank].sort((a, b) => Number(a) - Number(b));
  const tile = (n) => { const st = right.has(n) ? "ok" : wrongSet.has(n) ? "no" : blank.has(n) ? "bl" : "un";
    return `<span class="pt pt-${st}" title="Q${n}: ${st === "ok" ? "right" : st === "no" ? "to fix" : st === "bl" ? "not done" : "could not read"}">${n}</span>`; };
  const groups = {};
  for (const w of wrong) { const g = SLIP_GROUP[String(w.family ?? "").toLowerCase()] ?? "Method to learn"; (groups[g] = groups[g] ?? []).push(w); }
  const order = Object.keys(groups).sort((a, b) => (a === "Method to learn") - (b === "Method to learn") || groups[b].length - groups[a].length);
  // the exam it belongs to, from its title (never a leftover from another screen)
  const chip = Object.values(EXAM_CHIP).find((x) => new RegExp(`\\b${x}\\b`, "i").test(String(pc.title ?? ""))) ?? "";
  return `<div class="paperCard">
    <div class="pcHead">${chip ? `<span class="ex">${esc(chip)}</span>` : ""}<b>${esc(pc.title ?? "Your paper")}</b><span class="sub"> · ${esc(pc.at ?? "")}</span></div>
    <div class="pcScore"><span class="pcBig">${nRight}</span><span> right of ${answered} answered${total ? ` · ${total} questions` : ""}</span></div>
    <div class="pcBar" role="img" aria-label="${nRight} right, ${nWrong} to fix, ${nBlank} not done"><i class="b-ok" style="width:${pct(nRight)}"></i><i class="b-no" style="width:${pct(nWrong)}"></i><i class="b-bl" style="width:${pct(nBlank)}"></i></div>
    <div class="pcLegend"><span><i class="lg-ok"></i>${nRight} right</span><span><i class="lg-no"></i>${nWrong} to fix</span><span><i class="lg-bl"></i>${nBlank} not done${forParent ? "" : " (not wrong)"}</span>${nUnsure ? `<span><i class="lg-un"></i>${nUnsure} could not read</span>` : ""}${(pc.held ?? []).length ? `<span><i class="lg-un"></i>${pc.held.length} ${forParent ? "for your check" : "being checked"}</span>` : ""}</div>
    ${reportTable(pc, nums, right, wrongSet, blank, forParent) || `<div class="pcGrid">${nums.map(tile).join("")}</div>`}
    ${order.length ? `<div class="pcK">Where the marks went</div>${order.map((g) => `<div class="pcG"><span class="pcGT">${esc(g)}</span>
        <span class="pcGQ">${groups[g].sort((a, b) => Number(a.n) - Number(b.n)).map((w) => `<span class="pt pt-no">Q${esc(String(w.n))}</span>`).join("")}</span></div>`).join("")}` : `<div class="pcK">Every one you answered is right.</div>`}
  </div>`;
}
/* THE STANDARD PAPER REPORT (Pooja, 22 Dec): one table, every question — his answer, right / wrong / not done in
   colour, and for a wrong one why. A parent also sees the right answer and the reason; he sees where to look (he finds
   the right answer himself with Ananya). Needs migration 200 ('rows'); without it the tiles are shown. */
function reportTable(pc, nums, right, wrongSet, blank, forParent) {
  if (!Array.isArray(pc.rows)) return "";
  const by = new Map(pc.rows.map((r) => [String(r.n), r]));
  const held = new Set((pc.held ?? []).map(String));
  const wrongBy = new Map((pc.wrong ?? []).map((w) => [String(w.n), w]));
  const row = (n) => {
    const r = by.get(n) ?? {}, w = wrongBy.get(n) ?? {};
    const st = held.has(n) || r.result === "held" ? "held" : right.has(n) || r.result === "right" ? "ok"
      : wrongSet.has(n) || r.result === "wrong" ? "no" : blank.has(n) || !by.has(n) ? "bl" : "un";
    const res = { ok: "✓ Right", no: "✗ Wrong", bl: "— Not done", un: "? Not read", held: forParent ? "Your check" : "Being checked" }[st];
    const why = st !== "no" ? (st === "held" ? (forParent ? `${r.held_reason || "Quest could not prove it wrong"}.` : "being double-checked — it is not marked wrong") : "")
      : forParent ? [r.slip ?? w.slip, r.why ?? w.fix].filter(Boolean).join(" — ") || "Ananya goes through it with him"
      : r.where ?? w.where ?? "We'll go through it together.";
    return `<tr class="r-${st}"><td class="q">Q${esc(n)}</td><td class="his">${esc(r.his ?? (st === "bl" ? "" : "—"))}</td>` +
      (forParent ? `<td class="key">${st === "no" ? esc(r.key ?? r.key_letter ?? "") : ""}</td>` : "") +
      `<td class="res">${res}</td><td class="why">${esc(why)}${st === "held" && forParent && pc.id ? `<div class="heldAsk">` +
        `<button class="ghost small" data-held="${esc(String(pc.id))}" data-n="${esc(n)}" data-v="his">His answer is right</button>` +
        `<button class="ghost small" data-held="${esc(String(pc.id))}" data-n="${esc(n)}" data-v="key">The key is right</button></div>` : ""}</td></tr>`;
  };
  return `<table class="pcTable"><thead><tr><th>Q</th><th>${forParent ? "His answer" : "Your answer"}</th>${forParent ? "<th>Right answer</th>" : ""}<th>Result</th><th>${forParent ? "Why it was wrong" : "Where to look"}</th></tr></thead>
    <tbody>${nums.map(row).join("")}</tbody></table>`;
}
document.addEventListener("click", async (e) => {
  const b = e.target?.closest?.("button[data-held]");
  if (!b || !S.isParent || S.preview) return;
  const card = b.closest(".paperCard");
  card?.querySelectorAll("button[data-held]").forEach((x) => { x.disabled = true; });
  const { error } = await sb.rpc("resolve_held", { p_check: Number(b.dataset.held), p_n: String(b.dataset.n), p_verdict: b.dataset.v });
  if (error) { b.closest(".heldAsk").textContent = "That did not save: " + error.message; return; }
  const { data } = await sb.rpc("paper_check_view");
  const pc = (data ?? []).find((r) => String(r.id) === String(b.dataset.held));
  if (pc && card) card.outerHTML = paperCardHtml(pc, true);
});
async function fillPaperCards(el) {
  if (!el || !/\[\[paper(?::\d+)?\]\]/.test(el.innerHTML)) return;
  el.innerHTML = el.innerHTML.replace(/(<p class="msgP">)?\s*\[\[paper(?::(\d+))?\]\]\s*(<\/p>)?/g, (_, a, id) => `<div class="pcSlot" data-id="${id ?? ""}"></div>`);
  const { data } = await sb.rpc("paper_check_view");
  el.querySelectorAll(".pcSlot").forEach((slot) => {
    const pc = (data ?? []).find((r) => !slot.dataset.id || String(r.id) === slot.dataset.id);
    slot.outerHTML = pc ? paperCardHtml(pc, S.isParent && !S.preview) : "";
  });
  stickBottom();
}

/* TIMES AND DAYS, LIKE WHATSAPP (Pooja, 22 Dec): every message has its time of day (24-hour, Melbourne) in its
   corner, and each day starts with a line — "Today" for today, the date for any other day ("Mon, 21 Dec"). */
const TZ_MEL = "Australia/Melbourne";
const melDay = (ts) => new Date(ts).toLocaleDateString("en-CA", { timeZone: TZ_MEL });
function chatTime(ts) {
  return new Date(ts).toLocaleTimeString("en-GB", { timeZone: TZ_MEL, hour: "2-digit", minute: "2-digit", hour12: false });
}
function chatDayLabel(ts) {
  if (melDay(ts) === melDay(Date.now())) return "Today";
  return new Date(ts).toLocaleDateString("en-AU", { timeZone: TZ_MEL, weekday: "short", day: "numeric", month: "short" });
}
/* a day line before the first message of each day in this conversation */
function ensureDayLine(box, ts) {
  if (!box) return;
  const key = melDay(ts);
  const lines = box.querySelectorAll(".sysline[data-day]");
  if (lines.length && lines[lines.length - 1].dataset.day === key) return;
  const d = document.createElement("div");
  d.className = "sysline dayLine"; d.dataset.day = key; d.textContent = chatDayLabel(ts);
  box.appendChild(d);
}
function stampTime(el, ts) {
  const t = document.createElement("span");
  t.className = "msgTime"; t.textContent = chatTime(ts);
  el.appendChild(t);
}

function bubble(role, text, spoken, at) {
  if (role === "coach") text = cleanCoachText(String(text ?? "").replace(/\\n/g, "\n")).replace(/\[\[photo:\d+\]\]/g, "");
  const d = document.createElement("div");
  d.className = "msg " + role;
  d.innerHTML = role === "coach" ? (formatCoachHtml(text) || esc(text)) : esc(text);
  if (role === "coach") fillPaperCards(d);
  // what he sees is what a parent watching sees: a coach line the app wrote itself (not a reply the server already
  // saved, not a line being redrawn from history) is kept as well (Pooja, 22 Dec: the two screens were not in sync)
  const fromServer = S.lastServerReply != null && text === cleanCoachText(String(S.lastServerReply).replace(/\\n/g, "\n")).replace(/\[\[photo:\d+\]\]/g, "");
  if (role === "coach" && !S.drawingHistory && !S.isParent && !S.preview && text && !fromServer) keepChat("coach", text, "child");

  // its time: a message drawn from history has its own; a new one is now (a restored one without a time has none)
  const when = at ?? (S.drawingHistory ? null : Date.now());
  if (role !== "think" && when) { ensureDayLine($("chatWrap"), when); stampTime(d, when); }
  $("chatWrap").appendChild(d);
  stickBottom();
  return d;
}

let replySpoken = "";

/* why Ananya did not answer, in plain words (22 Dec: "there is balance in Sarvam but it says it could not reach the
   coach" — the app's own daily or monthly limit, not Sarvam, was stopping her, and the screen never said so) */
async function whyNoCoach(error, data) {
  let body = data ?? null;
  try { if (!body?.error && error?.context?.json) body = await error.context.clone().json(); } catch (_) {}
  const why = String(body?.detail ?? body?.error ?? error?.message ?? "");
  // "paused" only when Quest's own limit stopped her, or the AI credit is used up — never because a provider's error
  // text happens to contain the word "limit" (23 Dec: the backup AI's "Request too large … Limit 8000" told him
  // "Ananya is paused, ask Mum or Dad", twice, when nothing was paused)
  const paused = /AI paused/i.test(String(body?.error ?? ""))
    || (/all providers refused/i.test(String(body?.error ?? "")) && /used up|credit|402/i.test(why));
  if (/model busy/i.test(String(body?.error ?? ""))) return S.isParent && !S.preview
    ? `Ananya's AI (Sarvam) was busy just then, even after a second try — nothing is wrong with your balance. Send it again in a moment. (${why.slice(0, 160)})`
    : "Ananya is thinking about too many things at once — send it again in a moment.";
  if (S.isParent && !S.preview) {
    return paused
      ? `Ananya is paused: ${why || "a limit is reached"}. This is Quest's own limit, not your Sarvam balance — Settings → AI balance shows today's and this month's use, and you can raise the limit there. Setting the balance again clears a "used up" stop.`
      : `I could not reach Ananya (${why.slice(0, 120) || "no answer from the server"}). Try again in a moment.`;
  }
  const credit = /used up|credit|402|balance/i.test(why);
  return paused
    ? (credit ? "Ananya's AI credit has run out. Please tell Mum or Dad to top it up — then we carry on."
              : "Ananya is paused for now. Ask Mum or Dad to look at Settings — then we carry on.")
    : "I could not reach the coach just then. Try again in a moment.";
}

async function callCoach({ mode, note }) {
  const history = S.chat.slice(-10).map((m) => ({ role: m.role, content: m.text }));
  const { data, error } = await sb.functions.invoke("coach-chat", {
    body: { mode, track: S.track, chapter: S.chapter, messages: history, note,
            hasAttach: typeof S.canAttach === "boolean" ? S.canAttach : true,
            onScreen: S.onScreen ?? null, ongoing: ongoingFacts() },
  });
  if (error || data?.error) { S.lastCoachWhy = await whyNoCoach(error, data); console.warn("coach did not answer:", S.lastCoachWhy); return null; }
  S.lastCoachWhy = "";
  replySpoken = data?.speak ?? "";
  S.lastTalkAt = Date.now();
  S.lastServerReply = data?.reply ?? null;
  window.__lastTitle = data?.title ?? "";
  S.coachStart = data?.start ?? null;
  return data?.reply ?? null;
}

/* the app left open on his iPad overnight: when he comes back after an hour or more, Ananya greets him and says where
   they stopped (rule 31) instead of carrying on as if no time had passed (Pooja, 22 Dec) */
document.addEventListener("visibilitychange", () => {
  if (document.hidden || S.isParent || S.preview || S.view !== "session" || !S.lastTalkAt) return;
  if (Date.now() - S.lastTalkAt < 60 * 60e3 || S.greetingBack) return;
  if (questionOpen && questionOpen()) return;      // a question card he is in the middle of stays as it is
  S.greetingBack = true;
  const think = bubble("think", "…");
  callCoach({ mode: "greet", note: openingNote() }).then((hello) => {
    think.remove();
    if (hello) { bubble("coach", hello, replySpoken); S.chat.push({ role: "coach", text: hello }); offerChoices(); }
    if (S.coachStart && !S.script?.length) offerStart(S.coachStart);
    stickBottom();
  }).finally(() => { S.greetingBack = false; });
});

/* PRACTICE ROUND: "Practice for Question N:" gets a clock at exam pace under it (not for "(no clock)": a question
   he left blank because he did not know how, taught first). Mixed difficulty is Ananya's job (rule 28). */
function practiceAim() {
  const t = String(S.track ?? "").toLowerCase();
  return t === "olympiad" ? 360 : t === "amc" ? 120 : 60;
}
function stopPracticeClock() {
  if (!S.pClock) return;
  clearInterval(S.pClock.timer);
  S.pClock.el?.classList.add("stopped");
  S.pClock = null;
}
function practiceClock(el, text) {
  const m = /Practi[cs]e for Question\s?(\d{1,3})(\s*\(no clock\))?/i.exec(String(text ?? ""));
  if (!el || !m) return;
  stopPracticeClock();
  if (m[2]) return;
  const aim = practiceAim();
  const bar = document.createElement("div");
  bar.className = "qtime pclock";
  bar.innerHTML = `<span aria-hidden="true">⏱</span><div class="tb"><i></i></div><span class="timer">0:00 · aim ${aim < 120 ? aim + " s" : Math.round(aim / 60) + " min"}</span>`;
  el.appendChild(bar);
  const at = Date.now();
  const tick = () => {
    const secs = Math.round((Date.now() - at) / 1000);
    const i = bar.querySelector("i"); const t = bar.querySelector(".timer");
    if (i) { i.style.width = Math.min(100, (secs / aim) * 100) + "%"; i.classList.toggle("over", secs > aim); }
    if (t) t.textContent = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")} · aim ${aim < 120 ? aim + " s" : Math.round(aim / 60) + " min"}`;
  };
  S.pClock = { n: m[1], at, aim, el: bar, timer: setInterval(tick, 1000) };
  tick();
}

/* which chapter a non-book exam starts from */
async function pickChapterForTrack() {
  if (S.track === "olympiad" || S.track === "amc") return null;
  const { data } = await sb.from("chapters").select("n").eq("source", S.track).order("n");
  return data && data.length ? data[0].n : null;
}

async function startSession(chapterOverride, forceMode, mode) {
  S.workMode = mode === "solo" ? "solo" : "quest";
  if (mode === "solo") return startSolo(chapterOverride);
  S.chat = []; S.qs = []; S.i = 0; S.nudged = 0;
  $("chatWrap").innerHTML = "";
  show("session");

  const planned = S.planAction?.minutes ?? (S.plan.find((p) => p.lane !== "R")?.minutes) ?? 60;
  const mins = Math.max(60, planned);        // a sitting is an hour unless the plan asks for more
  await planSitting(mins);

  const lane = S.plan.find((p) => p.lane !== "R");
  const bankChapter = await pickChapterForTrack();
  S.chapter = chapterOverride ?? bankChapter ?? lane?.chapter ?? null;
  if (!S.chapter) {
    const { data: map } = await sb.from("v_chapter_map").select("chapter,status").order("chapter");
    const open = (map ?? []).filter((c) => c.status !== "not_started");
    S.chapter = open.length ? open[open.length - 1].chapter : 1;
  }

  // the conversation is kept, on every device: what he said on the iPad is here on the laptop too (Pooja, 21 Dec).
  // Today's whole conversation and the end of the last one, with a line for each day.
  let liveElsewhere = false;
  try {
    const { data: tr0 } = await sb.rpc("truth");
    const seen = new Set();
    const all = (tr0?.chat ?? []).filter((m) => {
      const t = String(m.body ?? "").trim();
      if (!t || /^let'?s get going\.?$/i.test(t)) return false;
      const k = m.role + "|" + t + "|" + String(m.created_at ?? "").slice(0, 16);
      if (seen.has(k)) return false;
      seen.add(k); return true;
    });
    const dayOf = (ts) => new Date(ts).toLocaleDateString("en-AU", { timeZone: "Australia/Melbourne" });
    const today = dayOf(Date.now());
    const todays = all.filter((m) => m.created_at && dayOf(m.created_at) === today);
    const past = todays.length >= 6 ? todays.slice(-60) : all.slice(-Math.max(6, todays.length));
    if (past.length) {
      const label = (ts) => {
        const d = dayOf(ts);
        if (d === today) return "Today";
        if (d === dayOf(Date.now() - 864e5)) return "Yesterday";
        return new Date(ts).toLocaleDateString("en-AU", { timeZone: "Australia/Melbourne", weekday: "short", day: "numeric", month: "short" });
      };
      S.drawingHistory = true;
      past.forEach((m) => bubble(m.role === "atharv" ? "me" : "coach", m.body, undefined, m.created_at ?? null));
      S.drawingHistory = false;
      S.chat = past.slice(-12).map((m) => ({ role: m.role, text: m.body }));
      // the conversation is going on right now (on his other device, a few minutes ago): carry on, no new hello
      const lastAt = new Date(past[past.length - 1].created_at ?? 0).getTime();
      liveElsewhere = Date.now() - lastAt < 60 * 60e3;   // the same sitting: an hour without a message ends one
      S.lastChatAt = lastAt;
      // today's first message brings its own "Today" line
    }
  } catch (_) {}
  S.drawingHistory = false;
  if (liveElsewhere && !chapterOverride) {
    // the same sitting: the conversation carries on. An old half-way set does not take over (24 Dec: "Carry on … half-way"
    // greeted him afresh about question 3 of an Olympiad set from last week, 20 seconds after he had asked for reading)
    S.pendingResume = null;
    S.coachStart = null;
    $("budgetBar")?.classList.add("hidden");
    paintActions(); stickBottom();
    const left = S.leftChat && Date.now() - S.leftChat.at < 60 * 60e3 ? S.leftChat : null;
    if (left) {
      S.leftChat = null;
      try { const { data } = await sb.rpc("today_plan"); if (data) S.todayPlan = data; } catch (_) {}
      const item = (S.todayPlan?.items ?? []).find((x) => x.kind === left.action || (left.action === "quest" && x.kind === "topic"));
      const mins = Math.max(1, Math.round((Date.now() - left.at) / 60e3));
      const what = left.action === "warmup" ? "the warm-up" : left.title || left.action;
      const status = item ? (item.finished ? "it is FINISHED" : item.done ? `he did part of it (${item.done} done) and did not finish` : "he did NOT do it") : "check the facts for whether it was done";
      const think = bubble("think", "…");
      const back = await callCoach({ mode: "back", note: `He left this chat ${mins} minute${mins === 1 ? "" : "s"} ago for ${what}; ${status}. He has just come back to the chat.` });
      think.remove();
      if (back) { bubble("coach", back, replySpoken); S.chat.push({ role: "coach", text: back }); }
      else bubble("coach", S.lastCoachWhy || "I could not reach the coach just then. Try again in a moment.");
      stickBottom();
    }
    return;
  }

  // she opens the conversation and then waits for him. No "hi" is typed on his behalf and no button appears
  // until she has said, in words, what today is and he has agreed.
  // today's plan, fresh, so she knows whether today's warm-up is done
  if (!S.todayPlan || !(S.todayPlan.items ?? []).length) { try { const { data } = await sb.rpc("today_plan"); if (data) S.todayPlan = data; } catch (_) {} }
  S.coachStart = null;
  const think = bubble("think", "…");
  const greet = await callCoach({
    mode: "greet",
    note: S.greetNote ? ((n) => { S.greetNote = null; return n; })(S.greetNote) : chapterOverride
      ? `He picked chapter ${chapterOverride} himself. Greet him, say you saw his pick, ask one warm check-in question, and wait.`
      : openingNote(),
  });
  think.remove();
  const hello = greet ?? `Hi Atharv, it's ${COACH}! What's up today — a doubt, some practice, or a paper you did?`;
  bubble("coach", hello, replySpoken);
  S.chat.push({ role: "coach", text: hello });
  if (!S.pendingResume) offerChoices();
  $("budgetBar")?.classList.add("hidden");
  paintActions();
  $("say")?.focus();
}

/* 31 Dec (Pooja): under her hello, three ways in — tap one, or just say it. A doubt is answered with nothing else
   added; practice follows the standard path (warm-up if not done today, then the plan); a paper gets the paperclip. */
const CHOICES = [["I have a doubt", "I have a doubt"], ["Let's practise", "Let's practise"], ["I did a paper", "I did a paper and want to send my answers"]];
function offerChoices() {
  document.getElementById("choiceRow")?.remove();
  const row = document.createElement("div");
  row.id = "choiceRow";
  row.className = "chipRow choiceRow";
  row.innerHTML = CHOICES.map(([label, say]) => `<button class="chip" data-action="quickSay" data-a0="${esc(say)}">${esc(label)}</button>`).join("");
  $("chatWrap").appendChild(row);
  stickBottom?.();
}
function quickSay(el) {
  const text = el?.dataset?.a0;
  if (!text) return;
  document.getElementById("choiceRow")?.remove();
  $("say").value = text;
  return sendMe();
}

/* what she says first, and why: a session left half-way, a break of days, or an ordinary start */
function pendingFacts(st) {
  const qs = (st?.script ?? []).filter((x) => x.type === "question").length;
  const at = (st?.script ?? []).slice(0, st?.si ?? 0).filter((x) => x.type === "question").length + 1;
  const chip = EXAM_CHIP[String(st?.track ?? "").toLowerCase()] ?? "";
  const name = `${chip ? chip + " · " : ""}${st?.title || "the questions we were on"}`;
  return { qs, at, left: Math.max(0, qs - at + 1), name };
}
function openingNote() {
  const st = S.pendingResume;
  // days since he last talked to her (his chat), never more than the sessions count says — 24 Dec: "it's been a week"
  // the day after a chat, because the count of sessions was old
  const byChat = S.lastChatAt ? Math.floor((Date.now() - S.lastChatAt) / 864e5) : null;
  const gap = Math.min(Number(S.ctx?.days_since_last ?? 0), byChat ?? Infinity);
  if (st) {
    const f = pendingFacts(st);
    return `He has just opened the chat. Last time he stopped in the middle of ${f.name}: question ${f.at} of ${f.qs} (${f.left} left, about ${Math.max(5, Math.round(f.left * 1.5))} minutes). Greet him by name in a few words${gap >= 2 ? `, say welcome back — it has been ${gap} days` : ""}. Say plainly that this is pending from last time and that you will finish it first, before today's plan, and ask if he is ready. If he says he has a paper he did or a doubt, that comes first (rule 30). One question only. Do not set a question yourself.`;
  }
  // 31 Dec (Pooja): he often comes only to ask a doubt. The hello has no agenda — no warm-up, no plan, nothing pending.
  // The warm-up and the plan come when he chooses practice (rule 31, THE STANDARD PATH in her facts).
  return `He has just opened the chat${gap >= 2 ? ` after ${gap} days away (one warm word of welcome back)` : ""}. Say hello by name and ask one open question: a doubt, some practice, or a paper he did? Nothing about the warm-up, the plan, last time or anything pending. Then wait.`;
}

/* she has said what today is and he agreed: one button, under her words, that does exactly that */
function offerStart(start) {
  document.getElementById("startBar")?.remove();
  const a = String(start?.action ?? "quest");
  if (Number.isFinite(Number(start?.chapter)) && Number(start.chapter) > 0) S.chapter = Number(start.chapter);
  // the exam she is working on is the one in the header, never a leftover from an earlier screen
  if (start?.exam) { S.track = String(start.exam); paintExamTag?.("session"); }
  if (start?.title) S.chapterTitle = String(start.title).replace(/^Timed: /, "");
  S.planAction = { action: a, chapter: S.chapter, title: start?.title ?? "", minutes: Number(start?.minutes) || S.sitting?.minutes || 30,
                   exam: start?.exam ? String(start.exam) : S.track, part: Number(start?.part ?? 0) };
  // he sees the topic's name, never a chapter number
  const topic = start?.title ? String(start.title) : "";
  const label = a === "placement" ? "Start the check-in →"
    : a === "drill" ? "Start the practice →"
    : a === "quiz" ? (topic ? `Start the ${topic} quiz →` : "Start the quiz →")
    : a === "paper" || a === "mock" ? "Start the paper →"
    : a === "writing" ? (topic ? `Start writing: ${topic} →` : "Start writing →")
    : a === "warmup" ? "Start the warm-up →"
    : a === "part" ? (topic ? `Start ${topic.replace(/^Timed: /, "the timed part: ")} →` : "Start the timed part →")
    : a === "resume" ? "Carry on where we stopped →"
    : topic ? `Start ${topic} →` : "Start →";
  // he has agreed, so it starts by itself — but only after time to read her reply (24 Dec: it jumped to the warm-up in
  // under two seconds, before her answer to his question could be read). A countdown says what is starting; "Start now"
  // goes at once, "Not yet" stays in the chat (saying "wait" or "stop" holds it too).
  const words = String(S.chat?.[S.chat.length - 1]?.text ?? "").split(/\s+/).filter(Boolean).length;
  let left = Math.min(20, Math.max(8, 4 + Math.ceil(words / 4)));
  const card = document.createElement("div");
  card.className = "sysline startCount";
  card.id = "startBar";
  const what = label.replace(/^Start /, "").replace(/ →$/, "");
  card.innerHTML = `<span id="startLeft"></span> <button class="mini" data-action="startNow">Start now</button> <button class="ghost small" data-action="startNotYet">Not yet</button>`;
  $("chatWrap").appendChild(card);
  stickBottom?.();
  const paint = () => { const el = $("startLeft"); if (el) el.textContent = `Starting ${what} in ${left} s…`; };
  paint();
  clearInterval(S.autoStart);
  S.autoStart = setInterval(() => {
    if (!document.getElementById("startBar")) { clearInterval(S.autoStart); return; }
    left -= 1; paint();
    if (left <= 0) { clearInterval(S.autoStart); beginPlanned(); }
  }, 1000);
}
function startNow() { clearInterval(S.autoStart); if (document.getElementById("startBar")) beginPlanned(); }
function startNotYet() {
  clearInterval(S.autoStart);
  const bar = document.getElementById("startBar");
  if (!bar) return;
  bar.innerHTML = `Not started. Say "go" when you are ready — or <button class="linkBtn" data-action="startNow">start it now</button>.`;
}

async function beginPlanned() {
  document.getElementById("startBar")?.remove();
  const p = S.planAction ?? { action: "quest" };
  // what he agreed to, kept: if he walks away, Ananya says so next time (rule 30)
  // something half-way is never thrown away by a detour: it is put aside and comes back after
  if (p.action !== "resume") parkSession();
  S.leftChat = { action: p.action, title: p.title || S.chapterTitle || "", at: Date.now() };
  if (!S.isParent && !S.preview) sb.rpc("note_agreement", { p_action: p.action, p_chapter: Number(p.chapter) || null, p_exam: p.exam ?? S.track ?? null,
    p_title: p.title || S.chapterTitle || null, p_target: ["quest", "drill", "quiz"].includes(p.action) ? (S.sitting?.questions ?? 10) : null }).then(() => {}, () => {});
  if (p.action === "placement") return startPlacement();
  if (p.action === "mock") return startMock();
  if (p.action === "writing") return openWriting(p.chapter, null, S.track);
  if (p.action === "warmup") return startWarmup();
  if (p.action === "part") return startPart(p.exam, p.part);
  if (p.action === "paper") return startTest(null, 60);
  if (p.action === "quiz") return startTest(p.chapter || currentChapter(), 20);
  if (p.action === "resume" && readParked() && (!restorableSession() || restorableSession().done)) unparkSession();
  if (p.action === "resume" && restorableSession()) return resumeSession();
  S.pendingStart = p.action === "drill" ? { lane: (S.plan ?? []).find((x) => x.lane !== "R"), forceMode: "drill" } : null;
  return beginNow();
}

/* he said go: the clock starts here, and so does the work */
async function beginNow() {
  document.getElementById("startBar")?.remove();
  startBudget(planMinutesLeft());
  await beginWork();
}

async function beginWork() {
  const p = S.pendingStart ?? { lane: (S.plan ?? []).find((x) => x.lane !== "R"), forceMode: null };
  S.pendingStart = null;
  document.getElementById("startBar")?.remove();
  await buildScript(p.lane, p.forceMode);
  // start where he pointed, not at the top of the chapter
  if (S.startAt) {
    const want = Number(S.startAt);
    const at = S.script.findIndex((x) => x.type === "question" && Number(x.data?.idx) === want);
    if (at > 0) S.si = at;
    S.startAt = null;
  }
  if (!S.script.length) {
    bubble("coach", "There is nothing left to do in this chapter — every question is answered. Take the quiz, or move on.");
    return;
  }
  nextStep();
}

/* how this hour is spent: what fits, whether it is part of a chapter, and what
   fills the tail if the chapter is nearly done */
async function planSitting(minutes) {
  const { data } = await sb.rpc("sitting_plan", { p_minutes: minutes ?? 60 });
  S.sitting = data ?? null;
  return S.sitting;
}

async function buildScript(lane, forceMode) {
  const { data: exs } = await sb.from("examples").select("*").eq("chapter", S.chapter).order("n");

  let { data: qs } = forceMode === "drill"
    ? await sb.rpc("due_reviews", { p_count: 6 })
    : await sb.rpc("next_in_chapter", { p_chapter: S.chapter, p_count: lane?.target_questions || 4 });

  // fewer than three left? ask for more, in his own difficulty, then read again
  if (forceMode !== "drill" && (qs ?? []).length < 3) {
    const t = bubble("think", "Setting you a few more of these…");
    try {
      await sb.functions.invoke("make-questions", { body: { chapter: S.chapter, count: 6 } });
      const again = await sb.rpc("next_in_chapter", { p_chapter: S.chapter, p_count: lane?.target_questions || 4 });
      qs = again.data ?? qs;
    } catch (_) { /* keep what we have */ }
    t.remove();
  }

  S.script = [
    ...(forceMode === "drill" ? [] : (exs ?? [])).map((e) => ({ type: "example", data: e })),
    ...(qs ?? []).map((q) => ({ type: "question", data: q })),
  ];

  // if the chapter is nearly done, the rest of the hour goes to the next one
  if (S.sitting?.topup_chapter && S.sitting?.topup_questions > 0) {
    const { data: extra } = await sb.rpc("next_in_chapter", {
      p_chapter: S.sitting.topup_chapter, p_count: S.sitting.topup_questions,
    });
    S.script.push(...(extra ?? []).map((q) => ({ type: "question", data: q })));
    S.topupFrom = S.sitting.topup_chapter;
  }
  S.si = 0;
}

function clearBoard() {
  S.onScreen = null;
  document.querySelectorAll(".qcard").forEach((n) => n.remove());
}

async function nextStep() {
  const step = S.script[S.si];      // the bug the click-through found: this was never defined
  clearBoard();
  saveSession();
  paintActions();
  // only questions that passed their check reach this point: the view serves nothing else
  if (step?.type === "question" && step.data && step.data.status === "failed") {
    S.si += 1;
    return nextStep();
  }

  if (S.si >= S.script.length) {
    bubble("coach", "That is the whole set done — well worked. Close the session below, or ask me anything about what we just did.");
    const done = document.createElement("div");
    done.className = "qcard";
    done.innerHTML = `<div class="q" style="font-size:16px">What next?</div>
      <div class="bar">${S.returnToCoach
        ? `<button class="go small" data-action="backToCoach">Back to ${COACH} →</button>`
        : `<button class="go small" data-action="endSession">Pause session</button>`}
      <button class="ghost small" data-action="startSolo" data-a0="${S.chapter}">Another one</button>
      <button class="ghost small" data-action="openDash">See progress</button></div>`;
    $("chatWrap").appendChild(done);
    S.finished = true;
    saveSession();
    return;
  }
  if (step.type === "example") showExample(step.data);
  else showQuestion(step.data);
}

function showExample(e) {
  S.forceScroll = true;
  const el = document.createElement("div");
  el.className = "qcard";
  el.style.borderColor = "var(--line)";
  el.innerHTML = `
    <div class="n">WORKED EXAMPLE ${e.n} · ${S.si + 1} of ${S.script.length}</div>
    <div class="q">${esc(e.prompt)}</div>
    <div id="exFig"></div>
    <div class="bar">
      <button class="go small" id="exShow" data-action="revealExample">Show me how</button>
    </div>
    <div class="fb hidden" id="exSol" style="background:#f7f7fb;border:1px solid var(--line)">
      <b>How it goes</b>${rich(e.solution)}
    </div>
    <div class="bar hidden" id="exNext"><button class="go small" data-action="advance">Next →</button></div>`;
  $("chatWrap").appendChild(el);
  stickBottom();
  autoFigure("example", e.n, "exFig", e.prompt, e.diagram_svg);
}

function revealExample(btn) {
  btn.style.display = "none";
  $("exSol").classList.remove("hidden");
  $("exNext").classList.remove("hidden");
}

/* multiple choice: tap an option, then Check */
function paintOptions(q) {
  const box = $("qOpts");
  if (!box) return;
  const opts = Array.isArray(q.options) ? q.options : [];
  if (opts.length < 2) { box.innerHTML = ""; return; }
  box.innerHTML = opts.map((o, i) => {
    const letter = String(o).trim().match(/^([A-H])[).:\s]/i)?.[1] ?? String.fromCharCode(65 + i);
    const text = String(o).trim().replace(/^[A-H][).:\s]\s*/i, "");
    return `<button class="opt" data-letter="${letter}" data-full="${esc(String(o))}"
              data-action="pickOption"><b>${letter}</b><span>${esc(text)}</span></button>`;
  }).join("");
}

function pickOption(btn) {
  document.querySelectorAll("#qOpts .opt").forEach((b) => b.classList.remove("on"));
  btn.classList.add("on");
  const box = $("ans");
  if (box) box.value = btn.dataset.full || btn.dataset.letter;
  // tapping an option is answering: it is checked straight away (one place to answer)
  bubble("me", `${btn.dataset.letter ?? ""}${btn.dataset.full && btn.dataset.full !== btn.dataset.letter ? ` — ${btn.dataset.full}` : ""}`.trim() || box?.value || "");
  check();
}

/* who sits this exam: the school, or the competition's own name */
/* the colour rule for a question count: none, some, enough — used by every card */
function toneForCount(n) {
  const v = Number(n ?? 0);
  return v === 0 ? "orange" : v < 30 ? "amber" : "green";
}

/* who sits this exam, and when: two schools are two sittings, never one date */
function sittingLine(f, fallbackWhen) {
  const label = String(f?.label ?? "");
  const fmt = (d) => d ? new Date(d).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" }) : "";

  if (label === "Olympiad") return `APSMO Division J sits on ${fmt(f?.exam_on) || fallbackWhen}`;
  if (label === "AMC") return `The Australian Maths Competition sits on ${fmt(f?.exam_on) || fallbackWhen}`;
  if (label === "ICAS") return `The ICAS Mathematics paper sits on ${fmt(f?.exam_on) || fallbackWhen}`;

  const rows = (f?.schools_list ?? []).filter((r) => r.school);
  if (rows.length > 1) {
    return rows.map((r) => `${esc(r.school)} on ${fmt(r.sits_on) || "a date to be confirmed"}`).join(" · ");
  }
  if (rows.length === 1) return `${esc(rows[0].school)} sits on ${fmt(rows[0].sits_on) || fallbackWhen}`;
  return `${esc(String(f?.schools ?? "the school").replace(" + ", " and "))} sits on ${fallbackWhen}`;
}

/* a question that has not been cleared against official material is labelled as such */
function gateLabel(q) {
  if (!S.isParent || S.preview) return "";        // he sees the question, not our bookkeeping
  const st = String(q?.status ?? q?.gate_state ?? "");
  const src = String(q?.source_ref ?? "").trim();
  const where = src ? `from ${src}` : "source not recorded";
  const tag = st === "cleared" ? "verified" : st === "provisional" ? "not verified"
    : st === "failed" ? "held back" : st === "draft" ? "to be verified" : "unchecked";
  return ` (${tag} · ${where})`;
}

/* a provisional question can be skipped: he should not be drilled on something unverified
   when something verified is available */
function skipButtonFor(q) {
  const st = String(q?.status ?? "");
  if (st !== "provisional") return "";
  return `<button class="ghost small" data-action="skipProvisional" data-a0="${q.chapter}" data-a1="${q.idx}"
    title="This one is not verified against official material yet. Skipping it swaps in a verified question if there is one.">Skip this one</button>`;
}


function showQuestion(q) {
  S.forceScroll = true;
  // every card he sees goes in the saved chat too — also one picked up again with "Ready?" (resumed), which is how the
  // 999999 × 666666 card on his screen never reached the parent's view (22 Dec). The same card twice in a row is kept once.
  const cardKey = `${q.chapter}:${q.idx}:${S.si}`;
  if (!S.isParent && !S.preview && S.lastCardSaved !== cardKey) { S.lastCardSaved = cardKey; keepChat("coach", `Question ${S.si + 1} of ${S.script.length}: ${q.prompt}`, "child"); }
  const el = document.createElement("div");
  el.className = "qcard";
  el.innerHTML = `
    <div class="n">QUESTION ${S.si + 1} OF ${S.script.length}</div>
    <div class="q">${promptHtml(q.prompt)}${gateLabel(q)}</div>
    ${q.answer_by === "llm" ? `<div class="sub" style="margin-top:4px;font-size:12px">
      the answer to this one was worked out by the coach, not taken from your file</div>` : ""}
    <div class="bar">${skipButtonFor(q)}</div>
    <div id="qFig"></div>
    <div id="qOpts" class="opts"></div>
    <!-- one place to answer: the box at the bottom. These two stay hidden — check() reads #ans -->
    <input id="ans" class="hidden" autocomplete="off" tabindex="-1" aria-hidden="true"><button id="chk" class="hidden" data-action="check">Check</button>
    ${q.options?.length ? `<div class="hintline">Tap an option, or just say the letter.</div>` : ""}
    <div class="qtime"><span aria-hidden="true">⏱</span><div class="tb"><i id="qtbar"></i></div><span class="timer" id="qtimer">0:00</span></div>
    <div id="qfb"></div>
    <div class="reportRow"><button class="linkish" data-action="reportOpen">Something wrong with this question?</button><div id="reportBox"></div></div>`;
  $("chatWrap").appendChild(el);
  stickBottom();
  paintOptions(q);
  autoFigure("question", q.idx, "qFig", q.prompt, q.diagram_svg, q)
    .then(() => { if (!$("qFig")?.innerHTML.trim()) pageCrop(q.chapter, q.idx, "qFig"); });
  S.startedAt = Date.now(); S.nudged = 0;
  S.onScreen = { chapter: q.chapter, idx: q.idx, prompt: q.prompt };
  setTimeout(() => { paintSayHint(); paintDoing(); }, 0);
  S.qBudget = 150;
  sb.rpc("question_budget", { p_chapter: q.chapter, p_idx: q.idx }).then(({ data }) => {
    if (typeof data === "number" && data > 0) {
      S.qBudget = data ?? S.TR?.budget ?? 150;
      const t = $("qtimer");
      if (t && !$("qfb")?.textContent) t.dataset.budget = String(data);
      paintQuestionClock();
    }
  });
  clearInterval(S.ticker);
  S.ticker = setInterval(tickQuestion, 1000);
}

/* If he is stuck, she does not wait in silence and she does not hand over the
   answer. She asks him to talk while he works, and gives him one thing to think
   about. Three check-ins at most, each later than the last. */
// one check-in per question, past its aim — no buttons: he just talks, writes or sends a photo
const NUDGES = [
  { at: 1.0, said: () =>
    "You've been on this one a while — that's fine. Tell me what you're trying: just talk, write it with the pen ✎, or send me a photo of your page." },
];

/* the clock shows how long he has, not just how long he has taken */
function paintQuestionClock() {
  const el = $("qtimer");
  if (!el) return;
  const s = Math.floor((Date.now() - S.startedAt) / 1000);
  const budget = S.qBudget ?? 150;
  const mm = (x) => `${Math.floor(x / 60)}:${String(x % 60).padStart(2, "0")}`;
  const over = s >= budget;
  el.textContent = `${mm(s)} · aim ${mm(budget)}${over ? " — over, and that's OK" : ""}`;
  el.title = "Your time on this question, and the aim for it — not the exam clock";
  const bar = $("qtbar");
  if (bar) { bar.style.width = `${Math.min(100, Math.round((s / Math.max(1, budget)) * 100))}%`; bar.classList.toggle("over", over); }
  el.classList.toggle("warn", s >= budget);
  el.classList.toggle("over", s >= budget * 2);
}

/* a small, soft beep — never loud, never repeated */
let audioCtx = null;
function beep(times = 1) {
  try {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    audioCtx = audioCtx ?? new Ctor();
    if (audioCtx.state === "suspended") audioCtx.resume();
    for (let i = 0; i < times; i++) {
      const t0 = audioCtx.currentTime + i * 0.22;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(880, t0);
      gain.gain.setValueAtTime(0, t0);
      gain.gain.linearRampToValueAtTime(0.06, t0 + 0.02);   // quiet: a nudge, not an alarm
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.16);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(t0); osc.stop(t0 + 0.18);
    }
  } catch (_) { /* no sound is fine */ }
}

function tickQuestion() {
  const s = Math.floor((Date.now() - S.startedAt) / 1000);
  const el = $("qtimer");
  // no clock runs for a question that is not on screen (he left the session, or it is answered)
  if (!el || S.paperBusy || $("session")?.classList.contains("hidden") || /fb right/.test($("qfb")?.innerHTML ?? "")) {
    clearInterval(S.ticker); S.ticker = null; return;
  }
  paintQuestionClock();

  const n = S.nudged ?? 0;
  const step = NUDGES[n];
  const due = step && s >= Math.round(step.at * (S.qBudget ?? 150));
  if (due && !$("qfb")?.textContent && !S.timedPart) {
    S.nudged = n + 1;
    beep(1);
    // Ananya writes it about THIS question (one small starting question, never the answer); a set line if she can't
    const think = bubble("think", "…");
    const secs = Math.round(s);
    callCoach({ mode: "reply", note: `He has been on the question on his screen for ${Math.floor(secs / 60)} min ${secs % 60} s, past its aim. In two short sentences: say that is fine, ask him to tell you what he is trying (talk, write it with the pen, or send a photo of his page), and ask ONE small starting question about this question. Never the answer, no buttons.` })
      .then((reply) => { think?.remove(); S.coachStart = null; const t = reply || step.said(); bubble("coach", t, replySpoken); S.chat.push({ role: "coach", text: t }); })
      .catch(() => { think?.remove(); bubble("coach", step.said()); });
  }
}

async function drawFigure(kind, key, targetId) {
  const box = $(targetId);
  if (!box) return;
  box.innerHTML = `<div class="diagram" style="color:var(--mut);font-size:14px">Drawing…</div>`;
  const { data, error } = await sb.functions.invoke("draw-figure", {
    body: { chapter: S.chapter, kind, n: kind === "example" ? key : null, idx: kind === "question" ? key : null },
  });
  if (error || data?.error) { box.innerHTML = `<div class="sub">Could not draw it just now.</div>`; return; }
  box.innerHTML = data.svg
    ? `<div class="diagram">${data.svg}</div>`
    : `<div class="sub">There is no useful figure for this one — the words carry it.</div>`;
}

/* a question with more than one step: harder than "1", long, or with three or more numbers in it */
function isMultiStep(q) {
  const words = String(q?.prompt ?? "").trim().split(/\s+/).length;
  const nums = (String(q?.prompt ?? "").match(/\d+(\.\d+)?/g) ?? []).length;
  return Number(q?.difficulty ?? 1) >= 2 || words > 22 || nums >= 3;
}

async function check() {
  const q = S.script[S.si].data;
  const val = $("ans")?.value.trim();
  if (!val) return;
  const secs = Math.round((Date.now() - S.startedAt) / 1000);
  const key = `${q.chapter}/${q.idx}`;
  S.roughAsked = S.roughAsked ?? {}; S.workingFor = S.workingFor ?? {};
  // ROUGH WORK: a multi-step question answered in under 20 seconds gets one gentle stop before it is marked
  if (isMultiStep(q) && secs < 20 && !S.roughAsked[key] && !S.workingFor[key]) {
    S.roughAsked[key] = true;
    $("qfb").innerHTML = `<div class="fb nudge" id="roughNudge"><b>That was quick — ${secs} seconds.</b> This one has more than one step.
      Did you write the steps down? Working shown earns extra XP, and it is how slips get caught.
      <div class="bar" style="margin-top:8px;gap:8px">
        <button class="go small" data-action="roughWrote">I wrote them — check it</button>
        <button class="ghost small" data-action="takePhoto">Send a photo of my working</button>
        <button class="ghost small" data-action="roughSkip">Check it anyway</button></div></div>`;
    return;
  }
  $("chk").disabled = true;
  const { data, error } = await sb.rpc("submit_answer", {
    p_chapter: q.chapter, p_idx: q.idx, p_answer: val, p_hints: 0,
    p_working: !!S.workingFor[key], p_mode: S.workMode || "quest", p_seconds: secs, p_exam_id: null,
  });
  $("chk").disabled = false;
  if (error) { $("qfb").innerHTML = `<div class="fb wrong">${esc(error.message)}</div>`; return; }
  // the question clock stops only when he has it right; while he is still working on it, it keeps counting
  if (data.correct === true) {
    clearInterval(S.ticker); S.ticker = null;
    const qt = $("qtimer");
    if (qt) { qt.textContent = `Answered in ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`; qt.classList.remove("warn", "over"); }
  } else if (!S.ticker) {
    S.ticker = setInterval(tickQuestion, 1000);
  }

  const fb = $("qfb");
  const aim = S.qBudget ?? 150;
  if (data.correct === true) {
    fb.innerHTML = `<div class="fb right"><b>Right.</b> +${data.xp} XP${rich(data.method ?? "")}</div>`;
    if (!S.isParent && !S.preview) keepChat("coach", `✓ Right (${secs} s).`, "child");
    S.rightRun = (S.rightRun ?? 0) + 1;
    S.missesHere = 0;
    // THE LADDER on the card: three in a row, or right but slow, is worth one line from her
    let note = "";
    if (S.rightRun % 3 === 0) note = `He has just got ${S.rightRun} in a row right on the cards (this one in ${secs} seconds, aim ${aim}). Follow THE LADDER: say the number, then offer one rung harder or a 3-question timed check. Two or three lines.`;
    else if (secs > aim * 1.3) note = `He got it right but took ${secs} seconds (aim ${aim}). Follow THE LADDER: show him a faster way for this kind of question in two or three lines, then let him carry on.`;
    if (note) {
      bubble("think", "…");
      const reply = await callCoach({ mode: "reply", note });
      document.querySelector(".msg.think")?.remove();
      if (reply) bubble("coach", reply, replySpoken);
    }
  } else if (data.correct === false) {
    S.rightRun = 0;
    S.missesHere = (S.missesHere ?? 0) + 1;
    // the method is not shown on the first miss — that would do the thinking for him
    if (!S.isParent && !S.preview) keepChat("coach", `✗ Not yet — he answered ${val}.`, "child");
    fb.innerHTML = S.missesHere >= 3
      ? `<div class="fb wrong"><b>Not yet.</b> Here is the way in:${rich(data.method ?? "")}</div>`
      : `<div class="fb wrong"><b>Not yet.</b> Have another look — ${COACH} has a question for you below.</div>`;
    bubble("think", "…");
    const rush = isMultiStep(q) && secs < 20 && !S.workingFor[key];
    const reply = await callCoach({ mode: "reply", note: `NEW ANSWER — respond to this one, not to anything earlier in the chat. He has just put "${val}" in the answer box (typed, or spoken through iPad dictation — rule 24) for the question on his screen, and the app marked it wrong (${S.missesHere === 1 ? "first try" : "try " + S.missesHere}). He took ${secs} seconds${S.workingFor[key] ? " and says he wrote his working" : ""}.${rush ? " That is far too fast for a question with several steps and no working: say so kindly, and ask him to write each step on paper (or type them here) before he tries again — rule 23." : ""} Solve the question yourself first: if "${val}" is in fact right (the stored answer may be written differently), tell him plainly he is right, and that the app could not match it so a parent will check it. Otherwise: the book method is: ${data.method}. Find his exact slip and give the next step only, never the answer. Follow THE LADDER: once he gets it, give him one similar question here in the chat with new numbers before he moves on.` });
    document.querySelector(".msg.think")?.remove();
    if (reply) bubble("coach", reply, replySpoken);
  } else {
    fb.innerHTML = `<div class="fb manual"><b>Written answer — a person marks this one.</b>${rich(data.method ?? "")}</div>`;
  }
  S.chat.push({ role: "atharv", text: `My answer: ${val}` });
  saveSession();
  loadContext();

  paintSayHint(); paintDoing();
  // no Next button: a right (or person-marked) answer moves on by itself; after a wrong one he tries again in the
  // box at the bottom, or says "skip" / "next"
  if (data.correct !== false) {
    const here = S.si;
    setTimeout(() => { if (S.si === here && S.script?.[S.si]?.type === "question") advance(); }, 2600);
  }
}

function advance() {
  S.missesHere = 0;
  S.si++;
  saveSession();
  nextStep();
}

/* one place to answer: with a question open, what looks like an answer ("28", "it's 3/4", "B", "96 cm") is marked;
   anything else ("I'm stuck", "what does ratio mean?") goes to Ananya */
function questionOpen() {
  return S.script?.[S.si]?.type === "question" && !!$("ans") && !$("session")?.classList.contains("hidden")
    && !/fb right/.test($("qfb")?.innerHTML ?? "");
}
function looksLikeAnswer(text, q) {
  const t = String(text ?? "").trim().replace(/[.?!]+$/, "")
    .replace(/^(so |ok |okay |um |uh )*(my answer is|the answer is|answer is|answer|it'?s|its|it is|i think( it'?s| its)?|is it|i got)\s+/i, "").trim();
  if (!t) return null;
  const d = spokenDigits(t);
  if (d !== null) return d;
  const opts = (q?.options ?? []).map((o) => String(o?.text ?? o).trim());
  const letter = t.match(/^(?:option |letter |the )?([a-e])$/i);
  if (letter && opts.length) return letter[1].toUpperCase();
  if (opts.some((o) => o.toLowerCase() === t.toLowerCase())) return t;
  if (/\d/.test(t) && t.split(/\s+/).length <= 3 && /^[-+−]?[\d.,/:%×x ]+\s*[a-z²³/$]{0,8}$/i.test(t)) return t.replace(/−/g, "-");
  if (/^\$\s?\d[\d.,]*$/.test(t)) return t;
  return null;
}
function paintSayHint() {
  const say = $("say");
  if (!say) return;
  const q = questionOpen();
  say.placeholder = q ? `Your answer to question ${S.si + 1} — say it, type it, or write it ✎` : "Tap the mic and talk";
  // the keyboard opens on numbers while a question is open (the 123 button left the bar: audit 23 Dec)
  const kb = $("kbBtn"); if (kb) kb.dataset.mode = q ? "num" : "text";
}

async function sendMe() {
  micsOffForSend();
  const box = $("say");
  const text = box.value.trim();
  if (!text) return;
  document.getElementById("choiceRow")?.remove();
  // "which paper is it?" is open: his words answer that card, they are not a message to Ananya
  if (S.paperPick) { box.value = ""; heard = ""; bubble("me", text); if (S.paperPick(text)) return; }
  if (S.pendingResume && !S.script?.length && /^(ok(ay)?|yes|yeah|yep|sure|ready|fine|alright|go|let'?s (go|do it|finish it)|finish it)\b[\s,.!]*\w{0,12}[.!]?$/i.test(text)) {
    box.value = ""; heard = ""; bubble("me", text); S.chat.push({ role: "atharv", text });
    const f = pendingFacts(S.pendingResume);
    const line = document.createElement("div"); line.className = "sysline"; line.textContent = `Carrying on: ${f.name} — question ${f.at} of ${f.qs}…`;
    $("chatWrap").appendChild(line); stickBottom();
    S.pendingResume = null;
    setTimeout(() => resumeSession(true), 1200);
    return;
  }
  if (document.getElementById("startBar") && /^(wait|stop|hold on|not yet|no|no wait|later)\b/i.test(text)) {
    clearInterval(S.autoStart); document.getElementById("startBar")?.remove();
  }
  // "go" while something is waiting to start: it starts (after "Not yet", or to skip the countdown)
  if (document.getElementById("startBar") && /^(go|start( it)?|ready|ok(ay)?|yes|let'?s go|start now)[.!]?$/i.test(text)) {
    box.value = ""; heard = ""; bubble("me", text); S.chat.push({ role: "atharv", text }); return startNow();
  }
  if (S.script?.[S.si]?.type === "question" && /^(skip|skip it|skip this( one)?|next|next one|next question|pass)[.!]?$/i.test(text)) {
    box.value = ""; heard = ""; bubble("me", text); return advance();
  }
  // Ananya's own check question in the chat (after the card) is answered to her, not marked against the card
  const card = [...document.querySelectorAll("#chatWrap .qcard")].filter((c) => c.querySelector("#ans")).pop();
  const lastCoach = [...document.querySelectorAll("#chatWrap .msg.coach")].pop();
  const herQuestion = !!(card && lastCoach?.querySelector(".askQ") && (card.compareDocumentPosition(lastCoach) & Node.DOCUMENT_POSITION_FOLLOWING));
  if (questionOpen() && !herQuestion) {
    const a = looksLikeAnswer(text, S.script[S.si].data);
    if (a !== null) {
      box.value = ""; heard = ""; if (box.style) box.style.height = "";
      bubble("me", text);
      keepChat("atharv", text, "child");
      $("ans").value = a;
      return check();
    }
  }
  box.value = "";
  S.forceScroll = true;
  keepChat("atharv", text, "child");
  heard = "";                    // the microphone must not put it back
  if (box.style) box.style.height = "";
  bubble("me", text);
  S.chat.push({ role: "atharv", text });

  if (wantsMoreQuestions(text)) {
    bubble("think", "…");
    const made = await writeMoreQuestions();
    document.querySelector(".msg.think")?.remove();
    bubble("coach", made, replySpoken);
    S.chat.push({ role: "coach", text: made });
    return;
  }

  bubble("think", "…");
  // his time on a practice question goes with his answer, so she can say whether he was at exam pace
  let pNote;
  if (S.pClock) {
    const secs = Math.round((Date.now() - S.pClock.at) / 1000);
    pNote = `He answered Practice for Question ${S.pClock.n} in ${secs} seconds (exam pace: about ${S.pClock.aim} seconds). Mark it, and say one true thing about his time.`;
    stopPracticeClock();
  }
  const reply = await callCoach({ mode: "reply", note: pNote });
  document.querySelector(".msg.think")?.remove();
  if (reply) {
    const rd = bubble("coach", reply, replySpoken);
    practiceClock(rd, reply);
    S.chat.push({ role: "coach", text: reply });
    // (the server keeps her reply; saving it here as well made every message appear twice in the history)
    if (S.coachStart && !S.script?.length) offerStart(S.coachStart);
  } else bubble("coach", S.lastCoachWhy || "I could not reach the coach just then. Try again in a moment.");
  if (S.pendingStart && S.script?.length) await beginWork();
}

/* "can I have more questions?" — she writes them, and the parent can see he asked */
function wantsMoreQuestions(text) {
  const t = String(text ?? "").toLowerCase();
  return /(more|new|another|extra)\s+(questions?|problems?|practice)/.test(t)
      || /(generate|give me|need)\s+(more\s+)?(questions?|problems?)/.test(t)
      || /out of questions|nothing left|run out/.test(t);
}

async function writeMoreQuestions() {
  // 23 Dec (the every-action test): this threw "extra is not defined" on every call, so "Ask for questions" never
  // wrote anything. It now writes for the exam he is on (or the nearest one), by its key, a batch the writer can finish.
  const exams = S.board?.exams ?? (await loadBoard()).exams ?? [];
  const famKey = (S.track && exams.some((e) => e.family === S.track)) ? S.track
    : (exams.find((e) => e.exam_on && e.days_left >= 0) ?? exams[0])?.family ?? "aas";
  const name = exams.find((e) => e.family === famKey)?.name ?? famKey.toUpperCase();
  const { data, error } = await sb.functions.invoke("make-questions", { body: { exam: famKey, count: 6 } });
  const added = Number(data?.added ?? 0);
  const figs = Number(data?.figures ?? 0);
  await sb.rpc("log_topup", {
    p_exam: famKey, p_asked: 6, p_made: added,
    p_reason: error ? error.message : "Atharv asked for more questions",
  });
  if (error || !added) {
    return "I could not write any just now. Ask your mum or dad to add some from the parent view, and I will try again.";
  }
  return `Done — ${added} new ${name} question${added === 1 ? " is" : "s are"} in your bank` + (figs ? `, ${figs} of them with a figure` : "") +
    ". Start the next topic and they will come up.";
}

function backButton() {
  return `<div class="card"><button class="ghost" data-action="returnToSession">← Back to ${COACH}</button></div>`;
}

function returnToSession() {
  if (restorableSession()) {
    bubble("coach", "You stopped partway last time — tap Resume and we will carry on from where you were.");
    resumeSession();
    return;
  }
  goLanding();
}

/* "Back to Ananya" only when a session is waiting for him; the top bar does the rest. Never for a parent. */
function paintBackAnanya() {
  const st = restorableSession();          // a finished session is kept a day, but there is nothing to go back to
  const waiting = !S.isParent && !S.preview && !!st && !st.done && (st.si ?? 0) < (st.script?.length ?? 0);
  document.querySelectorAll(".backAnanyaCard").forEach((el) => { el.style.display = waiting ? "" : "none"; });
  document.querySelectorAll(".backAnanya").forEach((el) => { el.style.display = waiting ? "" : "none"; });
}

async function openJournal() {
  show("journal");
  paintBackAnanya();
  const { data } = await sb.from("session_notes").select("*").order("day", { ascending: false }).limit(60);
  const rows = data ?? [];
  if (!rows.length) { $("journalList").innerHTML = `<div class="sub">Nothing yet. The first note appears when you finish a session.</div>`; return; }
  $("journalList").innerHTML = rows.map((r) => `
    <details style="border-top:1px solid var(--line);padding:12px 0">
      <summary style="cursor:pointer;list-style:none">
        <span class="sub" style="font-size:12.5px">${new Date(r.day).toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short" })}</span>
        <div style="font-weight:650;font-size:16px;margin-top:2px">${esc(r.title)}</div>
      </summary>
      <div class="sub" style="margin-top:8px;white-space:pre-wrap;line-height:1.55">${esc(r.body)}</div>
    </details>`).join("");
}

/* his board: the tricks, conversion tables and formulas he has been taught, for a quick look (Pooja, 24 Dec).
   Conversions and formulas appear once he has met them in the warm-up; tricks are saved by Ananya when she has taught
   one in his chat, or added here by a parent. One read: my_board(). */
function boardHtml(b, forPrint = false) {
  const edit = !!b.can_edit && !forPrint;
  const learning = (l) => l === "strong" ? "" : ` <span class="bLearn">still learning</span>`;
  const rm = (id) => edit ? ` <button class="ghost small bRm" data-action="boardRemove" data-id="${id}">Remove</button>` : "";
  const who = (r) => r.source === "ananya" ? `from ${COACH}` : (S.isParent && !S.preview ? "added by you" : "added by Mum");
  const added = b.added ?? [];
  const tricks = (b.tricks ?? []).map((t) => `<div class="bRow"><b>${esc(t.title)}</b> — ${esc(t.how)}${t.example ? `<div class="bEg">e.g. ${esc(t.example)}</div>` : ""}
      ${forPrint ? "" : `<div class="bSrc">${esc(who(t))}${t.at ? `, ${esc(t.at)}` : ""}${rm(t.id)}</div>`}</div>`).join("");
  const convAdded = added.filter((r) => r.kind === "conversion");
  const conv = (b.conversions ?? []).map((g) => `<div class="bRow"><b>${esc(g.group)}</b><div class="bFacts">${g.facts.map((f) =>
      `<span class="bFact">${esc(f.fact)}${learning(f.label)}</span>`).join("")}</div></div>`).join("")
    + convAdded.map((r) => `<div class="bRow"><b>${esc(r.title)}</b> — ${esc(r.how)}${r.example ? `<div class="bEg">e.g. ${esc(r.example)}</div>` : ""}${forPrint ? "" : `<div class="bSrc">${esc(who(r))}${rm(r.id)}</div>`}</div>`).join("");
  const fmAdded = added.filter((r) => r.kind === "formula");
  const fm = (b.formulas ?? []).map((f) => `<div class="bRow"><b>${esc(f.name)}</b> — ${esc(f.formula)}${learning(f.label)}</div>`).join("")
    + fmAdded.map((r) => `<div class="bRow"><b>${esc(r.title)}</b> — ${esc(r.how)}${r.example ? `<div class="bEg">e.g. ${esc(r.example)}</div>` : ""}${forPrint ? "" : `<div class="bSrc">${esc(who(r))}${rm(r.id)}</div>`}</div>`).join("");
  const sec = (title, body, empty) => `<div class="card"><div class="secHead" style="margin:0 0 6px">${title}</div>${body || `<div class="sub">${empty}</div>`}</div>`;
  return sec("Fast tricks", tricks, `None yet. When ${COACH} teaches ${S.isParent && !S.preview ? "him" : "you"} a shortcut, it is saved here.`)
    + sec("Conversion tables", conv, "These appear as the warm-up covers them.")
    + sec("Formulas", fm, "These appear as the warm-up covers them.");
}

async function openFormula() {
  show("formula");
  const parent = S.isParent && !S.preview;
  $("boardTitle").textContent = parent ? "His board" : "My board";
  $("boardSub").textContent = parent
    ? `What he has been taught, for a quick look. Conversions and formulas appear once the warm-up covers them; ${COACH} saves a trick when she has taught him one. Add anything he learnt at school or tuition below.`
    : "What you have been taught, all in one place. Have a look before you start.";
  $("formulaList").innerHTML = `<div class="card"><div class="sub">Loading…</div></div>`;
  const { data, error } = await sb.rpc("my_board");
  if (error) { $("formulaList").innerHTML = `<div class="card"><div class="sub">Could not load the board: ${esc(error.message)}</div></div>`; return; }
  S.myBoard = data ?? {};
  $("formulaList").innerHTML = boardHtml(S.myBoard);
  $("boardAdd").classList.toggle("hidden", !S.myBoard.can_edit || !!S.preview);
}

async function boardAdd() {
  const kind = $("bKind").value, title = $("bTitle").value.trim(), how = $("bHow").value.trim(), example = $("bEg").value.trim();
  const msg = $("bMsg");
  if (!title || !how) { msg.textContent = "Give it a name and say how it works."; return; }
  msg.textContent = "Saving…";
  const { error } = await sb.rpc("board_add", { p_kind: kind, p_title: title, p_how: how, p_example: example });
  if (error) { msg.textContent = "Not saved: " + error.message; return; }
  ["bTitle", "bHow", "bEg"].forEach((id) => { $(id).value = ""; });
  msg.textContent = `Added "${title}" to his board.`;
  await openFormula();
}

async function boardRemove(el) {
  const id = Number(el?.dataset?.id);
  if (!id) return;
  const { error } = await sb.rpc("board_remove", { p_id: id });
  if (error) { $("bMsg").textContent = "Not removed: " + error.message; return; }
  await openFormula();
}

function printBoard() {
  const b = S.myBoard ?? {};
  const name = S.isParent && !S.preview ? "His board" : "My board";
  const w = window.open("", "_blank");
  if (!w) { window.print(); return; }
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${name}</title><style>
    body{font-family:system-ui,sans-serif;margin:28px;color:#1F1E1D;line-height:1.45;font-size:14px}
    h1{font-size:20px;margin:0 0 10px}.card{margin:0 0 14px;page-break-inside:avoid}
    .secHead{font-weight:700;font-size:15px;border-bottom:1px solid #ccc;padding-bottom:3px}
    .bRow{margin:6px 0}.bEg{color:#555;font-size:13px}.bFacts{display:flex;flex-wrap:wrap;gap:4px 16px}
    .bLearn{font-size:11px;color:#8a6420}.sub{color:#777}</style></head><body>
    <h1>${name}</h1>${boardHtml(b, true)}</body></html>`);
  w.document.close(); w.focus(); setTimeout(() => w.print(), 300);
}

async function endSession() {
  // pausing is not a summary and not a new session: stop the clock, keep his place, say so plainly
  clearInterval(S.budgetTimer);
  S.budgetTimer = null;
  const bar = $("budgetBar");
  if (bar) bar.classList.add("hidden");
  document.querySelector(".msg.think")?.remove();

  const total = (S.script ?? []).filter((x) => x.type === "question").length;
  const done = (S.script ?? []).slice(0, S.si).filter((x) => x.type === "question").length;
  const place = S.chapter ? `chapter ${S.chapter}` : "where we are";
  const where = total ? `question ${Math.min(done + 1, total)} of ${total}` : "the start";

  saveSession();

  const note = `Paused. We stopped at ${where} in ${S.chapterTitle || place}. Nothing is lost — next time I'll start with it.`;
  bubble("coach", note);
  keepChat("coach", note, "child");

  try {
    const { data: { user } } = await sb.auth.getUser();
    if (user?.id) {
      await sb.from("session_notes").insert({
        student_id: user.id,
        title: (window.__lastTitle || "").trim() || `Chapter ${S.chapter} session`,
        body: note,
        chapter: S.chapter ?? null,
        questions: done,
      });
    }
  } catch (_) { /* the pause still works if the note cannot be saved */ }

  try { await sb.rpc("record_session", { p_lane: "Q", p_minutes: 30, p_status: "paused", p_note: "paused mid-session" }); }
  catch (_) {}

  S.script = null;
  S.si = 0;
  paintSayHint();
  // today's summary with his pace stays on screen; with nothing answered today it goes straight Home
  const shown = await sittingSummary("pause").catch(() => false);
  if (!shown) setTimeout(() => goLanding(), 900);
}

/* --------------------------------------------------------------- photo -- */
/* a question he cannot do: read it, help with it, and keep it */

/* One button. Mid-question a photo can only be his working, so she does not ask.
   Between questions — a fresh sheet, a new problem — she does. */
async function takePhoto() {
  const midQuestion = !!(S.script?.length && S.si < S.script.length && !S.finished);
  S.photoReason = midQuestion ? "working" : await askPhotoReason();
  document.getElementById("doubt").click();
}

async function handlePhoto(input) {
  // photos or a PDF (each page becomes a picture); he has already said what it is — a PDF of several pages mid-question
  // is asked again, because it is usually a whole paper. A new question paper keeps its original file (a PDF's own text).
  const original = [...(input.files ?? [])];
  if (S.photoReason === "newpaper") { S.photoReason = null; input.value = ""; return original.length ? childAddPaper(original) : undefined; }
  let files = await expandPdfs(original, (t) => bubble("think", t));
  input.value = "";
  if (!files.length) return;
  let reason = S.photoReason;
  S.photoReason = null;
  if (reason === "newpaper") return childAddPaper(original);
  if (files.length > 1 && reason === "working") reason = await askPhotoReason();
  const one = { files, value: "" };
  if (reason === "paper") return checkPaper(files, false);
  if (reason === "stuck") return askDoubt(one);
  if (reason === "working") return uploadWorking(one);
  input = one;

  const said = ($("say")?.value || "").toLowerCase();
  const doubtish = /stuck|doubt|help|understand|don'?t know|explain|how do i/.test(said);
  return doubtish ? askDoubt(input) : uploadWorking(input);
}

async function askDoubt(input) {
  const files = [...(input.files ?? [])];
  input.value = "";
  if (!files.length) return;
  if (!S.chat) S.chat = [];
  show("session");
  bubble("me", files.length > 1 ? `${files.length} photos of questions I'm stuck on` : "Here is one I'm stuck on");
  const { data: { user } } = await sb.auth.getUser();
  const exam = S.track || "aas";
  let first = null;
  for (let i = 0; i < files.length; i++) {
    const think = bubble("think", files.length > 1 ? `Reading photo ${i + 1} of ${files.length}…` : "Reading it…");
    try {
      const file = await shrinkImage(files[i]);
      const path = `${user.id}/doubt-${Date.now()}-${i}.jpg`;
      const up = await sb.storage.from("working").upload(path, file, { upsert: true, contentType: "image/jpeg" });
      if (up.error) throw new Error(up.error.message);
      const { data, error } = await sb.functions.invoke("doubt", { body: { path, exam } });
      think.remove();
      if (error || data?.error || !data?.question) {
        bubble("coach", "I could not read that one clearly. Try again in good light, with the page flat and the camera straight above it.");
        continue;
      }
      if (!first) first = data;
    } catch (e) { think.remove(); bubble("coach", "That one did not work: " + e.message); }
  }
  if (!first) return;
  // 23 Dec: she had asked for a photo of Question 11 of his paper for the practice round, and got "Read it twice. What
  // have you tried so far?" back — a photo she asked for goes to HER, with the question's words, and she carries on
  const lastCoachText = [...(S.chat ?? [])].reverse().find((m) => m.role === "coach")?.text ?? "";
  const asked = /\b(?:photo|picture|photograph)/i.test(lastCoachText) && /\b(?:Question|Q)\s?\d{1,3}\b/.test(lastCoachText);
  if (asked && $("say")) {
    $("say").value = `Here is the question from my paper you asked for, as you read it from my photo: “${first.question}”`;
    return sendMe();
  }
  // the question goes on his screen; Ananya takes him through it one step at a time — he finds the answer
  S.onScreen = { chapter: first.chapter, idx: first.idx, prompt: first.question, kind: "photo" };
  const msg = `Here is the question I read:\n\n“${first.question}”\n\n` +
    (first.confident ? "" : "Some of it was hard to read — tell me if I have got any part wrong.\n\n") +
    `Read it twice. Then tell me: what have you tried so far?` +
    (first.others?.length ? `\n\n(I can also see ${first.others.slice(0, 4).join(", ")} on that page. If you meant one of those, say which.)` : "") +
    (files.length > 1 ? `\n\n(I have kept the other ${files.length - 1} too — we will do them one at a time.)` : "") +
    (first.saved ? "\n\nI have kept it, so this kind of question comes back as practice." : "");
  bubble("coach", msg);
  S.chat.push({ role: "coach", text: msg });
}

async function uploadWorking(input) {
  const raw = input.files?.[0];
  input.value = "";
  if (!raw) return;
  const step = S.script?.[S.si];
  const q = step?.type === "question" && step.data?.chapter ? step.data : null;
  const target = q ? { chapter: q.chapter, idx: q.idx } : S.onScreen?.prompt
    ? (S.onScreen.chapter && S.onScreen.idx ? { chapter: S.onScreen.chapter, idx: S.onScreen.idx } : { question: S.onScreen.prompt }) : null;
  if (!target) { bubble("coach", "Which question is this working for? Open the question first, then send the photo."); return; }
  const { data: { user } } = await sb.auth.getUser();
  const file = await shrinkImage(raw);
  const path = `${user.id}/work-${Date.now()}.jpg`;
  const t = bubble("think", "Reading your working…");
  const up = await sb.storage.from("working").upload(path, file, { upsert: true, contentType: "image/jpeg" });
  if (up.error) { t.textContent = "Upload failed: " + up.error.message; return; }
  if (q) { S.workingFor = S.workingFor ?? {}; S.workingFor[`${q.chapter}/${q.idx}`] = true; }
  // which question it is on his page: the paper's own number if it has one, and its number in this set
  const label = q ? [String(q.source_ref ?? "").match(/\bQ(?:uestion)?\s*\.?\s*(\d+)/i)?.[0], `question ${S.si + 1} of this set`].filter(Boolean).join(", or ") : "";
  const { data, error } = await sb.functions.invoke("coach-work", { body: { ...target, label, image_path: path, stage: "work" } });
  t.remove();
  if (error || data?.error) { bubble("coach", "I could not read that photo. Try again in good light, straight above the page."); return; }
  if (data.unreadable) { bubble("coach", `${data.whats_right || "I could not read all of it."} Could you take it again, a little closer, in good light?`); return; }
  // not sure which working is his for this question, or one digit decides it: ask him, do not guess
  if (data.ask) { bubble("coach", data.ask); S.chat = S.chat ?? []; S.chat.push({ role: "coach", text: data.ask }); return; }
  const msg = data.all_right
    ? `${data.whats_right}\n\n${data.probe || "What is your final answer?"}`
    : `${data.whats_right}\n\n${data.look_at}\n\n${data.probe}`;
  bubble("coach", msg.trim());
  S.chat = S.chat ?? [];
  S.chat.push({ role: "coach", text: msg.trim() });
}

/* ---------------------------------------------------------------- test -- */
let T = { id: null, left: 0, timer: null };

function leavePaper() {
  const answered = [...document.querySelectorAll("#examList input")].filter((i) => i.value.trim()).length;
  if (answered && !confirm("Leave this paper? What you have written will not be marked.")) return;
  clearInterval(T.timer);
  returnToSession();
}

async function startPlacement() {
  const { data, error } = await sb.rpc("start_placement", { p_count: 12 });
  if (error) { alert(error.message); return; }

  const items = data?.items ?? [];

  // a paper shorter than the bank cannot place anyone: say so instead of pretending
  if (items.length < 6) {
    show("session");
    $("chatWrap").innerHTML = "";
    bubble("coach", items.length
      ? `I can only find ${items.length} question${items.length === 1 ? "" : "s"} across your five exams to check you with, and that is too few to tell me anything true about where you are.\n\nLet us skip the check-in for now. Ask me for some questions — say “can I have more questions” — and once there are a few more I will place you properly.`
      : `There are no questions in the bank yet, so a check-in would tell me nothing.\n\nAsk me for some questions — say “can I have more questions” — and then we will start properly.`);
    keepChat("coach", "Not enough questions to place him — the check-in was skipped.", "child");
    const card = document.createElement("div");
    card.className = "qcard";
    card.innerHTML = `<div class="q" style="font-size:16px">What next?</div>
      <div class="bar">
        <button class="go small" data-action="writeMoreQuestions">Ask for questions</button>
        <button class="ghost small" data-action="goLanding">Home</button>
      </div>`;
    $("chatWrap").appendChild(card);
    return;
  }

  T.id = data.exam_id; T.left = (data.minutes || 20) * 60;
  show("exam");
  $("examKind").textContent = "Placement check";
  $("examName").textContent = testName();
  const examsSeen = [...new Set(items.map((x) => x.exam).filter(Boolean))];
  $("examWhere").textContent = `${items.length} question${items.length === 1 ? "" : "s"}, ${data.minutes || 20} minutes · ` +
    `across ${examsSeen.length ? examsSeen.map((e) => String(e).toUpperCase()).join(", ") : "the topics"}, easiest first`;
  $("examList").innerHTML = paperListHtml(items, (q, n, words) => `
    <div class="qcard" style="border-width:1px;border-color:var(--line)">
      <div class="n">Q${n + 1}${q.exam ? " · " + esc(String(q.exam).toUpperCase()) : ""}</div>
      <div class="q" style="font-size:17px;white-space:pre-wrap">${promptHtml(words)}${gateLabel(q)}</div>
      ${q.diagram_svg ? `<div class="diagram">${q.diagram_svg}</div>` : q.diagram_url ? `<div class="diagram"><img src="${esc(q.diagram_url)}" alt="the picture for this question"></div>` : ""}
      ${Array.isArray(q.options) && q.options.length ? `<div class="optRow">${q.options.map((o) =>
        `<button type="button" class="mini opt" data-fill="${esc(o)}">${esc(o)}</button>`).join("")}</div>` : ""}
      <input data-chapter="${q.chapter}" data-idx="${q.idx}" placeholder="Your answer" autocomplete="off" value="${esc(q.given ?? "")}">
    </div>`);
  wireTestOptions();
  clearInterval(T.timer);
  const tick = () => {
    const m = Math.floor(T.left / 60), sec = T.left % 60;
    $("clock").textContent = `${m}:${String(sec).padStart(2, "0")}`;
    if (T.left <= 0) { clearInterval(T.timer); submitTest(); }
    T.left--;
  };
  tick(); T.timer = setInterval(tick, 1000);
}

/* which exam this paper belongs to, in its proper name */
function testName() {
  const fam = (TRACKS.find((t) => t.id === S.track) ?? {}).name;
  if (!fam) return "Test";
  return ({
    Olympiad: "Olympiad paper",
    AMC: "AMC Upper Primary",
    AAS: "AAS — Camberwell Grammar",
    Edutest: "Edutest — Kilvington and McKinnon",
    ICAS: "ICAS Mathematics",
  })[fam] ?? fam;
}

async function runExam(body, label, fn = "start_exam") {
  const { data, error } = await sb.rpc(fn, body);
  if (error) { alert(error.message); return; }
  if (!(data?.items ?? []).length) { alert("No questions are ready for this part yet."); return; }
  T.id = data.exam_id; T.left = (data.minutes || 20) * 60;
  show("exam");
  $("examKind").textContent = label || "Test";
  $("examName").textContent = testName();
  // a paper the bank cannot fill yet says so plainly, never pretends to be the full paper
  $("examWhere").textContent = `${data.items.length} question${data.items.length === 1 ? "" : "s"}` +
    (data.short ? ` — the real part has ${data.asked}; only ${data.items.length} new ones are ready, so it is shorter` : "") +
    (data.level === 3 ? " · a step harder than last time" : "");
  $("examList").innerHTML = paperListHtml(data.items, (q, n, words) => `
    <div class="qcard" style="border-width:1px;border-color:var(--line)">
      <div class="n">Q${n + 1}${q.exam ? " · " + esc(String(q.exam).toUpperCase()) : ""}</div>
      <div class="q" style="font-size:17px;white-space:pre-wrap">${promptHtml(words)}${gateLabel(q)}</div>
      ${q.diagram_svg ? `<div class="diagram">${q.diagram_svg}</div>` : q.diagram_url ? `<div class="diagram"><img src="${esc(q.diagram_url)}" alt="the picture for this question"></div>` : ""}
      ${Array.isArray(q.options) && q.options.length ? `<div class="optRow">${q.options.map((o) =>
        `<button type="button" class="mini opt" data-fill="${esc(o)}">${esc(o)}</button>`).join("")}</div>` : ""}
      <input data-chapter="${q.chapter}" data-idx="${q.idx}" placeholder="Your answer" autocomplete="off">
    </div>`);
  wireTestOptions();
  clearInterval(T.timer);
  const tick = () => {
    const m = Math.floor(T.left / 60), sec = T.left % 60;
    $("clock").textContent = `${m}:${String(sec).padStart(2, "0")}`;
    if (T.left <= 0) { clearInterval(T.timer); submitTest(); }
    T.left--;
  };
  tick(); T.timer = setInterval(tick, 1000);
}

/* the paper he walked away from, if there is one */
async function resumePaper() {
  const { data } = await sb.rpc("open_paper");
  if (!data || !(data.items ?? []).length) { await closeEmptyPaper(); return; }
  T.id = data.exam_id;
  const spent = Math.floor((Date.now() - new Date(data.started_at).getTime()) / 1000);
  const total = (data.minutes || 60) * 60;
  T.left = Math.max(60, total - spent);          // never less than a minute to finish

  show("exam");
  $("examKind").textContent = data.kind === "placement" ? "Placement check" : data.kind === "quiz" ? "Chapter quiz" : "Test";
  $("examName").textContent = testName();
  $("examWhere").textContent = `${data.items.length} question${data.items.length === 1 ? "" : "s"} · you stopped partway, this is where you left off`;
  // the same paper as he left it: passages once, options to tap, pictures, and the answers he had already written
  $("examList").innerHTML = paperListHtml(data.items, (q, n, words) => `
    <div class="qcard" style="border-width:1px;border-color:var(--line)">
      <div class="n">Q${n + 1}${q.exam ? " · " + esc(String(q.exam).toUpperCase()) : ""}</div>
      <div class="q" style="font-size:17px;white-space:pre-wrap">${promptHtml(words)}${gateLabel(q)}</div>
      ${q.diagram_svg ? `<div class="diagram">${q.diagram_svg}</div>` : q.diagram_url ? `<div class="diagram"><img src="${esc(q.diagram_url)}" alt="the picture for this question"></div>` : ""}
      ${Array.isArray(q.options) && q.options.length ? `<div class="optRow">${q.options.map((o) =>
        `<button type="button" class="mini opt" data-fill="${esc(o)}">${esc(o)}</button>`).join("")}</div>` : ""}
      <input data-chapter="${q.chapter}" data-idx="${q.idx}" placeholder="Your answer" autocomplete="off" value="${esc(q.given ?? "")}">
    </div>`);
  wireTestOptions();
  clearInterval(T.timer);
  const tick = () => {
    const m = Math.floor(T.left / 60), sec = T.left % 60;
    $("clock").textContent = `${m}:${String(sec).padStart(2, "0")}`;
    if (T.left <= 0) { clearInterval(T.timer); submitTest(); }
    T.left--;
  };
  tick(); T.timer = setInterval(tick, 1000);
}

/* an empty paper is not worth resuming: close it quietly */
async function closeEmptyPaper() {
  try { await sb.rpc("abandon_paper"); } catch (_) {}
}

async function startTest(chapter, minutes) {
  const isQuiz = !!chapter;
  const { data, error } = await sb.rpc("start_exam", isQuiz
    ? { p_kind: "quiz", p_chapters: [chapter], p_count: 5, p_minutes: 20, p_pass: 80 }
    : { p_kind: "mock", p_chapters: null, p_count: 30, p_minutes: 60, p_pass: 70 });
  if (error) { alert(error.message); return; }
  T.id = data.exam_id; T.left = (data.minutes || 20) * 60;
  show("exam");
  $("examKind").textContent = isQuiz ? "Chapter quiz" : "Test";
  $("examName").textContent = isQuiz ? "Topic quiz" : testName();
  $("examWhere").textContent = isQuiz ? `${data.items.length} questions`
    : `${data.items.length} questions · 135 marks`;
  $("examList").innerHTML = data.items.map((q, n) => `
    <div class="qcard" style="border-width:1px;border-color:var(--line)">
      <div class="n">Q${n + 1}</div>
      <div class="q" style="font-size:17px;white-space:pre-wrap">${promptHtml(q.prompt)}</div>
      <input data-chapter="${q.chapter}" data-idx="${q.idx}" placeholder="Your answer" autocomplete="off">
    </div>`).join("");
  clearInterval(T.timer);
  const tick = () => {
    const m = Math.floor(T.left / 60), sec = T.left % 60;
    $("clock").textContent = `${m}:${String(sec).padStart(2, "0")}`;
    if (T.left <= 0) { clearInterval(T.timer); submitTest(); }
    T.left--;
  };
  tick(); T.timer = setInterval(tick, 1000);
}

function currentChapter() {
  const r = (S.plan ?? []).find((x) => x.chapter);
  return r ? r.chapter : (S.chapter || 1);
}
function startQuiz() { startTest(currentChapter(), 20); }

async function submitTest() {
  clearInterval(T.timer);
  $("subBtn").disabled = true; $("examErr").textContent = "Marking…";
  for (const el of [...document.querySelectorAll("#examList input")]) {
    if (!el.value.trim()) continue;
    await sb.rpc("submit_answer", {
      p_chapter: Number(el.dataset.chapter), p_idx: Number(el.dataset.idx),
      p_answer: el.value.trim(), p_hints: 0, p_working: false,
      p_mode: "mock", p_seconds: null, p_exam_id: T.id,
    });
  }
  const { data, error } = await sb.rpc("finish_exam", { p_exam_id: T.id });
  $("subBtn").disabled = false;
  if (error || !data) { $("examErr").textContent = error?.message ?? "The paper could not be marked just now — your answers are kept. Try Submit again."; return; }
  $("examErr").textContent = "";
  show("results");
  paintNextPart();
  $("resScore").textContent = `${data.score} / ${data.total}`;
  $("resPct").textContent = `${data.pct}%` + (data.answered != null && data.answered < data.total ? ` · ${data.total - data.answered} not done` : "") +
    (data.check_id ? "" : ` · ${data.passed ? "passed" : "not passed yet"}`);
  paintPaperResult(data).catch((e) => console.warn("result card:", e));
  $("resItems").innerHTML = (data.items ?? []).map((it, n) => {
    const mark = it.ok === true ? `<span class="pill ok">right</span>` : it.ok === false
      ? `<span class="pill red">wrong</span>` : `<span class="pill grey">to mark</span>`;
    return `<tr><td style="width:44px">Q${n + 1}</td><td>${mark}
      <div class="sub">he wrote: ${esc(it.answer_given ?? "—")}</div>
      <div class="sub">${esc(it.method ?? "")}</div></td></tr>`;
  }).join("");
  loadContext();
}

/* 208: a finished practice paper is a report card like his own papers — the colour table (and for a parent the right
   answer and why), then the next step: harder after a strong paper, the same level, or practice first */
const NEXT_STEP = {
  harder: { line: "A strong paper. The next one is a step harder.", btn: "Next paper — a step harder →" },
  same: { line: "Good work. First go through the ones that slipped with Ananya, then another paper at this level.", btn: "Another paper at this level →" },
  practice: { line: "This part needs more practice first. Ananya takes you through the ones that slipped, then practice on those kinds — then another paper.", btn: "" },
};
async function paintPaperResult(r) {
  const card = $("resCard"), next = $("resNext"), list = $("resItems")?.closest(".card");
  if (!card || !next) return;
  card.innerHTML = ""; next.innerHTML = "";
  card.classList.toggle("hidden", !r.check_id); next.classList.toggle("hidden", !r.check_id);
  // one way back to Ananya on this page: "Go through it with Ananya" replaces the plain "Back to Ananya" (audit 23 Dec)
  const back = document.querySelector('#results .backAnanya');
  if (back) back.classList.toggle("hidden", !!r.check_id);
  if (!r.check_id) { if (list) list.classList.remove("hidden"); return; }
  if (list) list.classList.add("hidden");
  const { data } = await sb.rpc("paper_check_view");
  const pc = (data ?? []).find((x) => String(x.id) === String(r.check_id));
  card.innerHTML = pc ? paperCardHtml(pc, S.isParent && !S.preview) : "";
  const step = NEXT_STEP[r.next] ?? NEXT_STEP.same;
  next.innerHTML = `<div class="k">What comes next</div><div class="sub" style="margin:6px 0 10px">${esc(step.line)}</div><div class="bar">` +
    `<button class="go" data-action="paperReview">Go through it with ${COACH} →</button>` +
    (step.btn && S.lastPart ? `<button class="ghost" data-action="paperAgain">${esc(step.btn)}</button>` : "") + `</div>`;
}
/* he goes through the paper with Ananya: her facts already hold it as his newest paper (rule 28) */
function paperReview() {
  show("session");
  const box = $("say");
  if (!box) return;
  box.value = "I just finished my practice paper — let's go through it.";
  return sendMe();
}
function paperAgain() {
  const l = S.lastPart;
  if (!l) return;
  S.paperQueue = null;
  return startPart(l.fam, l.i);
}

/* ---------------------------------------------------------------- util -- */
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}

/* ten minutes of nothing and it locks itself — but only when "keep me signed in" is off.
   (It used to sign everyone out after ten minutes, whatever the box said.) */
let idleTimer = null;
function resetIdle() {
  clearTimeout(idleTimer);
  if (localStorage.getItem(REMEMBER_KEY) !== "0") return;
  idleTimer = setTimeout(async () => {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return;
    await sb.auth.signOut();
    location.reload();
  }, 10 * 60 * 1000);
}
["click", "keydown", "touchstart", "scroll"].forEach((e) =>
  document.addEventListener(e, resetIdle, { passive: true }));
resetIdle();

/* if "keep me signed in" was off, drop the session when the app closes */
if (localStorage.getItem(REMEMBER_KEY) === "0") {
  addEventListener("pagehide", () => { try { sb.auth.signOut(); } catch (_) {} });
}

paintArt();
if ($("ver")) $("ver").textContent = "v" + APP_VERSION;
if ($("helpVer")) $("helpVer").textContent = "Version " + APP_VERSION;
$("remember").checked = remember;
try {
  const last = localStorage.getItem(LAST_KEY);
  if (last && $("email")) {
    $("email").value = last;      // whatever worked last time, whole
    setTimeout(() => $("pw")?.focus(), 300);
  }
} catch (_) {}
paintMic();
paintDiag();
let booted = false;
sb.auth.onAuthStateChange((event, session) => {
  if (event === "SIGNED_OUT") { location.reload(); return; }
  if (event === "TOKEN_REFRESHED" || event === "USER_UPDATED" || event === "MFA_CHALLENGE_VERIFIED") return;
  if (booted) return;                       // already inside: never re-navigate
  booted = true;
  start();
});

/* start once, after the stored session has been read */
(async () => {
  const { data } = await sb.auth.getSession();
  booted = true;
  if (data?.session) start();
  else { show("signin"); }
})();
/* No service worker: it kept serving yesterday's page after a fix went out.
   Anything an older copy left behind is cleaned up on the way in. */
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.getRegistrations()
    .then((regs) => Promise.all(regs.map((r) => r.unregister())))
    .then(() => (window.caches ? caches.keys() : []))
    .then((keys) => Promise.all((keys ?? []).map((k) => caches.delete(k))))
    .catch(() => {});
}


/* the action table: name -> what happens. Arguments come from data-a0, data-a1, … */
const CALL = (el, fn) => {
  const args = [];
  for (let i = 0; el.dataset[`a${i}`] !== undefined; i++) {
    const v = el.dataset[`a${i}`];
    args.push(v === "1" && el.dataset[`a${i}`] === "1" && /^(true|false)$/i.test(v) ? true : v);
  }
  return fn(...args, el);
};

registerActions({
  openNeedPaper: async (el) => {
    const box = $("pPapersDone");
    if (!box) return;
    if (box.style.display === "none") await paintPapersDone(box);
    box.querySelectorAll("details.paperDone").forEach((d) => { if (d.dataset.id === String(el.dataset.a0)) { d.open = true; d.scrollIntoView({ behavior: "smooth", block: "start" }); } });
  },
  openNeedUploads: async () => {
    await openBank();
    const f = $("papersDetails"); if (f) { f.open = true; f.scrollIntoView({ behavior: "smooth", block: "start" }); }
  },
  openReview: async () => {
    await openBank();
    const f = $("reviewFold"); if (f) { f.open = true; f.scrollIntoView({ behavior: "smooth", block: "start" }); }
  },
  walletRefilled: async () => {
    await sb.rpc("clear_credits_flag");
    const el = $("walletBanner");
    if (el) el.className = "hidden";
    paintWalletBanner();
  },
  wipeHistory: async () => {
    const v = $("wipeFrom")?.value ?? "all";
    const days = v === "all" ? null : Number(v);
    const from = days ? new Date(Date.now() - days * 86400000).toISOString().slice(0, 10) : null;
    // a permanent delete is asked once more, in words (audit 23 Dec: the button deleted at the first tap)
    if (!confirm(`Delete ${days ? `the last ${days} days of` : "all of"} his answers, scores and sessions for good? The questions stay. This cannot be undone.`)) return;
    const msg = $("resetMsg");
    if (msg) msg.textContent = "Wiping…";
    const { data, error } = await sb.rpc("wipe_history", { p_from: from });
    if (msg) msg.textContent = error
      ? "Could not wipe: " + error.message
      : `Wiped ${data?.attempts ?? 0} answers, ${data?.sessions ?? 0} sessions and ${data?.mocks ?? 0} tests` +
        (from ? ` from ${from} onward.` : " — his record is empty.");
    // solved and pending both change, so the pipeline is re-read, not assumed
    await loadSync();
    await loadParent();
    if (!$("help").classList.contains("hidden")) await loadTraining();
  },

  wipeQuestions: async () => {
    const exam = $("wipeExam")?.value || null;
    const origin = $("wipeOrigin")?.value || null;
    const examName = exam ? ($("wipeExam")?.selectedOptions?.[0]?.textContent ?? exam) : "every exam";
    if (!confirm(`Delete the questions ${origin === "auto" ? "Ananya wrote" : origin === "upload" ? "from your files" : "(written and from files)"} for ${examName} for good? This cannot be undone.`)) return;
    const msg = $("resetMsg");
    if (msg) msg.textContent = "Deleting…";
    const { data, error } = await sb.rpc("wipe_questions", { p_exam: exam, p_origin: origin });
    if (msg) msg.textContent = error
      ? "Could not delete: " + error.message
      : `Deleted ${data?.deleted ?? 0} question${(data?.deleted ?? 0) === 1 ? "" : "s"}` +
        `${exam ? ` from ${examName}` : " from every exam"}${origin ? ` (${origin === "auto" ? "written by her" : "from your files"})` : ""}.`;
    loadSync(); loadTraining();
  },
  dismissScanBanner: () => { const el = $("scanBanner"); if (el) el.className = "hidden"; },
  saveLimits: async () => {
    await sb.rpc("set_usage_limits", {
      p_calls: Number($("capCalls")?.value ?? 400),
      p_spend: Number($("capSpend")?.value ?? 20),
      p_alert_pct: Number($("capPct")?.value ?? 80),
      p_alert_below: Number($("capBelow")?.value ?? 10),
    });
    loadTraining();
  },
  saveBalance: async () => {
    const raw = String($("balIn")?.value ?? "").trim();
    const v = Number(raw);
    const say = (t) => { const m = $("balMsg"); if (m) m.textContent = t; };
    if (!raw || !Number.isFinite(v) || v < 0) { say("Type the balance Sarvam shows, in rupees."); return; }
    const { error } = await sb.rpc("set_model_balance", { p_inr: v });
    if (error) { say("Not saved: " + error.message); return; }
    // a topped-up wallet means the "no credit" flag is stale: clear it and try again now
    try { await sb.rpc("clear_credits_flag"); } catch (_) {}
    $("dateBanner") && ($("dateBanner").className = "hidden");
    await loadTraining();
    const m = $("balMsg"); if (m) m.textContent = "Saved.";
    paintWalletBanner();
  },
  dismissJobBanner: () => { const el = $("dateBanner"); if (el) el.className = "hidden"; },
  addFromChat: (el) => addFromChat(el),
  addTrainingSource: (el) => addTrainingSource(el),
  advance: (el) => advance(el),
  askForEarlyMock: (el) => askForEarlyMock(el),
  backToCoach: (el) => backToCoach(el),
  beginNow: (el) => beginNow(el),
  check: (el) => check(el),
  closeUpload: (el) => closeUpload(el),
  dismissDateBanner: (el) => dismissDateBanner(el),
  editDate: (el) => editDate(el),
  endSession: (el) => endSession(el),
  findSources: (el) => findSources(el),
  forgotPassword: (el) => forgotPassword(el),
  freshCopy: (el) => freshCopy(el),
  goHome: (el) => goHome(el),
  goLanding: (el) => {
    if (S.isParent && !S.preview) { S.preview = true; return goLanding(el); }   // "Go to his screen": a read-only preview
    return goLanding(el);
  },
  exitPreview: () => { S.preview = false; if ($("previewMsg")) $("previewMsg").textContent = ""; return goParent(); },
  goParent: (el) => goParent(el),
  leavePaper: (el) => leavePaper(el),
  openDash: (el) => openDash(el),
  openFormula: (el) => openFormula(el),
  boardAdd: () => boardAdd(),
  quickSay: (el) => quickSay(el),
  startNow: () => startNow(),
  startNotYet: () => startNotYet(),
  writingPhoto: () => writingPhoto(),
  boardRemove: (el) => boardRemove(el),
  printBoard: () => printBoard(),
  openHelp: (el) => openHelp(el),
  openJournal: (el) => openJournal(el),
  openParentChat: (el) => openParentChat(el),
  openBank: () => openBank(),
  uploadPaper: () => uploadPaper(),
  readAgain: async (el) => {
    const { error } = await sb.functions.invoke("read-paper", { body: { paper_id: Number(el.dataset.a0) } });
    if (error) throw error;
    loadPapersToRead();
  },
  openSettings: () => openSettings(),
  openTimetable: (el) => openTimetable(el),
  openUpload: (el) => openUpload(el),
  padDone: (el) => padDone(el),
  parentDictate: (el) => parentDictate(el),
  parentWeekly: (el) => parentWeekly(el),
  returnToSession: (el) => returnToSession(el),
  runCoachPlan: (el) => runCoachPlan(el),
  beginPlanned: () => beginPlanned(),
  saveChildPassword: (el) => saveChildPassword(el),
  saveNewPassword: (el) => saveNewPassword(el),
  savePassword: (el) => savePassword(el),
  sendMe: (el) => sendMe(el),
  sendParent: (el) => sendParent(el),
  signIn: (el) => signIn(el),
  signOut: (el) => signOut(el),
  solveBlanks: (el) => solveBlanks(el),
  startMock: (el) => startMock(el),
  startPlacement: (el) => startPlacement(el),
  startQuiz: (el) => startQuiz(el),
  submitTest: (el) => submitTest(el),
  takePhoto: (el) => takePhoto(el),
  testMic: (el) => testMic(el),
  toggleMic: (el) => toggleMic(el),

  useSystemKeyboard: (el) => useSystemKeyboard(el),

  writeMoreQuestions: (el) => writeMoreQuestions(el),

  pickFile: () => openUpload(),

  uploadStaged: () => uploadPaper(),
  toggleOpen: (el) => {
    const box = el.closest(".ex") ?? el;
    box.classList.toggle("open");
    const hint = box.querySelector(".sub");
    if (hint) hint.textContent = box.classList.contains("open") ? "tap to hide the method" : "tap to see the method";
  },
  padShift: (el) => { padShift = !padShift; paintPad(); },
  padSwitch: (el) => { padKind = el.dataset.a0 === "text" ? "text" : "num"; $("padWho").textContent = padKind === "num" ? "Numbers and maths signs" : "Letters"; paintPad(); },
  padClear: () => padClear(),
  toggleNext: () => toggleNext(),
  openScribble: (el) => openScribble(el.dataset.target ?? "ans"),
  scribbleUndo: () => { SCR.strokes.pop(); drawScribble(); },
  scribbleClear: () => { SCR.strokes = []; drawScribble(); $("scribbleSaid").textContent = ""; },
  scribbleCancel: () => closeScribble(),
  scribbleUse: () => scribbleUse(),
  scribbleDrawing: () => scribbleDrawing(),
  clearField: (el) => clearField(el.dataset.target ?? "say"),
  wipe: (el) => wipe(el.dataset.arg ?? "all"),
  // the answer box opens its own keyboard (data-self); a separate button opens the one it names (data-target)
  openPad: (el) => el.dataset.self
    ? openPad(el, el.dataset.a1 ?? el.dataset.mode ?? "num")
    : openPad(document.getElementById(el.dataset.target ?? "say"), el.dataset.mode ?? "text"),
  S,
  toggleTrainingSource: (el) => toggleTrainingSource(el.dataset.id, el.dataset.on !== "1"),
  removeAlertTo: (el) => removeAlertTo(el.dataset.mail),
  pickOption: (el) => pickOption(el),
  revealExample: (el) => revealExample(el),
  startSolo: (el) => startSolo(el.dataset.a0 ? Number(el.dataset.a0) : S.chapter),
  openTrack: (el) => openTrack(el.dataset.a0 ?? S.track),
  startChapter: (el) => startChapter(Number(el.dataset.a0)),
  retryReading: (el) => retryReading(Number(el.dataset.a0), el.dataset.a1 === "1"),
  dismissNote: (el) => dismissNote(Number(el.dataset.a0)),
  deletePaper: (el) => deletePaper(Number(el.dataset.a0)),
  openChapter: (el) => openChapter(Number(el.dataset.a0)),
  padKey: (el) => padKey(el.dataset.a0),

  toggleFileStatus: (el) => {
    // remember which files are open, so the four-second refresh cannot close them
    S.openStatus = S.openStatus ?? new Set();
    const id = el.dataset.a0;
    if (S.openStatus.has(id)) S.openStatus.delete(id); else S.openStatus.add(id);
  },

  openTab: (el) => openTab(el.dataset.a0, el.dataset.a1, el.dataset.a2, el.dataset.a3),
  backToTopics: () => backToTopics(),
  startQuestion: (el) => startChapter(el.dataset.a0, el.dataset.a1),
  pageCrop,

  keepOutOfTurn: async () => {
    const words = ($("keepWords")?.value ?? "").trim();
    if (!words) return;
    await sb.rpc("note_difficulty", { p_words: words, p_exam: S.ctx?.plan?.exam ?? null, p_who: "child" });
    if ($("keepWords")) $("keepWords").value = "";
    alert("Kept. It will come back as practice.");
  },

  skipChapter: async (el) => {
    const asked = Number(el.dataset.a0);
    S.skips = (S.skips ?? 0) + 1;

    // two alternatives, and only two: after that she decides and starts
    if (S.skips > 2) {
      const note = `He has skipped ${S.skips} chapters in a row. Do not offer another choice: pick the chapter that best
        fits what he told you today, say why in one line, and start it.`;
      const reply = await callCoach({ mode: "reply", note });
      if (reply) bubble("coach", reply, false);
      const plan = S.ctx?.plan ?? null;
      if (plan?.chapter) await startChapter(plan.chapter);
      S.skips = 0;
      return;
    }

    const { data } = await sb.rpc("chapter_alternatives", { p_exclude: asked, p_count: 2 });
    const alts = data ?? [];
    if (!alts.length) {
      const note = `There is no other chapter with questions left. Say so in one line and tell him what to do instead.`;
      const reply = await callCoach({ mode: "reply", note });
      if (reply) bubble("coach", reply, false);
      return;
    }
    bubble("coach", `Not that one. Two others: ${alts.map((a) => a.title).join(", ")}. Or I choose.`, false);
    const box = $("actionBar");
    if (box) {
      box.innerHTML = alts.map((a) => `<button class="go small" data-action="startChapter" data-a0="${a.n}">
        ${esc(String(a.title).split(" · ").pop())} →</button>`).join("") +
        `<button class="ghost small" data-action="startChapter" data-a0="${alts[0].n}">You choose</button>`;
    }
  },

  noteDifficulty: async () => {
    const words = ($("hardWords")?.value ?? "").trim();
    const exam = $("hardExam")?.value || null;
    if (!words) { alert("Say what kind of question is hard first."); return; }
    const { data, error } = await sb.rpc("note_difficulty",
      { p_words: words, p_exam: exam, p_who: S.isParent ? "parent" : "child" });
    if (error) { alert("Could not tell her: " + error.message); return; }
    if ($("hardWords")) $("hardWords").value = "";
    await renderHard();
    // and it goes into the chat, so the teaching starts in the same breath
    const note = `He says this is hard: "${words}".${exam ? ` It is for ${exam}.` : " The exam is not named — ask which one before you file it."}
      Teach it now in two or three lines with one worked example.`;
    const reply = await callCoach({ mode: "reply", note });
    if (reply) bubble("coach", reply, false);
  },

  fixAmbiguous: async (el) => {
    // 24 Dec: this only flagged the question and nothing visible happened. Now she rewrites it, it is solved and
    // reviewed again, and the row shows the new question — or why it could not be fixed.
    const chapter = Number(el.dataset.a0), idx = Number(el.dataset.a1);
    const row = el.closest(".reviewRow"), msg = row?.querySelector(".reviewMsg");
    row?.querySelectorAll("button").forEach((b) => { b.disabled = true; });
    if (msg) msg.textContent = "Ananya is rewriting it, then it is solved and checked again — about a minute…";
    const { data, error } = await sb.functions.invoke("make-questions", { body: { fix: { chapter, idx } } });
    row?.querySelectorAll("button").forEach((b) => { b.disabled = false; });
    if (data?.fixed) {
      row.innerHTML = `<div class="sub" style="color:var(--good);font-weight:600">Rewritten and checked — it is ready for him now:</div>
        <div style="font-size:15px;line-height:1.5;margin-top:6px;white-space:pre-wrap">${promptHtml(data.prompt)}</div>
        ${Array.isArray(data.options) ? `<div class="sub" style="margin-top:4px">${data.options.map((o) => esc(String(o))).join(" · ")}</div>` : ""}
        <div class="sub" style="margin-top:4px">Answer: <b>${esc(String(data.answer))}</b>${data.figure ? " · a figure was drawn and checked" : ""}</div>`;
      paintNeedsYou($("pNeeds"));
      return;
    }
    if (msg) msg.textContent = `Not fixed: ${data?.why ?? error?.message ?? "Ananya did not answer"}`;
  },
  editAmbiguous: (el) => {
    // a parent corrects it herself: the words, the options (one per line), the answer, and a picture if it needs one
    const r = S.reviewRows?.[`${el.dataset.a0}:${el.dataset.a1}`]; const row = el.closest(".reviewRow");
    const box = row?.querySelector(".reviewEdit"); if (!r || !box) return;
    box.innerHTML = `<div class="editForm" style="display:grid;gap:8px;margin-top:10px;padding:12px;border:1px solid var(--line);border-radius:12px">
      <label class="k">The question</label><textarea class="edQ" rows="4" style="font:inherit;padding:8px;border:1px solid var(--line);border-radius:10px">${esc(r.prompt)}</textarea>
      <label class="k">Options <span style="text-transform:none;font-weight:400">(one per line — leave empty if he writes the answer)</span></label>
      <textarea class="edO" rows="4" style="font:inherit;padding:8px;border:1px solid var(--line);border-radius:10px">${esc((r.options ?? []).join("\n"))}</textarea>
      <label class="k">The answer</label><input class="edA" value="${esc(r.answer_key ?? "")}" style="font:inherit;padding:8px;border:1px solid var(--line);border-radius:10px">
      <label class="k">A picture <span style="text-transform:none;font-weight:400">(optional — a photo or drawing of what he needs to see)</span></label>
      <input type="file" class="edP" accept="image/*">
      <div class="bar" style="gap:8px"><button class="go small" data-action="saveEditAmbiguous" data-a0="${r.chapter}" data-a1="${r.idx}">Save — use it</button>
        <button class="ghost small" data-action="cancelEditAmbiguous">Cancel</button></div>
      <div class="err edErr"></div></div>`;
  },
  cancelEditAmbiguous: (el) => { const b = el.closest(".reviewEdit"); if (b) b.innerHTML = ""; },
  saveEditAmbiguous: async (el) => {
    const chapter = Number(el.dataset.a0), idx = Number(el.dataset.a1);
    const f = el.closest(".editForm"), err = f.querySelector(".edErr");
    const opts = f.querySelector(".edO").value.split("\n").map((x) => x.trim()).filter(Boolean);
    el.disabled = true; err.textContent = "Saving…";
    let picture = null;
    const file = f.querySelector(".edP").files?.[0];
    if (file) {
      const { data: owner } = await sb.rpc("my_student_id");
      const path = `${owner}/fig-${chapter}-${idx}-${Date.now()}.${(file.name.split(".").pop() || "jpg").toLowerCase()}`;
      const up = await sb.storage.from("papers").upload(path, file, { upsert: true, contentType: file.type || "image/jpeg" });
      if (up.error) { el.disabled = false; err.textContent = "The picture could not be saved: " + up.error.message; return; }
      picture = sb.storage.from("papers").getPublicUrl(path).data?.publicUrl ?? null;
    }
    const { error } = await sb.rpc("parent_edit_question", { p_chapter: chapter, p_idx: idx, p_prompt: f.querySelector(".edQ").value,
      p_options: opts.length >= 2 ? opts : null, p_answer: f.querySelector(".edA").value, p_picture: picture });
    el.disabled = false;
    if (error) { err.textContent = error.message; return; }
    const row = el.closest(".reviewRow");
    if (row) row.innerHTML = `<div class="sub" style="color:var(--good);font-weight:600">Saved — your corrected question is ready for him.</div>`;
    paintNeedsYou($("pNeeds"));
  },

  openPExams: () => openPExams(),
  roughWrote: () => { const q = S.script?.[S.si]?.data; if (q) { S.workingFor = S.workingFor ?? {}; S.workingFor[`${q.chapter}/${q.idx}`] = true; } return check(); },
  roughSkip: () => check(),
  startWarmup: () => startWarmup(),
  parentAttach: () => parentAttach(),
  sayTap: () => sayTap(),
  answerMic: () => answerMic(),
  planTalk: (el) => planTalk(el.dataset.a0, el.dataset.a1),
  reportOpen: () => reportOpen(),
  reportSend: (el) => reportSend(el.dataset.a0),
  warmupCheck: () => warmupCheck(),
  warmupReveal: () => warmupReveal(),
  warmupSelf: (el) => warmupSelf(el),
  warmupNext: () => warmupNext(),
  showParts: (el) => showParts(el),
  startPart: (el) => { S.paperQueue = null; return startPart(el.dataset.a0, el.dataset.a1); },
  wholePaper: (el) => wholePaper(el.dataset.a0),
  nextPart: () => nextPart(),
  paperReview: () => paperReview(),
  paperAgain: () => paperAgain(),
  handInWriting: (el) => handInWriting(el),
  writeAgain: () => openWriting(S.writing?.chapter ? [S.writing.chapter] : null, S.writing?.minutes, S.writing?.fam),
  editExamDate: (el) => editExamDate(el),
  saveDate: (el) => saveDate(el),
  cancelDate: () => renderPExams(),
  practiseExam: (el) => { S.track = el.dataset.a0; S.planAction = null; return startSession(); },
  startRound: async (el) => {
    const fam = $("roundExam")?.value || null;
    const name = fam ? ($("roundExam").selectedOptions[0]?.textContent ?? fam) : "every exam";
    if (!confirm(`Start a new round for ${name}?\n\nHis progress counts again from today. Nothing is deleted, and you can undo it for 7 days.`)) return;
    el.disabled = true;
    const { error } = await sb.rpc("start_round", { p_family: fam });
    el.disabled = false;
    $("roundMsg").textContent = error ? "Could not start it: " + error.message : `A new round for ${name} has started.`;
    await loadBoard();
    await renderRounds();
  },
  undoRound: async (el) => {
    if (!confirm("Undo this round? His progress goes back to counting from before it.")) return;
    el.disabled = true;
    const { error } = await sb.rpc("undo_round", { p_id: Number(el.dataset.a0) });
    $("roundMsg").textContent = error ? "Could not undo it: " + error.message : "Undone.";
    await loadBoard();
    await renderRounds();
  },
  saveExamDate: async (el) => {
    const v = el.parentElement?.querySelector("input[type=date]")?.value;
    if (!v) { alert("Pick a date first."); return; }
    el.disabled = true;
    const { error } = await sb.rpc("set_exam_date", { p_exam: el.dataset.a0, p_on: v, p_confirmed: true });
    if (error) { el.disabled = false; alert("Could not save the date: " + error.message); return; }
    await renderPExams();
  },
  toggleHard: () => {
    const w = $("hardWrap"); if (!w) return;
    const open = w.style.display === "none";
    w.style.display = open ? "" : "none";
    $("hardBtn")?.classList.toggle("on", open);
    if (open) { renderHard(); loadTough(); }
  },
  openParentHelp: () => openParentHelp(),
  runScan: async (el) => {
    el.disabled = true; el.textContent = "Running…";
    const { error } = el.dataset.a0 === "formats"
      ? await sb.functions.invoke("learn-exams", { body: {} })
      : await sb.functions.invoke("train-coach", { body: { mode: "fetch" } });
    el.textContent = error ? "Could not run" : "Done";
    await renderScans();
  },
  checkExamSites: async (el) => {
    const msg = $("formatsMsg");
    el.disabled = true; if (msg) msg.textContent = "Reading the official sites…";
    try {
      const { data, error } = await sb.functions.invoke("learn-exams", { body: {} });
      if (error) throw error;
      const found = (data?.report ?? []).reduce((n, r) => n + (r.changes ?? 0), 0);
      S.sitesNote = found ? `${found} change${found === 1 ? "" : "s"} found — open the exam marked below.` : "Checked. Nothing has changed.";
    } catch (e) { S.sitesNote = "Could not check: " + (e?.message ?? e); }
    el.disabled = false;
    await renderPExams();
    paintWalletBanner();
  },
  decideFormat: async (el) => {
    el.disabled = true;
    S.openPExam = [el.dataset.a0];
    const { error } = await sb.rpc("exam_profile_decide", { p_family: el.dataset.a0, p_use: el.dataset.a1 === "yes" });
    if (error) { el.disabled = false; alert("Could not save that: " + error.message); return; }
    await renderPExams();
    paintWalletBanner();
  },
  openFormats: async () => {
    await openPExams();
    const f = document.querySelector("details[data-fmt][open]");
    if (f) f.scrollIntoView({ behavior: "smooth", block: "start" });
  },
  approveAmbiguous: async (el) => {
    const chapter = Number(el.dataset.a0), idx = Number(el.dataset.a1);
    el.disabled = true;
    const { error } = await sb.rpc("approve_question", { p_chapter: chapter, p_idx: idx });
    if (error) { el.disabled = false; alert("Could not approve it: " + error.message); return; }
    el.closest(".reviewRow")?.remove();
    paintWalletBanner();
  },
  dropAmbiguous: async (el) => {
    const chapter = Number(el.dataset.a0), idx = Number(el.dataset.a1);
    if (!confirm("Drop this question for good? It will not come back.")) return;
    const { error } = await sb.rpc("drop_question", { p_chapter: chapter, p_idx: idx });
    if (error) { alert("Could not drop it: " + error.message); return; }
    el.closest(".reviewRow")?.remove();
    paintWalletBanner();
    loadSync(); loadTraining();
  },

  skipProvisional: async (el) => {
    const chapter = Number(el.dataset.a0), idx = Number(el.dataset.a1);
    // remember it, so she knows he passed over it rather than failed it
    try { await sb.rpc("log_skip", { p_chapter: chapter, p_idx: idx }); }
    catch (e) { console.error("skip log failed", e); }

    // a verified question first; otherwise carry on with what is there
    const { data: better } = await sb.rpc("next_verified", { p_chapter: chapter, p_exclude_idx: idx });
    if (Array.isArray(better) && better.length) {
      S.script.splice(S.si + 1, 0, { type: "question", data: better[0] });
    }
    S.si += 1;
    saveSession();
    nextStep();
  },
});

window.__state = S;           // read-only view for the tests
window.goLanding = goLanding;  // so a test can prove a parent never reaches it

let api = {};
try {
api = {
  signIn, signOut, goLanding, openTrack, openChapter, startSession, check, advance, nextStep, drawFigure, revealExample, sendMe, endSession, uploadWorking,
  startQuiz, submitTest,
  goParent, goHome, openUpload, closeUpload, submitUpload, openParentChat, sendParent, parentWeekly, resetProgress, paintJobBanner,
  askCoachWhatNow, runCoachPlan, planTalk, reportOpen, reportSend, handleParentFile, toggleOtherSubject, scanContent, applyContent, forgotPassword, saveNewPassword,
  openTrack, startMock, runExam, beginWork, startSolo, openDash,
  readPaper, extractOne, updateDest, buildScript, toggleMic, askDoubt, handlePhoto,
  openJournal, openFormula, boardAdd, boardRemove, printBoard, writingPhoto, readWritingPhoto, openPad, padKey, padDone, closePad, useSystemKeyboard, paintPad, buildTracks, fileToBase64, loadParent, paintTopProgress, checkRunningJob, needsFigure, openPaper, pickOption, uploadAndRead, dismissNote, paintNote, paintOptions, testMic, freshCopy, paintDiag, growSay, stickBottom, bubble, checkReset, startPlacement, solveBlanks, paintActions, rich, startChapter, backToCoach, startThinking, resumeSession, returnToSession, backButton, leavePaper, createChild, deleteChild, removeParent, retryReading, preparePages, generateFor, printQuestions, startDeleteAccount, loadParents, saveOriginal, stageFiles, openHelp, openTimetable, toneForCount, paintWalletBanner, gateLabel, check, endSession, readSessionFromServer, autoFigure, startChapter, backToCoach, enqueue, refreshVisible, afterWrite, findSources, autoTrain, trainNow, verifyBank, loadTraining, addTrainingSource, toggleTrainingSource, resumePaper, closeEmptyPaper, beginNow, checkExamDates, loadAlertTo, testAlertEmail, addAlertTo, removeAlertTo, paintDateBanner, dismissDateBanner, loadChat, keepChat, parentDictate, addFromChat, formatCoachHtml, wipe, loadTough, paintExamTag, loadWhatsNew, openTab, tabFacts, loadRequests, writeMoreQuestions, wantsMoreQuestions, quizReady, askForEarlyMock, takePhoto, askPhotoReason, strandMode, strandModeChanged, cutFromPage, beep, uploadAndRead, deletePaper, buildTracks, roadHtml, loadPapersToRead, runServerQueue, editDate, setExamDate, saveName, savePassword, saveChildPassword, loadAccount
};
} catch (e) { console.warn("handler list incomplete:", e.message); }
for (const [k, v] of Object.entries(api)) if (typeof v === "function") window[k] = v;

const _tag = document.getElementById("buildTag");
if (_tag) _tag.textContent = "v" + APP_VERSION;   // the footer copy, when there is one
