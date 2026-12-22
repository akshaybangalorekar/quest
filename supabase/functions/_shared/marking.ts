// _shared/marking.ts — what Atharv is TOLD about each answer on a paper. Pure rules, no AI, no database: tested by
// tests/qa/marking_test.ts against real cases (Numerical Reasoning Practice Test 1: 18 of 20).
//
// The principle (Pooja, 23 Dec: "foolproof — he saw all wrong and was very disappointed"): a wrong mark is a claim
// that must be PROVED before he sees it. Taken from how exam scanning services and AI-marking studies work:
//   · the answer key must be right before anything is scored (scanning services re-score after a key fix);
//   · a key the student "gets wrong" is checked again — services flag items as possibly mis-keyed, and a student
//     scoring under 30% is re-checked against the key, because that pattern is far more often the key than the child;
//   · AI reading and solving is routed to a person whenever it is not certain (human-in-the-loop marking);
//   · what is uncertain is held, never guessed.
// So: RIGHT needs his (confirmed) answer to match the key. WRONG needs his answer to differ from the key AND an
// independent solve, blind to both, to agree with the key. Anything else is HELD for a parent — never "wrong".

export type Solve = "key" | "his" | "other" | "unsure" | null;   // the blind re-solve agreed with the key, with him, with neither, or could not tell

export type MarkIn = {
  n: string;
  his: string;              // his answer as he confirmed it ("" = not answered)
  unread?: boolean;         // could not be read and he did not fill it in
  keyed: boolean;           // Quest has an answer key for this question
  matches: boolean | null;  // his answer equals the key (letters mean their options) — null when there is no key
  solve?: Solve;            // only asked for the ones that do not match
};

export type MarkOut = {
  n: string;
  status: "right" | "wrong" | "held" | "blank" | "unread";
  reason: string;           // for a parent and for Ananya; never shown to him for held ones
};

export type History = { papers: number; avg: number | null };   // his last few paper checks: how many, average share right

export function decideMarks(items: MarkIn[], history: History = { papers: 0, avg: null }): { marks: MarkOut[]; holdAll: boolean; why: string } {
  const marks: MarkOut[] = items.map((x) => {
    if (!String(x.his ?? "").trim()) return { n: x.n, status: x.unread ? "unread" : "blank", reason: x.unread ? "could not be read — he did not fill it in" : "not answered" };
    if (!x.keyed || x.matches === null) return { n: x.n, status: "held", reason: "no answer key for this question yet" };
    if (x.matches) return { n: x.n, status: "right", reason: "" };
    switch (x.solve) {
      case "key": return { n: x.n, status: "wrong", reason: "differs from the key, and solving it again independently gives the key's answer" };
      case "his": return { n: x.n, status: "held", reason: "the key may be wrong: solving it again independently gives HIS answer" };
      case "other": return { n: x.n, status: "held", reason: "solving it again gives a third answer — the question or the key needs a look" };
      default: return { n: x.n, status: "held", reason: "could not be confirmed by solving it again (a figure, or an unclear question)" };
    }
  });

  // the whole-paper check (scanning services re-check any student under 30% against the key)
  const answered = marks.filter((m) => m.status === "right" || m.status === "wrong" || m.status === "held");
  const right = marks.filter((m) => m.status === "right").length;
  const share = answered.length ? right / answered.length : 1;
  let holdAll = false, why = "";
  if (answered.length >= 6 && share < 0.3) { holdAll = true; why = `only ${right} of ${answered.length} match the key — far more often the key or the numbering than the child`; }
  else if (answered.length >= 6 && history.papers >= 2 && history.avg !== null && history.avg >= 0.6 && share <= history.avg - 0.35) {
    holdAll = true; why = `${Math.round(share * 100)}% is far below his usual ${Math.round(history.avg * 100)}% — checked before he sees it`;
  }
  if (holdAll) for (const m of marks) if (m.status === "wrong") { m.status = "held"; m.reason = `${why} (${m.reason})`; }
  return { marks, holdAll, why };
}

/** two independent readings of his sheet: where they agree, that is what he wrote; where they differ, he is asked */
export function mergeReadings(a: Array<{ n: string; his: string; unreadable?: boolean }>, b: Array<{ n: string; his: string; unreadable?: boolean }>):
  Array<{ n: string; his: string; unsure: boolean; also?: string }> {
  const norm = (t: unknown) => String(t ?? "").trim().toUpperCase().replace(/\s+/g, " ").replace(/^\(?([A-E])\)?[.)]?$/, "$1");
  const A = new Map(a.map((x) => [String(x.n), x])), B = new Map(b.map((x) => [String(x.n), x]));
  const ns = [...new Set([...A.keys(), ...B.keys()])].sort((x, y) => (Number(x) || 999) - (Number(y) || 999));
  return ns.map((n) => {
    const x = A.get(n), y = B.get(n);
    const hx = x && !x.unreadable ? norm(x.his) : "", hy = y && !y.unreadable ? norm(y.his) : "";
    if (hx && hy && hx === hy) return { n, his: String(x!.his).trim(), unsure: false };
    if (hx && hy) return { n, his: String(x!.his).trim(), unsure: true, also: String(y!.his).trim() };   // they disagree: he decides
    const one = hx ? x! : hy ? y! : null;
    return { n, his: one ? String(one.his).trim() : "", unsure: true };                                     // only one read it: he checks
  });
}
