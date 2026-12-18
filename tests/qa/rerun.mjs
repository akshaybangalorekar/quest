// tests/qa/rerun.mjs — what a "rerun" quality run takes again, instead of the whole suite.
//   needsRun(r): a scenario that never really ran — not reached (the run was stopped, or hit its time budget), a server
//                error, or no AI credit (any answer but 200). A 200 with a wrong or empty reply is a real result: kept.
//   rerunIds(key): the ids tests/qa/rerun.json names for one runner ("coach-child", "photos", …), ranges allowed
//                  ("c1441-c1653"), plus "all" for the whole runner.
import fs from "node:fs";

const FILE = new URL("./rerun.json", import.meta.url);
export const rerunList = () => { try { return JSON.parse(fs.readFileSync(FILE, "utf8")); } catch (_) { return {}; } };

export function needsRun(r) {
  if (!r) return true;
  if (r.status !== 200) return true;
  return (r.det ?? []).some((d) => /^(not run yet|could not run)/.test(String(d)));
}

export function rerunIds(key) {
  const want = rerunList().force?.[key] ?? [];
  const ids = new Set();
  for (const x of want) {
    const m = String(x).match(/^([a-z-]*?)(\d+)-\1?(\d+)$/i);
    if (m) { const w = m[2].length; for (let n = Number(m[2]); n <= Number(m[3]); n++) ids.add(`${m[1]}${String(n).padStart(w, "0")}`); }
    else ids.add(String(x));
  }
  return ids;
}
