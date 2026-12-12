// tests/qa/setup.mjs — makes two throwaway accounts for this run:
//   a test child (its own empty profile, so the child scenarios start from day one)
//   a test parent (linked by the workflow to Atharv, read-only, so parent questions are answered from real data)
// The emails end in @quest.test: coach-chat never saves anything said by such an account.
import crypto from "node:crypto";
import { adminApi, save, OUT } from "./lib.mjs";

const run = process.env.GITHUB_RUN_ID || String(Date.now());
const pw = () => crypto.randomBytes(18).toString("base64url") + "aA1!";
const mk = async (kind) => {
  const email = `qa-${kind}-${run}@quest.test`, password = pw();
  const u = await adminApi("users", "POST", { email, password, email_confirm: true, user_metadata: { qa: true } });
  if (!u?.id) throw new Error(`could not create the ${kind} test account: ${JSON.stringify(u).slice(0, 200)}`);
  return { id: u.id, email, password };
};
const child = await mk("child"), parent = await mk("parent");
save("env.json", { run, child, parent });
console.log(`test child ${child.id}\ntest parent ${parent.id}`);
// ids for the SQL step
import fs from "node:fs";
fs.writeFileSync(`${OUT}/ids.sh`, `CHILD_ID=${child.id}\nPARENT_ID=${parent.id}\n`);
