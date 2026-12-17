import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const staged = process.argv.includes("--staged");
const git = args => execFileSync("git", args, { maxBuffer: 32 * 1024 * 1024 });
const names = git(
  staged
    ? ["diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"]
    : ["ls-files", "--cached", "--others", "--exclude-standard", "-z"]
);
const decoder = new TextDecoder("utf-8", { fatal: true });
const mojibake =
  /\u00e2\u20ac[\u2122\u0153\ufffd\u201d\u201c]|\u00c2\u00b7|\u00c3./u;
const credential =
  /(?<![a-zA-Z])(?:password|api[_-]?key|secret|private[_-]?key|token)["']?\s*[:=]\s*["'][^"']{7,}["']|postgres(?:ql)?:\/\/[^@\s]+:[^@\s]+@/i;
for (const file of names.toString().split("\0").filter(Boolean)) {
  if (!staged && !existsSync(file)) continue;
  if (/\.env(?:\..+)?$/.test(file) && file !== ".env.example") {
    console.error("Unexpected environment file", file);
    process.exitCode = 1;
    continue;
  }
  if (/\.(png|jpg|woff2?|ico|webp|gif|pdf)$/i.test(file)) continue;
  let content;
  try {
    content = decoder.decode(
      staged ? git(["show", ":" + file]) : readFileSync(file)
    );
  } catch {
    console.error("Invalid UTF-8 or unreadable file", file);
    process.exitCode = 1;
    continue;
  }
  for (const [i, line] of content.split("\n").entries()) {
    const issue = mojibake.test(line)
      ? "Possible mojibake"
      : credential.test(
            line.replaceAll(
              /:PASSWORD@|your_[a-z_]+_here|test-maintenance-secret-that-is-at-least-32-chars|server-only-test|test-key/g,
              ""
            )
          )
        ? "Possible embedded credential"
        : null;
    if (issue) {
      console.error(issue, file + ":" + (i + 1));
      process.exitCode = 1;
    }
  }
}
if (!process.exitCode) console.log("UTF-8 and credential checks passed.");
