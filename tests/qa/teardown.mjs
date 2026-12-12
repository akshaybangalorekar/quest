// tests/qa/teardown.mjs — deletes the two throwaway accounts (the SQL step removes their rows first)
import { adminApi, env } from "./lib.mjs";
const e = env();
for (const who of [e.child, e.parent]) {
  const r = await adminApi(`users/${who.id}`, "DELETE");
  console.log(`deleted ${who.email}:`, typeof r === "string" ? r.slice(0, 80) : "ok");
}
