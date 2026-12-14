// tests/qa/speech_unit.mjs — the bits of the app that decide what to do with what he SAYS, checked on their own:
//   isSubmitSpeech — "…submit" / "I'm done" sends his answer, but "I'm not done" / "almost finished" must not
//   thinkWait      — how long a pause means he has finished a thought (he thinks slowly: "so I times it by…")
//   isFillerOnly   — "um", "hmm", "okay" alone is not a turn
// Reads the functions straight out of assets/app.js, so it tests the code that ships.
import fs from "node:fs";
import { save } from "./lib.mjs";

const src = fs.readFileSync(new URL("../../assets/app.js", import.meta.url), "utf8");
const grab = (re) => { const m = src.match(re); if (!m) throw new Error(`not found in app.js: ${re}`); return m[0]; };
const code = [
  grab(/const SUBMIT_WORDS = .*;/),
  grab(/function isSubmitSpeech\([\s\S]*?\n}/),
  grab(/function thinkWait\([\s\S]*?\n}/),
  grab(/function isFillerOnly\([\s\S]*?\n}/),
  "return { isSubmitSpeech, thinkWait, isFillerOnly };",
].join("\n");
const { isSubmitSpeech, thinkWait, isFillerOnly } = new Function(code)();

const cases = [
  // [what he said, what should happen]
  ["it's 36 submit", ["submit", true]], ["thirty six send it", ["submit", true]], ["24 done", ["submit", true]],
  ["the answer is 300 that's it", ["submit", true]], ["finished", ["submit", true]], ["I'm done", ["submit", true]],
  ["I'm not done", ["submit", false]], ["I'm almost done", ["submit", false]], ["nearly finished", ["submit", false]],
  ["I haven't finished", ["submit", false]], ["how many did you send", ["submit", false]], ["are you done", ["submit", false]],
  ["I'm not finished yet", ["submit", false]], ["wait I'm not done", ["submit", false]], ["is it done", ["submit", false]],
  ["when I'm done", ["submit", false]], ["so I times it by", ["wait", 7000]], ["um", ["wait", 7000]],
  ["so the total is 24 and", ["wait", 7000]], ["let me", ["wait", 7000]], ["hold on", ["wait", 7000]], ["fourteen times", ["wait", 7000]],
  ["fourteen times 9 is 126", ["wait", 4000]], ["fourteen times 9", ["wait", 5000]], ["I think it's 36", ["wait", 4000]], ["I don't know how to start", ["wait", 4000]],
  ["um", ["filler", true]], ["hmm", ["filler", true]], ["okay", ["filler", true]], ["um um so like", ["filler", true]],
  ["uh, wait", ["filler", true]], ["it's 36", ["filler", false]], ["so 14 times 9", ["filler", false]], ["yes", ["filler", false]],
];
const results = cases.map(([said, [what, want]], i) => {
  const got = what === "submit" ? isSubmitSpeech(said) : what === "wait" ? thinkWait(said) : isFillerOnly(said);
  return { id: `sp${String(i + 1).padStart(3, "0")}`, said, what, want, got, ok: got === want };
});
const bad = results.filter((r) => !r.ok);
const md = [`# Speech handling: ${results.length - bad.length}/${results.length} passed`, "",
  ...bad.map((r) => `- **${r.id}** “${r.said}” — ${r.what}: expected ${r.want}, got ${r.got}`)].join("\n");
save("speech.md", md);
save("speech.json", { total: results.length, failed: bad.length, results });
console.log(md);
if (bad.length) process.exit(1);
