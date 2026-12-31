// tests/qa/opening_test.ts — how every new sitting opens, checked without any AI (rule 31, non-negotiable).
// Run: deno run tests/qa/opening_test.ts
import { composeOpening, composeHello, composePracticeStart, whenWord, partOfDay, type OpeningFacts } from "../../supabase/functions/_shared/opening.ts";

let pass = 0, fail = 0;
const check = (name: string, ok: boolean, got = "") => {
  if (ok) pass++; else { fail++; console.log(`FAIL  ${name}\n      ${got}`); }
};
// Melbourne is UTC+11 in December
const mel = (s: string) => new Date(s + "+11:00");
const NOW = mel("2026-12-22T10:50:00");
const base: OpeningFacts = { now: NOW, lastAt: mel("2026-12-21T18:00:00").toISOString(), warmupDue: true };
const AAS = { title: "AAS Scholarship Mathematics Practice Paper (50 Questions).pdf", wrong: 9,
  raised: ["3", "7", "9", "12", "18", "21", "30", "41", "44"], practised: [], toPractise: ["3", "7", "9", "12", "18", "21", "30", "41", "44", "48"],
  left: [], current: "44", lastAt: mel("2026-12-21T17:55:00").toISOString(), checkedAt: mel("2026-12-20T09:00:00").toISOString() };

// the words for when
check("same day", whenWord(mel("2026-12-22T08:00:00"), NOW) === "Earlier today");
check("yesterday", whenWord(mel("2026-12-21T18:00:00"), NOW) === "Yesterday");
check("a few days ago names the day", /^On (Saturday|Sunday)$/.test(whenWord(mel("2026-12-19T18:00:00"), NOW)), whenWord(mel("2026-12-19T18:00:00"), NOW));
check("morning", partOfDay(NOW) === "morning");
check("evening", partOfDay(mel("2026-12-22T19:30:00")) === "evening");

