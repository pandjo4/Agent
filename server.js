// Agent Avenue: Infinity Edition — server bez ovisnosti (Node >= 18).
// HTTP + Server-Sent Events (server -> klijent) + POST (klijent -> server).
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const G = require('./public/game.js');
const bot = require('./bot.js');

const PORT = process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.json': 'application/json' };

const rooms = new Map();

function makeCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  for (;;) {
    let c = '';
    for (let i = 0; i < 4; i++) c += A[Math.floor(Math.random() * A.length)];
    if (!rooms.has(c)) return c;
  }
}
const cleanName = (n, fb) => (String(n || '').replace(/[<>]/g, '').trim().slice(0, 16) || fb);

function createRoom(name, withBot) {
  const room = {
    code: makeCode(),
    seats: [{ name: cleanName(name, 'Agent 1'), token: crypto.randomBytes(12).toString('hex'), bot: false }, null],
    state: null, clients: new Set(), v: 0, last: Date.now(), rematch: [false, false], timer: null, games: 0
  };
  rooms.set(room.code, room);
  if (withBot) { room.seats[1] = { name: 'Agent Bot 🤖', token: null, bot: true }; startGame(room); }
  return room;
}

function startGame(room) {
  room.games++;
  const start = room.games === 1 ? undefined : (room.games % 2 === 0 ? 1 : 0);
  room.state = G.newGame(room.seats.map((s) => s.name), start);
  room.rematch = [false, false];
  changed(room);
}

function viewOf(room, seat) {
  const base = {
    code: room.code, you: seat, started: !!room.state, names: room.seats.map((s) => (s ? s.name : null)),
    online: room.seats.map((s, i) => !!s && (s.bot || [...room.clients].some((c) => c.seat === i))),
    vsBot: !!(room.seats[1] && room.seats[1].bot), rematch: room.rematch
  };
  if (room.state) base.game = G.viewFor(room.state, seat);
  return base;
}

function broadcast(room) {
  for (const c of room.clients) {
    try { c.res.write(`event: state\ndata: ${JSON.stringify(viewOf(room, c.seat))}\n\n`); } catch (e) { /* zatvorena veza */ }
  }
}

function changed(room) {
  room.v++; room.last = Date.now();
  broadcast(room);
  scheduleBot(room);
}

function scheduleBot(room) {
  clearTimeout(room.timer);
  if (!room.state || room.state.over) return;
  const botSeat = room.seats.findIndex((s) => s && s.bot);
  if (botSeat < 0) return;
  const action = bot.decide(room.state, botSeat);
  if (!action) return;
  const v = room.v;
  const delay = action.type === 'recruit' ? 1500 : 1100;
  room.timer = setTimeout(() => {
    if (room.v !== v || !room.state || room.state.over) return;
    const r = G.act(room.state, botSeat, action);
    if (r.error) console.error('bot greška:', r.error, action);
    changed(room);
  }, delay);
}

// ---------- HTTP ----------
function readBody(req) {
  return new Promise((resolve, reject) => {
    let b = '';
    req.on('data', (d) => { b += d; if (b.length > 20000) { reject(new Error('prevelik zahtjev')); req.destroy(); } });
    req.on('end', () => { try { resolve(b ? JSON.parse(b) : {}); } catch (e) { reject(e); } });
  });
}
const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
function seatOf(room, token) { return token ? room.seats.findIndex((s) => s && s.token === token) : -1; }

