import fs from "node:fs";
import path from "node:path";
import { createPublicSitemap, resolvePublicOrigin } from "../shared/seo";

const preset = process.env.NITRO_PRESET;
const vercel = preset
  ? preset.startsWith("vercel")
  : process.env.VERCEL === "1";
const outputDir = path.resolve(
  process.cwd(),
  vercel ? ".vercel/output/static" : ".output/public"
);
const sourcePublicDir = path.resolve(process.cwd(), "client/public");
const robotsPath = path.join(outputDir, "robots.txt");
const sitemapPath = path.join(outputDir, "sitemap.xml");

if (!fs.existsSync(path.join(outputDir, "index.html"))) {
  throw new Error(`Expected a built client in ${outputDir}`);
}
if (fs.existsSync(sourcePublicDir)) {
  fs.cpSync(sourcePublicDir, outputDir, { recursive: true, force: true });
}

if (!fs.existsSync(robotsPath)) {
  throw new Error(`Expected built robots.txt at ${robotsPath}`);
}

const currentRobots = fs.readFileSync(robotsPath, "utf8");
const baseRobots = currentRobots
  .split(/\r?\n/)
  .filter(line => !/^\s*Sitemap:/i.test(line))
  .join("\n")
  .trimEnd();
const origin = resolvePublicOrigin(process.env.VITE_PUBLIC_ORIGIN);

if (!origin) {
  fs.rmSync(sitemapPath, { force: true });
  fs.writeFileSync(robotsPath, `${baseRobots}\n`, "utf8");
  console.warn(
    "VITE_PUBLIC_ORIGIN is unset or invalid; omitted absolute sitemap and canonical origin references."
  );
  process.exit(0);
}

fs.writeFileSync(sitemapPath, createPublicSitemap(origin), "utf8");
fs.writeFileSync(
  robotsPath,
  `${baseRobots}\n\nSitemap: ${origin}/sitemap.xml\n`,
  "utf8"
);
