const http = require('http');
const { WebSocketServer, WebSocket } = require('ws');
const { load, save, cleanRoom } = require('../lib/doc-store');

const server = http.createServer((req, res) => { res.writeHead(426, { 'Content-Type': 'text/plain' }); res.end('Upgrade to WebSocket required'); });
const wss = new WebSocketServer({ noServer: true });
const rooms = new Map();
server.on('upgrade', (req, socket, head) => {
  wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws, req));
});
wss.on('connection', async (ws, req) => {
  const room = cleanRoom(new URL(req.url, 'https://local.invalid').searchParams.get('room'));
  if (!rooms.has(room)) rooms.set(room, new Set());
  const peers = rooms.get(room); peers.add(ws);
  const sendPresence = () => { for (const peer of peers) if (peer.readyState === WebSocket.OPEN) peer.send(JSON.stringify({ type: 'presence', peers: peers.size })); };
  try { ws.send(JSON.stringify({ type: 'init', state: await load(room), peers: peers.size })); } catch (error) { ws.send(JSON.stringify({ type: 'error', message: error.message })); }
  sendPresence();
  ws.on('message', async raw => {
    try { const msg = JSON.parse(raw); if (msg.type !== 'edit' || !msg.state) return; const state = { title: String(msg.state.title || 'Untitled document'), html: String(msg.state.html || '') }; await save(room, state); for (const peer of peers) if (peer !== ws && peer.readyState === WebSocket.OPEN) peer.send(JSON.stringify({ type: 'edit', state })); }
    catch (error) { ws.send(JSON.stringify({ type: 'error', message: error.message })); }
  });
  ws.on('close', () => { peers.delete(ws); sendPresence(); if (!peers.size) rooms.delete(room); });
});
module.exports = server;
