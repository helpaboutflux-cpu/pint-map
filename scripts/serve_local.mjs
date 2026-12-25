// Local preview harness: ./public static assets + bundled Worker (dist/worker.js) via Miniflare.
// Usage: node scripts/serve_local.mjs [port]
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Miniflare } from "miniflare";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PUBLIC = path.join(ROOT, "public");
const PORT = Number(process.argv[2] || 8795);
const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg",
  ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8", ".xml": "application/xml; charset=utf-8", ".ico": "image/x-icon",
  ".webp": "image/webp",
};

const mf = new Miniflare({
  scriptPath: path.join(ROOT, "dist", "worker.js"),
  modules: true,
  compatibilityDate: "2026-05-03",
  compatibilityFlags: ["nodejs_compat"],
  bindings: {
    GENRANK_API_KEY: process.env.GENRANK_API_KEY || "",
    SITE_BASE: "https://pint-map.helpaboutflux.workers.dev",
  },
});

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
    const safePath = path.normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, "");
    const file = path.join(PUBLIC, safePath);
    if (url.pathname !== "/" && fs.existsSync(file) && fs.statSync(file).isFile()) {
      const ext = path.extname(file).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream", "Cache-Control": "no-cache" });
      fs.createReadStream(file).pipe(res);
      return;
    }
    const r = await mf.dispatchFetch(`http://127.0.0.1:${PORT}${req.url}`, { method: req.method });
    const headers = {};
    r.headers.forEach((v, k) => { if (k.toLowerCase() !== "content-encoding" && k.toLowerCase() !== "transfer-encoding") headers[k] = v; });
    res.writeHead(r.status, headers);
    const buf = Buffer.from(await r.arrayBuffer());
    res.end(buf);
  } catch (e) {
    res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("local server error: " + (e && e.message));
  }
});
server.listen(PORT, "127.0.0.1", () => console.log(`pint-map local preview on http://127.0.0.1:${PORT}`));
