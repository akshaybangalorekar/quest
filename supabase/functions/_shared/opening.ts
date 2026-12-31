// _shared/opening.ts — the first message of every NEW SITTING, written by code, not by the model (Pooja, 22 Dec:
// "this behaviour has to be non-negotiable"). A sitting ends after an hour with no message. When he comes back:
//   1. Good morning / afternoon / evening, Atharv! (back the same day: Hello again, Atharv!)
//   2. What we did — "Earlier today …" (same day) or "Yesterday …" or "On Saturday …" — and where we stopped
//   3. What comes now, always in this order:
//        today's warm-up (tables, formulas, conversions) if it is not done today
//        → a new paper he has sent (assessed after the warm-up)
//        → what was left (the paper review / practice round, a half-way set)
//        → today's plan
// Pure function: no database, no clock of its own — tests/qa/opening_test.ts checks every case without any AI.

export type ReviewState = {
  title: string;            // the paper's title
  wrong: number;            // how many he got wrong
  raised: string[];         // wrong questions already gone through ("Question N")
  practised: string[];      // practice questions done ("Practice for Question N")
  toPractise: string[];     // every wrong and blank question
  left: string[];           // wrong questions not yet gone through
  current?: string;         // the one he was on
  lastAt?: string;          // when the review last moved
  checkedAt?: string;       // when the paper was checked
};

export type OpeningFacts = {
  now: Date;                       // the time now
  lastAt: string;                  // the last message of the last sitting
  name?: string;                   // "Atharv"
  warmupDue: boolean;              // today's warm-up not done yet
  review?: ReviewState | null;     // the newest paper and where its review is
  halfway?: string | null;         // a set left half-way: "AAS · Ratio: question 4 of 10"
  lastSet?: { title: string; answered: number; target?: number | null; done?: boolean | null; at?: string } | null;
  planNext?: string | null;        // the next item of today's plan
};

const TZ = "Australia/Melbourne";
const dayKey = (d: Date) => d.toLocaleDateString("en-AU", { timeZone: TZ });
const hourOf = (d: Date) => Number(d.toLocaleString("en-AU", { timeZone: TZ, hour: "numeric", hour12: false })) % 24;

export function partOfDay(now: Date): "morning" | "afternoon" | "evening" {
  const h = hourOf(now);
  return h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
}

/** "Earlier today" / "Yesterday" / "On Saturday" / "On Sat 12 Dec" */
export function whenWord(last: Date, now: Date): string {
  if (dayKey(last) === dayKey(now)) return "Earlier today";
  if (dayKey(last) === dayKey(new Date(now.getTime() - 864e5))) return "Yesterday";
  const days = (now.getTime() - last.getTime()) / 864e5;
  if (days < 7) return "On " + last.toLocaleDateString("en-AU", { timeZone: TZ, weekday: "long" });
  return "On " + last.toLocaleDateString("en-AU", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" });
}

const shortTitle = (t: string) => String(t ?? "").replace(/\.(pdf|html?)$/i, "").replace(/\s*\(\d+\s*Questions?\)\s*/i, " ").replace(/\s+/g, " ").trim();

export function reviewFinished(r?: ReviewState | null): boolean {
  if (!r) return true;
  return r.left.length === 0 && r.toPractise.every((n) => r.practised.includes(n));
}

// 31 Dec (Pooja): he often comes only to ask a doubt. The first words of a sitting are a hello and an open question —
// never an agenda. The day's order (warm-up, a new paper, what was left, the plan) is THE STANDARD PATH, said only when
// he chooses practice: composePracticeStart().
export function composeHello(f: { now: Date; lastAt: string; name?: string }): string {
  const name = f.name || "Atharv";
  // back the same day: no second "Good morning" (23 Dec) — "Hello again"
  return dayKey(new Date(f.lastAt)) === dayKey(f.now) ? `Hello again, ${name}!` : `Good ${partOfDay(f.now)}, ${name}!`;
}
export function composeOpening(f: OpeningFacts): string {
  return `${composeHello(f)} What's up today — a doubt, some practice, or a paper you did?`;
}
export function composePracticeStart(f: OpeningFacts): string {
  const now = f.now, last = new Date(f.lastAt);
  const when = whenWord(last, now);
  const r = f.review ?? null;
  const lastMs = last.getTime();
  // the review moved during the last sitting (within the 6 hours before it ended)
  const reviewMoved = !!(r && r.lastAt && new Date(r.lastAt).getTime() >= lastMs - 6 * 3600e3);
  // a paper checked after the last sitting ended, not yet started: a NEW paper
  const newPaper = !!(r && r.checkedAt && new Date(r.checkedAt).getTime() > lastMs && r.raised.length === 0);
  const title = r ? `your ${shortTitle(r.title)}` : "";

  // 2. what we did, and where we stopped
  let recap = "";
  // the review is told with ITS OWN day (23 Dec: he chatted at 9am, came back at 10am, and heard "Earlier today we went
  // through all the questions you got wrong" — that was yesterday). An unfinished review is always told, however long ago.
  if (r && !newPaper && r.lastAt && (reviewMoved || !reviewFinished(r))) {
    const when = whenWord(new Date(r.lastAt), now);
    if (r.left.length) {
      recap = `${when} we were going through the questions you got wrong on ${title}${r.current ? ` — we got to Question ${r.current}` : ""}.`;
    } else if (!reviewFinished(r)) {
      const p = r.practised.length, n = r.toPractise.length;
      recap = `${when} we went through all the questions you got wrong on ${title}` +
        (p ? `, and you did ${p} of the ${n} practice questions.` : `.`);
    } else {
      recap = `${when} we finished ${title} — every question you got wrong, and the practice round. Well done.`;
    }
  } else if (f.lastSet && f.lastSet.title) {
    const ls = f.lastSet;
    recap = `${when} we worked on ${ls.title}` +
      (ls.target ? ` — you did ${Math.min(ls.answered, ls.target)} of ${ls.target} questions` : ls.answered ? ` — ${ls.answered} questions` : "") +
      (ls.done ? ", all done." : ".");
  } else if (f.halfway) {
    recap = `${when} we stopped half-way through ${f.halfway.replace(/,? left half-way last time$/i, "")}.`;
  } else {
    recap = `${when} was our last chat.`;
  }

  // 3. what comes now — the order never changes
  const thenWhat = newPaper ? `we go through the new paper you sent (${shortTitle(r!.title)}) — what you got wrong first, then practice`
    : r && !reviewFinished(r) ? (r.left.length ? `we carry on with your paper from Question ${r.left[0]}` : `the practice round on your paper`)
    : f.halfway ? `we finish ${f.halfway.replace(/:.*$/, "")}`
    : f.planNext ? `today's plan: ${f.planNext}`
    : "today's plan";
  const paperLine = newPaper ? ` I've got the new paper you sent — ${shortTitle(r!.title)}.` : "";
  const next = f.warmupDue
    ? `${paperLine} Before anything else, today's warm-up: tables, formulas and conversions — about 15 minutes. After that, ${thenWhat}. Ready for the warm-up?`
    : `${paperLine} Let's carry on: ${thenWhat}. Ready?`;

  return `${recap}${next}`.replace(/\s+/g, " ").trim();
}
