// ============================================================================
// NEONPUTT '84 — Zero-Dependency Static ES Module Dev Server
// Serves d:\hai anh code\neonputt84 on process.env.PORT || 8084
// ============================================================================
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const ROOT_DIR = path.dirname(__filename);
const DEFAULT_PORT = Number(process.env.PORT) || 8084;

const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.css':  'text/css; charset=utf-8',
  '.js':   'text/javascript; charset=utf-8',
  '.mjs':  'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg':  'image/svg+xml',
  '.ico':  'image/x-icon',
  '.png':  'image/png',
  '.jpg':  'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.txt':  'text/plain; charset=utf-8',
});

const INLINE_FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs>
    <linearGradient id="sun" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ff2d95"/>
      <stop offset="55%" stop-color="#ff6b35"/>
      <stop offset="100%" stop-color="#00f3ff"/>
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="12" fill="#08061a"/>
  <circle cx="32" cy="30" r="18" fill="url(#sun)"/>
  <rect x="10" y="34" width="44" height="2.5" fill="#08061a"/>
  <rect x="10" y="40" width="44" height="3.2" fill="#08061a"/>
  <circle cx="38" cy="44" r="8" fill="#ffffff" stroke="#00f3ff" stroke-width="2.5"/>
</svg>`;

export function createNeonPuttServer(rootDir = ROOT_DIR) {
  return http.createServer((req, res) => {
    try {
      const method = req.method || 'GET';
      if (method !== 'GET' && method !== 'HEAD') {
        res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Method Not Allowed');
        return;
      }

      const parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      let pathname = decodeURIComponent(parsedUrl.pathname);

      if (pathname === '/health') {
        const body = JSON.stringify({ ok: true, game: "NEONPUTT '84" });
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(method === 'HEAD' ? undefined : body);
        return;
      }

      if (pathname === '/') {
        pathname = '/index.html';
      }

      const safeRelPath = pathname.replace(/^[/\\]+/, '');
      const filePath = path.resolve(rootDir, safeRelPath);

      // Guard against path traversal outside rootDir
      const rel = path.relative(rootDir, filePath);
      if (rel.startsWith('..') || path.isAbsolute(rel)) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Forbidden');
        return;
      }

      fs.stat(filePath, (statErr, stats) => {
        if (statErr || !stats.isFile()) {
          if (pathname === '/favicon.ico') {
            res.writeHead(200, {
              'Content-Type': 'image/svg+xml',
              'Cache-Control': 'public, max-age=86400',
            });
            res.end(method === 'HEAD' ? undefined : INLINE_FAVICON_SVG);
            return;
          }
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end(`Not Found: ${pathname}`);
          return;
        }

        const ext = path.extname(filePath).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';

        res.writeHead(200, {
          'Content-Type': contentType,
          'Content-Length': stats.size,
          'Cache-Control': 'no-cache',
          'X-Content-Type-Options': 'nosniff',
        });

        if (method === 'HEAD') {
          res.end();
          return;
        }

        const stream = fs.createReadStream(filePath);
        stream.on('error', () => {
          if (!res.headersSent) {
            res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
          }
          res.end('Internal Server Error');
        });
        stream.pipe(res);
      });
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Internal Server Error');
    }
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const server = createNeonPuttServer();
  server.listen(DEFAULT_PORT, () => {
    console.log(`NEONPUTT '84 server running at http://localhost:${DEFAULT_PORT}`);
  });
}
