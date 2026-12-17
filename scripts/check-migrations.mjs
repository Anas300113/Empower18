import { readdirSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";

const root = "drizzle/migrations/";
const sql = readdirSync(root)
  .filter(name => name.endsWith(".sql"))
  .sort();
const journal = JSON.parse(
  readFileSync(root + "meta/_journal.json", "utf8")
).entries;
assert.deepEqual(
  journal.map(entry => entry.tag + ".sql"),
  sql,
  "Migration files must match journal order"
);
for (const [i, entry] of journal.entries()) {
  assert.equal(entry.idx, i);
  assert.ok(entry.tag.startsWith(String(i).padStart(4, "0") + "_"));
  assert.ok(i === 0 || entry.when > journal[i - 1].when);
}
console.log(sql.length, "ordered migrations checked");
