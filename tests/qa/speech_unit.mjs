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
  grab(/const SAY_UNITS = [\s\S]*?\n(?=const SUBMIT_WORDS)/),
  "return { isSubmitSpeech, thinkWait, isFillerOnly, spokenDigits, bestHearing };",
].join("\n");
const { isSubmitSpeech, thinkWait, isFillerOnly, spokenDigits, bestHearing } = new Function(code)();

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
  // a number said on its own becomes digits, homophones included; sentences are left alone (spokenDigits)
  ["ate", ["digits", "8"]], ["eight", ["digits", "8"]], ["it is ate", ["digits", "8"]], ["for", ["digits", "4"]], ["tree", ["digits", "3"]],
  ["twenty three", ["digits", "23"]], ["um I think its 23", ["digits", "23"]], ["one hundred and fifty", ["digits", "150"]],
  ["three point five", ["digits", "3.5"]], ["minus four", ["digits", "-4"]], ["sixty", ["digits", "60"]], ["forty two", ["digits", "42"]],
  ["20 8", ["digits", "28"]], ["twenty eight", ["digits", "28"]], ["100 50", ["digits", "150"]], ["3 4", ["digits", null]], ["two three", ["digits", null]],
  ["I ate lunch", ["digits", null]], ["oh", ["digits", null]], ["go to the shop", ["digits", null]], ["okay", ["digits", null]],
  // of the iPad's hearings, the number wins over a word that sounds like it (bestHearing)
  [["hey", "eight"], ["best", "8"]], [["hate", "ate"], ["best", "8"]], [["for", "four"], ["best", "4"]],
  [["I need help with this one", "I need help with this 1"], ["best", "I need help with this one"]],
  ["uh, wait", ["filler", true]], ["it's 36", ["filler", false]], ["so 14 times 9", ["filler", false]], ["yes", ["filler", false]],
];
const results = cases.map(([said, [what, want]], i) => {
  const got = what === "submit" ? isSubmitSpeech(said) : what === "wait" ? thinkWait(said) : what === "digits" ? spokenDigits(said)
    : what === "best" ? (((h) => spokenDigits(h) ?? h)(bestHearing(said.map((transcript) => ({ transcript }))))) : isFillerOnly(said);
  return { id: `sp${String(i + 1).padStart(3, "0")}`, said, what, want, got, ok: got === want };
});
const bad = results.filter((r) => !r.ok);
const md = [`# Speech handling: ${results.length - bad.length}/${results.length} passed`, "",
  ...bad.map((r) => `- **${r.id}** “${r.said}” — ${r.what}: expected ${r.want}, got ${r.got}`)].join("\n");
save("speech.md", md);
save("speech.json", { total: results.length, failed: bad.length, results });
console.log(md);
if (bad.length) process.exit(1);
