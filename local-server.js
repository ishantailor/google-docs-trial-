const http = require('http');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');

const root = __dirname;
// Vercel's deployed function bundle is read-only. /tmp is writable there,
// while local development keeps room files beside the app.
const dataDir = process.env.VERCEL ? path.join('/tmp', 'page-collaborative-docs') : path.join(root, 'data');
const port = Number(process.env.PORT || 3000);
fs.mkdirSync(dataDir, { recursive: true });
const roomName = value => String(value || 'welcome').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60) || 'welcome';
const fileFor = room => path.join(dataDir, roomName(room) + '.json');
const blank = { title: 'Untitled document', html: '' };
const readDoc = room => { try { return JSON.parse(fs.readFileSync(fileFor(room), 'utf8')); } catch { return { ...blank }; } };
const writeDoc = (room, doc) => fs.writeFileSync(fileFor(room), JSON.stringify({ title: String(doc.title || blank.title).slice(0, 200), html: String(doc.html || '').slice(0, 2000000) }));

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const room = roomName(url.searchParams.get('room'));
  if (url.pathname === '/api/save' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => { try { writeDoc(room, JSON.parse(body)); res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{"ok":true}'); } catch { res.writeHead(400); res.end('Invalid document'); } });
    return;
  }
  if (url.pathname === '/api/export') {
    const doc = readDoc(room);
    if (url.searchParams.get('format') === 'doc') {
      const name = doc.title.replace(/[\\/:*?"<>|]/g, '_');
      const html = `<!doctype html><html><head><meta charset="utf-8"><style>body{font:16px Arial;line-height:1.6;margin:1in}</style></head><body>${doc.html}</body></html>`;
      res.writeHead(200, { 'Content-Type': 'application/msword; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}.doc"` }); res.end(html); return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(doc)); return;
  }
  const requested = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
  const target = path.resolve(root, requested);
  if (!target.startsWith(root + path.sep)) { res.writeHead(403); res.end('Forbidden'); return; }
  fs.readFile(target, (err, data) => { if (err) { res.writeHead(404); res.end('Not found'); return; } res.setHeader('Content-Type', target.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream'); res.end(data); });
});

const wss = new WebSocket.Server({ server });
const clients = new Map();
wss.on('connection', (socket, req) => {
  const room = roomName(new URL(req.url, 'http://localhost').searchParams.get('room'));
  if (!clients.has(room)) clients.set(room, new Set());
  const peers = clients.get(room); peers.add(socket);
  socket.send(JSON.stringify({ type: 'init', state: readDoc(room), peers: peers.size }));
  const presence = () => { for (const client of peers) if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify({ type: 'presence', peers: peers.size })); };
  presence();
  socket.on('message', raw => { try { const msg = JSON.parse(raw); if (msg.type !== 'edit') return; const doc = { title: String(msg.state.title || blank.title), html: String(msg.state.html || '') }; for (const client of peers) if (client !== socket && client.readyState === WebSocket.OPEN) client.send(JSON.stringify({ type: 'edit', state: doc })); } catch {} });
  socket.on('close', () => { peers.delete(socket); presence(); if (!peers.size) clients.delete(room); });
});
server.listen(port, '0.0.0.0', () => console.log(`Collaborative Docs running on port ${port}`));
