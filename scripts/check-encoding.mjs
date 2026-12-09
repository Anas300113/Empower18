import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";

const roots = ["client/src", "server", "shared", "docs"];
const extensions = new Set([".ts", ".tsx", ".md", ".yml", ".yaml", ".json"]);
const mojibake = /(?:â€™|â€œ|â€�|â€”|â€“|Â·|Ã.)/u;
const failures = [];

async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) await walk(path);
    else if (extensions.has(entry.name.slice(entry.name.lastIndexOf(".")))) {
      if (path === "docs/ENGINEERING-PLAN.md") continue;
      const content = await readFile(path, "utf8");
      if (mojibake.test(content)) failures.push(relative(process.cwd(), path));
    }
  }
}

for (const root of roots) await walk(root);
if (failures.length) {
  console.error(`Mojibake detected in: ${failures.join(", ")}`);
  process.exit(1);
}
console.log("Encoding check passed.");