async function api(req, res, url) {
  if (url.pathname === '/api/check' && req.method === 'GET') {
    const room = rooms.get((url.searchParams.get('code') || '').toUpperCase());
    return room && seatOf(room, url.searchParams.get('token')) >= 0 ? json(res, 200, { ok: true }) : json(res, 404, { error: 'nema sobe' });
  }
  if (url.pathname === '/api/events' && req.method === 'GET') {
    const room = rooms.get((url.searchParams.get('code') || '').toUpperCase());
    const seat = room ? seatOf(room, url.searchParams.get('token')) : -1;
    if (!room || seat < 0) return json(res, 404, { error: 'Soba ne postoji ili je istekla.' });
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write('retry: 2000\n\n');
    const client = { seat, res };
    room.clients.add(client);
    res.write(`event: state\ndata: ${JSON.stringify(viewOf(room, seat))}\n\n`);
    broadcast(room); // javi drugom igraču da je ovaj online
    const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch (e) { /* */ } }, 15000);
    req.on('close', () => { clearInterval(ping); room.clients.delete(client); broadcast(room); });
    return;
  }
  if (req.method !== 'POST') return json(res, 405, { error: 'Metoda nije dozvoljena.' });
  let body;
  try { body = await readBody(req); } catch (e) { return json(res, 400, { error: 'Neispravan zahtjev.' }); }

  if (url.pathname === '/api/create') {
    const room = createRoom(body.name, !!body.bot);
    return json(res, 200, { code: room.code, token: room.seats[0].token, seat: 0 });
  }
  if (url.pathname === '/api/join') {
    const room = rooms.get(String(body.code || '').toUpperCase());
    if (!room) return json(res, 404, { error: 'Soba s tim kodom ne postoji.' });
    if (room.seats[1]) return json(res, 400, { error: 'Soba je već puna.' });
    room.seats[1] = { name: cleanName(body.name, 'Agent 2'), token: crypto.randomBytes(12).toString('hex'), bot: false };
    if (room.seats[1].name === room.seats[0].name) room.seats[1].name += ' (2)';
    startGame(room);
    return json(res, 200, { code: room.code, token: room.seats[1].token, seat: 1 });
  }
  const room = rooms.get(String(body.code || '').toUpperCase());
  const seat = room ? seatOf(room, body.token) : -1;
  if (!room || seat < 0) return json(res, 404, { error: 'Soba ne postoji ili je istekla.' });

  if (url.pathname === '/api/action') {
    if (!room.state) return json(res, 400, { error: 'Igra još nije počela.' });
    const r = G.act(room.state, seat, body.action);
    if (r.error) return json(res, 400, r);
    changed(room);
    return json(res, 200, { ok: true });
  }
  if (url.pathname === '/api/rematch') {
    if (!room.state || !room.state.over) return json(res, 400, { error: 'Igra još traje.' });
    room.rematch[seat] = true;
    room.seats.forEach((s, i) => { if (s && s.bot) room.rematch[i] = true; });
    if (room.rematch[0] && room.rematch[1]) startGame(room); else changed(room);
    return json(res, 200, { ok: true });
  }
  return json(res, 404, { error: 'Nepoznata ruta.' });
}

function serveStatic(req, res, url) {
  let p = decodeURIComponent(url.pathname);
  if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(PUBLIC, p));
  if (!file.startsWith(PUBLIC + path.sep) && file !== PUBLIC) { res.writeHead(403); return res.end('Zabranjeno'); }
  fs.readFile(file, (e, data) => {
    if (e) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Nije pronađeno'); }
    const ext = path.extname(file);
    const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': p.startsWith('/assets/') ? 'public, max-age=604800' : 'no-cache' };
    if (/^\.(html|js|css|svg|json)$/.test(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
      headers['Content-Encoding'] = 'gzip'; headers.Vary = 'Accept-Encoding';
      res.writeHead(200, headers); return res.end(zlib.gzipSync(data));
    }
    res.writeHead(200, headers);
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/healthz') { res.writeHead(200); return res.end('ok'); }
  if (url.pathname.startsWith('/api/')) return api(req, res, url).catch((e) => { console.error(e); try { json(res, 500, { error: 'Greška servera.' }); } catch (x) { /* */ } });
  return serveStatic(req, res, url);
});

setInterval(() => { // čišćenje starih soba
  const now = Date.now();
  for (const [code, r] of rooms) if (now - r.last > 12 * 3600 * 1000 && r.clients.size === 0) { clearTimeout(r.timer); rooms.delete(code); }
}, 600000).unref();

if (require.main === module) server.listen(PORT, () => console.log(`Agent Avenue server radi na portu ${PORT}`));
module.exports = { server, rooms };
