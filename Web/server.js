const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(ROOT, 'uploads');
const STATE_FILE = path.join(DATA_DIR, 'state.json');
const PORT = Number(process.env.PORT || 4173);
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

function json(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
  res.end(body);
}
function readState() {
  try { return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch { return null; }
}
function writeState(state) {
  const tmp = STATE_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmp, STATE_FILE);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => { body += chunk; if (body.length > 30 * 1024 * 1024) req.destroy(); });
    req.on('end', () => { try { resolve(body ? JSON.parse(body) : {}); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}
function safeFileName(ext) { return crypto.randomBytes(12).toString('hex') + ext; }
function mimeExt(mime) { return ({'image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp','image/gif':'.gif'})[mime] || '.jpg'; }
const MIME = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json; charset=utf-8', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.webp':'image/webp', '.gif':'image/gif', '.svg':'image/svg+xml' };
function serveFile(req, res, pathname) {
  let file = pathname === '/' ? path.join(ROOT, 'index.html') : path.join(ROOT, pathname.replace(/^\//, ''));
  if (path.relative(ROOT, file).startsWith('..') || path.isAbsolute(path.relative(ROOT, file))) return json(res, 403, { error: 'forbidden' });
  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) return json(res, 404, { error: 'not found' });
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': pathname.startsWith('/uploads/') ? 'public, max-age=31536000, immutable' : 'no-cache' });
    fs.createReadStream(file).pipe(res);
  });
}
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin':'*', 'Access-Control-Allow-Headers':'Content-Type', 'Access-Control-Allow-Methods':'GET,POST,OPTIONS' }); return res.end(); }
  try {
    if (url.pathname === '/api/state' && req.method === 'GET') return json(res, 200, readState() || { categories: [], items: [], orders: [] });
    if (url.pathname === '/api/state' && req.method === 'POST') { const incoming = await readBody(req); const current = readState() || { categories: [], items: [], orders: [], deletedOrderIds: [] }; const deletedOrderIds = new Set([...(current.deletedOrderIds || []), ...(incoming.deletedOrderIds || [])]); const byId = new Map((current.orders || []).map(order => [order.id, order])); for (const order of incoming.orders || []) byId.set(order.id, order); const state = { ...incoming, orders: [...byId.values()].filter(order => !deletedOrderIds.has(order.id)), deletedOrderIds: [...deletedOrderIds] }; writeState(state); return json(res, 200, { ok: true }); }
    if (url.pathname.startsWith('/api/orders/') && req.method === 'DELETE') { const id = decodeURIComponent(url.pathname.slice('/api/orders/'.length)); const state = readState() || { categories: [], items: [], orders: [] }; state.orders = (state.orders || []).filter(order => order.id !== id); state.deletedOrderIds = [...new Set([...(state.deletedOrderIds || []), id])]; writeState(state); return json(res, 200, { ok: true }); }
    if (url.pathname === '/api/upload' && req.method === 'POST') {
      const { dataUrl } = await readBody(req);
      const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(dataUrl || '');
      if (!match) return json(res, 400, { error: 'invalid image' });
      const ext = mimeExt(match[1]); const file = safeFileName(ext);
      fs.writeFileSync(path.join(UPLOAD_DIR, file), Buffer.from(match[2], 'base64'));
      return json(res, 200, { url: `/uploads/${file}` });
    }
    if (url.pathname.startsWith('/api/')) return json(res, 404, { error: 'not found' });
    return serveFile(req, res, url.pathname);
  } catch (error) { console.error(error); return json(res, 500, { error: 'server error' }); }
});
server.listen(PORT, '0.0.0.0', () => console.log(`饭团小灶 running on port ${PORT}`));
