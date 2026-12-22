// tests/qa/marking_test.ts — what he is told about each answer, checked without any AI (deno run tests/qa/marking_test.ts)
import { decideMarks, mergeReadings, type MarkIn } from "../../supabase/functions/_shared/marking.ts";

let pass = 0, fail = 0;
const check = (name: string, ok: boolean, got: unknown = "") => { if (ok) pass++; else { fail++; console.log(`FAIL  ${name}\n      ${JSON.stringify(got)}`); } };

// Numerical Reasoning Practice Test 1 (22 Dec): his letters, the paper's answers
const HIS = "ADADCBCCBEADABBBBEEC".split(""), KEY = "ADADCBCCBEBDABBBBEBC".split("");
const paper = (solveFor: (n: number) => MarkIn["solve"]): MarkIn[] =>
  HIS.map((h, i) => ({ n: String(i + 1), his: h, keyed: true, matches: h === KEY[i], solve: h === KEY[i] ? undefined : solveFor(i + 1) }));

// 1. the real paper, with the blind re-solve agreeing with the key on Q11 and Q19 → 18 right, 2 wrong
let r = decideMarks(paper(() => "key"));
check("NR test 1: 18 right", r.marks.filter((m) => m.status === "right").length === 18, r.marks);
check("NR test 1: Q11 and Q19 wrong", r.marks.filter((m) => m.status === "wrong").map((m) => m.n).join(",") === "11,19", r.marks);
check("NR test 1: nothing held", !r.holdAll);

// 2. the same paper with a WRONG KEY for Q11 (the re-solve gives his answer) → Q11 held, never wrong
r = decideMarks(paper((n) => (n === 11 ? "his" : "key")));
check("wrong key: Q11 held, not wrong", r.marks.find((m) => m.n === "11")?.status === "held", r.marks);
check("wrong key: the reason says the key may be wrong", /key may be wrong/.test(r.marks.find((m) => m.n === "11")?.reason ?? ""));

// 3. 22 Dec as it happened: letters compared with values, so nothing matched → whole paper held, nothing wrong
const broken: MarkIn[] = HIS.map((h, i) => ({ n: String(i + 1), his: h, keyed: true, matches: false, solve: "key" }));
r = decideMarks(broken);
check("all-wrong paper: held as a whole", r.holdAll, r.why);
check("all-wrong paper: not one answer called wrong", r.marks.every((m) => m.status !== "wrong"), r.marks);

// 4. the re-solve could not tell (a grid he had to see) → held, not wrong
r = decideMarks([{ n: "8", his: "C", keyed: true, matches: false, solve: "unsure" }]);
check("unsure re-solve: held", r.marks[0].status === "held");

// 5. no key → held; blank → not done; unread → asked, never wrong
r = decideMarks([{ n: "1", his: "A", keyed: false, matches: null }, { n: "2", his: "", keyed: true, matches: null },
                 { n: "3", his: "", unread: true, keyed: true, matches: null }]);
check("no key: held", r.marks[0].status === "held");
check("blank: not done", r.marks[1].status === "blank");
check("unread: unread", r.marks[2].status === "unread");

// 6. a sudden drop far below his usual → held for a parent before he sees it
const half: MarkIn[] = Array.from({ length: 10 }, (_, i) => ({ n: String(i + 1), his: "A", keyed: true, matches: i < 4, solve: "key" }));
r = decideMarks(half, { papers: 4, avg: 0.9 });
check("40% when he usually gets 90%: held", r.holdAll, r.why);
r = decideMarks(half, { papers: 4, avg: 0.5 });
check("40% when he usually gets 50%: shown", !r.holdAll && r.marks.filter((m) => m.status === "wrong").length === 6);

// 7. two readings of his sheet: agree → certain; disagree → he decides; one only → he checks
const m = mergeReadings([{ n: "1", his: "A" }, { n: "2", his: "B" }, { n: "3", his: "C" }, { n: "4", his: "", unreadable: true }],
                        [{ n: "1", his: "a" }, { n: "2", his: "D" }, { n: "4", his: "E" }]);
check("readings agree (A / a): certain", m.find((x) => x.n === "1")?.unsure === false);
check("readings differ (B / D): he decides, both shown", m.find((x) => x.n === "2")?.unsure === true && m.find((x) => x.n === "2")?.also === "D");
check("read once only: he checks", m.find((x) => x.n === "3")?.unsure === true && m.find((x) => x.n === "4")?.his === "E");

console.log(`marking: ${pass} passed, ${fail} failed`);
if (fail) Deno.exit(1);
