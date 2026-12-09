import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";

const root = join(process.cwd(), ".output", "public");
const port = Number(process.env.PORT || 4173);
const mime = { ".css": "text/css", ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml" };

createServer((request, response) => {
  const url = new URL(request.url || "/", `http://${request.headers.host}`);
  const requested = normalize(join(root, decodeURIComponent(url.pathname)));
  const file = requested.startsWith(root) && existsSync(requested) && statSync(requested).isFile() ? requested : join(root, "index.html");
  response.setHeader("Content-Type", mime[extname(file)] || "text/html");
  createReadStream(file).pipe(response);
}).listen(port, "127.0.0.1", () => console.log(`E2E server listening on http://127.0.0.1:${port}`));
