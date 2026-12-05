// Zero-dependency dev server for the AR app.
//   node server/serve.mjs
// Serves ./public over HTTPS (port 8443, needed for camera/AR on phones) and HTTP (port 8080, for localhost).
// A self-signed certificate is created in ./certs on first run (needs openssl, e.g. from Git for Windows).
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', 'public');
const CERTS = path.resolve(HERE, '..', 'certs');
const HTTP_PORT = +(process.env.HTTP_PORT || 8080);
const HTTPS_PORT = +(process.env.HTTPS_PORT || 8443);

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.mp3': 'audio/mpeg', '.wav': 'audio/wav',
  '.m4a': 'audio/mp4', '.ogg': 'audio/ogg', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json',
  '.usdz': 'model/vnd.usdz+zip', '.mind': 'application/octet-stream', '.wasm': 'application/wasm', '.md': 'text/plain; charset=utf-8',
};

function lanIPs() {
  return Object.values(os.networkInterfaces()).flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
}

function findOpenSSL() {
  const candidates = ['openssl', 'C:/Program Files/Git/usr/bin/openssl.exe', 'C:/Program Files/Git/mingw64/bin/openssl.exe'];
  for (const c of candidates) {
    try { execFileSync(c, ['version'], { stdio: 'ignore' }); return c; } catch { /* next */ }
  }
  return null;
}

function ensureCert() {
  const key = path.join(CERTS, 'key.pem'), cert = path.join(CERTS, 'cert.pem');
  if (fs.existsSync(key) && fs.existsSync(cert)) return { key: fs.readFileSync(key), cert: fs.readFileSync(cert) };
  const openssl = findOpenSSL();
  if (!openssl) return null;
  fs.mkdirSync(CERTS, { recursive: true });
  const san = ['DNS:localhost', 'IP:127.0.0.1', ...lanIPs().map((ip) => `IP:${ip}`)].join(',');
  execFileSync(openssl, ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-sha256', '-days', '825',
    '-keyout', key, '-out', cert, '-subj', '/CN=magic-ar-dev', '-addext', `subjectAltName=${san}`],
  { stdio: 'ignore', env: { ...process.env, MSYS_NO_PATHCONV: '1', MSYS2_ARG_CONV_EXCL: '*' } });
  console.log('Created self-signed certificate in certs/');
  return { key: fs.readFileSync(key), cert: fs.readFileSync(cert) };
}

const isLocal = (req) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
let urls = [];

function handler(req, res) {
  const url = new URL(req.url, 'http://x');
  if (!isLocal(req) && /\.(html|mind|mp4)$|\/$/.test(url.pathname)) {
    console.log(`${new Date().toLocaleTimeString()}  ${req.socket.remoteAddress.replace('::ffff:', '')}  ${req.method} ${url.pathname}`);
  }

  if (url.pathname === '/api/info') {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ urls }));
  }

  // tools/compile.html saves compiled .mind files here (localhost only)
  if (url.pathname === '/api/save-target' && req.method === 'POST') {
    const name = (url.searchParams.get('name') || '').replace(/[^a-z0-9_-]/gi, '');
    if (!isLocal(req) || !name) { res.writeHead(403); return res.end('forbidden'); }
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      fs.writeFileSync(path.join(ROOT, 'targets', `${name}.mind`), Buffer.concat(chunks));
      console.log(`Saved targets/${name}.mind`);
      res.writeHead(200); res.end('ok');
    });
    return;
  }

  let file = path.normalize(path.join(ROOT, decodeURIComponent(url.pathname)));
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('Not found'); }

  const stat = fs.statSync(file);
  const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
  const headers = { 'content-type': type, 'accept-ranges': 'bytes', 'cache-control': 'no-cache' };
  if (req.method === 'HEAD') { res.writeHead(200, { ...headers, 'content-length': stat.size }); return res.end(); }

  // Range requests: required for video playback on iPhone/Safari
  const range = req.headers.range && /bytes=(\d*)-(\d*)/.exec(req.headers.range);
  if (range) {
    let start = range[1] ? +range[1] : stat.size - +range[2];
    let end = range[1] && range[2] ? +range[2] : stat.size - 1;
    if (!range[1]) end = stat.size - 1;
    if (start >= stat.size || start < 0) { res.writeHead(416, { 'content-range': `bytes */${stat.size}` }); return res.end(); }
    end = Math.min(end, stat.size - 1);
    res.writeHead(206, { ...headers, 'content-range': `bytes ${start}-${end}/${stat.size}`, 'content-length': end - start + 1 });
    return fs.createReadStream(file, { start, end }).pipe(res);
  }
  res.writeHead(200, { ...headers, 'content-length': stat.size });
  fs.createReadStream(file).pipe(res);
}

http.createServer(handler).listen(HTTP_PORT, '0.0.0.0');
urls.push(`http://localhost:${HTTP_PORT}`);

const tls = ensureCert();
if (tls) {
  https.createServer(tls, handler).listen(HTTPS_PORT, '0.0.0.0');
  urls.push(`https://localhost:${HTTPS_PORT}`, ...lanIPs().map((ip) => `https://${ip}:${HTTPS_PORT}`));
} else {
  console.warn('openssl not found: HTTPS disabled. Phones need HTTPS for the camera (see README for a tunnel option).');
}

console.log('\nMagic AR is running:\n');
urls.forEach((u) => console.log('  ' + u));
console.log('\nOn your phone (same Wi-Fi) open the https://192.168... address and accept the certificate warning once.\n');
