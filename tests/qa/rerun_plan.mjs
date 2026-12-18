// tests/qa/rerun_plan.mjs <folder of the last results> — which parts a "rerun" quality run needs, written for GitHub
// (key=1 / key=0 lines). A part runs again when it has no saved results, when some of its scenarios never really ran,
// or when tests/qa/rerun.json names it. Prints a short plan for the log.
import fs from "node:fs";
import { needsRun, rerunIds, rerunList } from "./rerun.mjs";

const dir = process.argv[2] || "qa-prev";
const read = (f) => { try { return JSON.parse(fs.readFileSync(`${dir}/${f}`, "utf8")); } catch (_) { return null; } };
const force = rerunList().force ?? {};
const plan = {};
for (const [key, file] of [["coach_child", "coach-child.json"], ["coach_parent", "coach-parent.json"], ["sections", "coach-sections.json"]]) {
  const j = read(file), name = key === "coach_child" ? "coach-child" : key === "coach_parent" ? "coach-parent" : "coach-sections";
  const left = j ? (j.results ?? []).filter((r) => needsRun(r) || r.judge?.pass == null).length : -1;
  plan[key] = !j || left > 0 || j.summary?.partial || rerunIds(name).size > 0 ? 1 : 0;
  console.log(`${name}: ${!j ? "no results saved — runs" : `${left} not run or not graded${rerunIds(name).size ? `, ${rerunIds(name).size} named in rerun.json` : ""}`}`);
}
for (const [key, file] of [["photos", "photos.json"], ["ui_child", "ui-child.json"], ["ui_parent", "ui-parent.json"], ["uploads", "ui-uploads.json"]]) {
  const named = (force[key] ?? []).length > 0;
  plan[key] = !read(file) || named ? 1 : 0;
  console.log(`${key}: ${!read(file) ? "no results saved — runs" : named ? "named in rerun.json — runs" : "done — skipped"}`);
}
let rounds = ""; try { rounds = fs.readFileSync(`${dir}/rounds.txt`, "utf8"); } catch (_) {}
plan.rounds = !/\b\d+ passed, 0 failed\b/.test(rounds) || (force.rounds ?? false) ? 1 : 0;
console.log(`rounds: ${plan.rounds ? "runs (no clean result saved)" : "done — skipped"}`);
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, Object.entries(plan).map(([k, v]) => `${k}=${v}`).join("\n") + "\n");
