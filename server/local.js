'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const { handleApiRequest } = require('./app');

const STATIC_DIR = path.join(__dirname, '..', 'AIEL-Storefront-GitHub');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8'
};

function resolveStaticPath(pathname) {
  let clean = decodeURIComponent(pathname.split('?')[0]);
  if (clean === '/') clean = '/index.html';
  const candidate = path.normalize(path.join(STATIC_DIR, clean));
  if (!candidate.startsWith(STATIC_DIR)) return null;
  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  const htmlCandidate = candidate + '.html';
  if (fs.existsSync(htmlCandidate) && fs.statSync(htmlCandidate).isFile()) return htmlCandidate;
  return null;
}

function createLocalServer() {
  return http.createServer(async (req, res) => {
    const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (urlObj.pathname.startsWith('/api/') || urlObj.pathname === '/api') {
      return handleApiRequest(req, res);
    }
    const filePath = resolveStaticPath(urlObj.pathname);
    if (!filePath) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Not found');
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '127.0.0.1';
  const server = createLocalServer();
  server.listen(port, host, () => {
    console.log(`AIEL Ecommerce running at http://${host}:${port}/`);
  });
}

module.exports = { createLocalServer };
