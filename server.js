/**
 * Standalone zero-dependency local server for Narendra Modi 3D Motion & Lip-Sync Studio.
 * Usage: node server.js   (default: http://127.0.0.1:8080)
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname);
const PORT = Number(process.env.PORT) || 8080;
const HOST = '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ico': 'image/x-icon',
};

const ALLOWED_TOP = new Set([
  'index.html',
  'style.css',
  'src',
  'assets',
  'vendor',
  'node_modules',
  'favicon.ico',
]);

const server = http.createServer((req, res) => {
  const rawUrl = (req.url || '/').split('?')[0];
  let decoded;
  try {
    decoded = decodeURIComponent(rawUrl);
  } catch {
    res.writeHead(400);
    return res.end('Bad request');
  }

  if (decoded === '/') decoded = '/index.html';
  const rel = path.normalize(decoded).replace(/^([/\\])+/, '');
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  const topSegment = rel.split(path.sep)[0];
  if (!ALLOWED_TOP.has(topSegment)) {
    res.writeHead(404);
    return res.end('Not found');
  }

  const filePath = path.join(ROOT, rel);
  if (!filePath.startsWith(ROOT + path.sep) && filePath !== path.join(ROOT, 'index.html')) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404);
      return res.end('Not found');
    }
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME[ext] || 'application/octet-stream';
    const range = req.headers.range;
    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (m) {
        const start = m[1] ? parseInt(m[1], 10) : 0;
        const end = m[2] ? Math.min(parseInt(m[2], 10), stats.size - 1) : stats.size - 1;
        if (start >= 0 && start <= end && start < stats.size) {
          res.writeHead(206, {
            'Content-Type': contentType,
            'Content-Range': `bytes ${start}-${end}/${stats.size}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': end - start + 1,
            'Cache-Control': 'no-cache',
            'X-Content-Type-Options': 'nosniff',
          });
          return fs.createReadStream(filePath, { start, end }).pipe(res);
        }
      }
      res.writeHead(416, { 'Content-Range': `bytes */${stats.size}` });
      return res.end();
    }
    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': stats.size,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    fs.createReadStream(filePath).pipe(res);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`Modi 3D Motion Studio listening at http://${HOST}:${PORT}`);
});