// 1. the case from 22 Dec: yesterday all wrong ones gone through, practice not started, warm-up not done
let o = composePracticeStart({ ...base, review: AAS });
check("22 Dec: greets for the time of day", composeHello(base).startsWith("Good morning, Atharv!"), composeHello(base));
check("22 Dec: says yesterday", /Yesterday we went through all the questions you got wrong on your AAS Scholarship Mathematics Practice Paper/.test(o), o);
check("22 Dec: warm-up first", /Before anything else, today's warm-up: tables, formulas and conversions/.test(o), o);
check("22 Dec: then the practice round", /After that, the practice round on your paper/.test(o), o);
check("22 Dec: one question at the end", (o.match(/\?/g) ?? []).length === 1, o);

// 2. same day, warm-up already done, half-way through the review
o = composePracticeStart({ ...base, lastAt: mel("2026-12-22T08:30:00").toISOString(), warmupDue: false,
  review: { ...AAS, raised: ["3", "7", "9"], left: ["12", "18", "21", "30", "41", "44"], current: "9", lastAt: mel("2026-12-22T08:25:00").toISOString() } });
check("same day: hello again, not a second good morning", composeHello({ ...base, lastAt: mel("2026-12-22T08:30:00").toISOString() }).startsWith("Hello again, Atharv!"));
check("same day: earlier today", /Earlier today we were going through the questions you got wrong on your AAS/.test(o), o);
check("same day: where he stopped", /we got to Question 9/.test(o), o);
check("same day: no warm-up again", !/warm-up/i.test(o), o);
check("same day: carry on from the next one", /Let's carry on: we carry on with your paper from Question 12/.test(o), o);

// 3. a NEW paper sent since the last sitting: warm-up, then the new paper — never the new paper first
o = composePracticeStart({ ...base, review: { ...AAS, title: "Edutest Numerical Practice 2.pdf", raised: [], left: ["4", "8"], current: undefined,
  practised: [], lastAt: undefined, checkedAt: mel("2026-12-22T09:00:00").toISOString() } });
check("new paper: names it", /I've got the new paper you sent — Edutest Numerical Practice 2/.test(o), o);
check("new paper: warm-up before it", o.indexOf("warm-up") < o.indexOf("After that, we go through the new paper"), o);

// 4. the practice round part done
o = composePracticeStart({ ...base, review: { ...AAS, practised: ["3", "7", "9"] } });
check("practice part done: counts it", /you did 3 of the 10 practice questions/.test(o), o);
check("practice part done: carries on with it", /After that, the practice round on your paper/.test(o), o);

// 5. paper finished, yesterday a topic set: today's plan next
o = composePracticeStart({ ...base, review: { ...AAS, practised: AAS.toPractise, lastAt: mel("2026-12-19T10:00:00").toISOString() },
  lastSet: { title: "AAS · Ratio", answered: 10, target: 10, done: true }, planNext: "Measurements — 10 questions" });
check("set done: says what we did", /Yesterday we worked on AAS · Ratio — you did 10 of 10 questions, all done/.test(o), o);
check("set done: today's plan after the warm-up", /After that, today's plan: Measurements — 10 questions/.test(o), o);

// 6. a set left half-way yesterday, no paper
o = composePracticeStart({ ...base, halfway: "AAS · Ratio: question 4 of 10, left half-way last time" });
check("half-way set: said", /Yesterday we stopped half-way through AAS · Ratio: question 4 of 10\./.test(o), o);
check("half-way set: finished after the warm-up", /After that, we finish AAS · Ratio/.test(o), o);

// 7. nothing to go on: still a proper opening
o = composePracticeStart({ ...base });
check("nothing known: still says the order", /^Yesterday was our last chat\. Before anything else, today's warm-up/.test(o), o);

// 8. 23 Dec: chatted at 9:03 (no review work), back at 10:18 — the review was YESTERDAY evening, warm-up not done
o = composePracticeStart({ ...base, now: mel("2026-12-23T10:18:00"), lastAt: mel("2026-12-23T09:09:00").toISOString(),
  review: { ...AAS, title: "Numerical Reasoning Practice Test 1.pdf", wrong: 2, raised: ["11", "19"], toPractise: ["11", "19"], left: [], current: "19",
            lastAt: mel("2026-12-22T20:51:00").toISOString(), checkedAt: mel("2026-12-22T17:00:00").toISOString() } });
check("23 Dec: hello again (same day)", composeHello({ now: mel("2026-12-23T10:18:00"), lastAt: mel("2026-12-23T09:09:00").toISOString() }).startsWith("Hello again, Atharv!"));
check("23 Dec: the review is yesterday, not earlier today", /Yesterday we went through all the questions you got wrong on your Numerical Reasoning Practice Test 1\./.test(o), o);
check("23 Dec: never 'earlier today' for yesterday's review", !/Earlier today/.test(o), o);
check("23 Dec: warm-up first, then the practice round", /today's warm-up.*After that, the practice round on your paper/.test(o), o);
// 9. an unfinished review from three days ago is still told (not "was our last chat")
o = composePracticeStart({ ...base, review: { ...AAS, lastAt: mel("2026-12-19T17:00:00").toISOString() } });
check("old unfinished review still told", /On Saturday we went through all the questions you got wrong/.test(o), o);

// 10. 31 Dec (Pooja): the first words are a hello and an open question — never an agenda, never the warm-up
for (const f of [{ ...base, review: AAS }, { ...base, halfway: "AAS · Ratio: question 4 of 10, left half-way last time" }, { ...base }]) {
  const op = composeOpening(f);
  check("open hello: no warm-up", !/warm-up/i.test(op), op);
  check("open hello: no agenda (paper, last time, half-way)", !/paper you sent|we worked on|half-way|Yesterday|practice round|Question \d/i.test(op), op);
  check("open hello: offers doubt, practice or a paper", /a doubt, some practice, or a paper you did\?$/.test(op), op);
  check("open hello: one question", (op.match(/\?/g) ?? []).length === 1, op);
}
check("open hello: morning", composeOpening(base).startsWith("Good morning, Atharv!"), composeOpening(base));

console.log(`opening: ${pass} passed, ${fail} failed`);
if (fail) Deno.exit(1);
