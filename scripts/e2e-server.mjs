import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";

const root = join(process.cwd(), ".output", "public");
const port = Number(process.env.PORT || 4173);
const mime = { ".css": "text/css", ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".txt": "text/plain; charset=utf-8", ".xml": "application/xml; charset=utf-8" };

createServer((request, response) => {
  const url = new URL(request.url || "/", `http://${request.headers.host}`);
  const requested = normalize(join(root, decodeURIComponent(url.pathname)));
  const isFile = requested.startsWith(root) && existsSync(requested) && statSync(requested).isFile();
  if (!isFile && (/\.[^/]+$/.test(url.pathname) || url.pathname.startsWith("/api/"))) {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not found");
    return;
  }
  const file = isFile ? requested : join(root, "index.html");
  response.setHeader("Content-Type", mime[extname(file)] || "text/html");
  createReadStream(file).pipe(response);
}).listen(port, "127.0.0.1", () => console.log(`E2E server listening on http://127.0.0.1:${port}`));
