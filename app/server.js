'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { WebSocketServer } = require('ws');
const QRCode = require('qrcode');
const { Hub } = require('./hub');
const { parseBank, categoryFromFilename } = require('./questions-format');

const PORT = Number(process.env.PORT || 8899);
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const QUESTIONS_DIR = path.join(__dirname, 'questions');
const CUSTOM_FILE = path.join(DATA_DIR, 'custom-questions.json');
const PUBLIC_DIR = path.join(__dirname, 'public');

fs.mkdirSync(DATA_DIR, { recursive: true });

// ---------- questions ----------
function validQ(q) {
  return q && typeof q.q === 'string' && q.q.trim() && Array.isArray(q.options) && q.options.length === 4 &&
    q.options.every(o => typeof o === 'string' && o.trim()) && Number.isInteger(q.answer) && q.answer >= 0 && q.answer <= 3 &&
    new Set(q.options.map(o => o.trim().toLowerCase())).size === 4;
}

let builtIn = [];
function loadBuiltIn() {
  builtIn = [];
  for (const f of fs.readdirSync(QUESTIONS_DIR).filter(f => /\.(json|csv)$/i.test(f)).sort()) {
    try {
      const { questions, errors } = parseBank(fs.readFileSync(path.join(QUESTIONS_DIR, f), 'utf8'), f);
      const fallback = categoryFromFilename(f) || 'General';
      for (const q of questions) builtIn.push({ ...q, category: q.category || fallback });
      if (errors.length) console.warn(`${f}: skipped ${errors.length} bad row(s), e.g. ${errors[0]}`);
    } catch (e) { console.error(`Could not read ${f}:`, e.message); }
  }
  console.log(`Loaded ${builtIn.length} built-in questions`);
}
function loadCustom() {
  try { return JSON.parse(fs.readFileSync(CUSTOM_FILE, 'utf8')).filter(validQ); } catch { return []; }
}
function saveCustom(list) {
  fs.writeFileSync(CUSTOM_FILE + '.tmp', JSON.stringify(list, null, 2));
  fs.renameSync(CUSTOM_FILE + '.tmp', CUSTOM_FILE);
}
let custom = loadCustom();
loadBuiltIn();
const allQuestions = () => builtIn.concat(custom);

// ---------- join URL ----------
function lanAddress() {
  const ifs = os.networkInterfaces();
  const cands = [];
  for (const [name, addrs] of Object.entries(ifs)) {
    if (/^(docker|lxc|veth|br-|virbr|tun|tap|qvs|lo)/i.test(name)) continue;
    for (const a of addrs || []) {
      if (a.family !== 'IPv4' || a.internal) continue;
      const ip = a.address;
      let score = 0;
      if (ip.startsWith('192.168.')) score = 3;
      else if (ip.startsWith('10.') && !ip.startsWith('10.0.3.')) score = 2;
      else if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) score = 1;
      cands.push({ ip, score });
    }
  }
  cands.sort((a, b) => b.score - a.score);
  return cands[0] ? cands[0].ip : 'localhost';
}
const JOIN_URL = (process.env.PUBLIC_URL || `http://${lanAddress()}:${PORT}`).replace(/\/+$/, '');
let qrSvg = '';
QRCode.toString(JOIN_URL, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#14082e', light: '#ffffff' } })
  .then(s => { qrSvg = s; broadcast(); });

// ---------- game ----------
const clients = new Set(); // {ws, role, playerId}
let tvDiag = null; // the TV's latest sound report
const hub = new Hub({ getQuestions: allQuestions, onChange: () => broadcast(), dataDir: DATA_DIR });
// save tonight's money before the container stops (an update restarts it)
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { try { hub.flushLedger(); } catch (e) {} process.exit(0); });
// game night must go on: a bug in one game's timer is logged, not allowed to take the whole server (and everyone's
// phones) down mid-game. Tonight's points are saved straight away just in case.
for (const ev of ['uncaughtException', 'unhandledRejection']) process.on(ev, e => {
  console.error(`[${new Date().toISOString()}] ${ev}:`, e && e.stack || e);
  try { hub.flushLedger(); } catch (x) {}
});

let pending = false;
// changes whenever the app is updated, so open phones and the TV reload themselves onto the new version
const BUILD = String(Date.now());
function broadcast() {
  if (pending) return;
  pending = true;
  setImmediate(() => {
    pending = false;
    for (const c of clients) sendState(c);
  });
}
function categoriesInfo() {
  const counts = {};
  for (const q of allQuestions()) counts[q.category] = (counts[q.category] || 0) + 1;
  return Object.entries(counts).map(([name, count]) => ({ name, count }));
}
function sendState(c) {
  if (c.ws.readyState !== 1) return;
  const join = { joinUrl: JOIN_URL, categories: categoriesInfo() };
  if (c.role === 'tv') join.qrSvg = qrSvg;
  const v = hub.view(c.role === 'player' ? c.playerId : null, join);
  c.ws.send(JSON.stringify({ type: 'state', state: v, build: BUILD }));
}
function send(c, msg) { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(msg)); }

// ---------- http ----------
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.csv': 'text/csv; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.png': 'image/png', '.json': 'application/json', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.apk': 'application/vnd.android.package-archive',
};
const ROUTES = { '/': 'play.html', '/play': 'play.html', '/tv': 'tv.html', '/admin': 'admin.html' };

function readBody(req) {
  return new Promise((resolve, reject) => {
    let b = '';
    req.on('data', d => { b += d; if (b.length > 8e6) { reject(new Error('too big')); req.destroy(); } });
    req.on('end', () => resolve(b));
  });
}
function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  try {
    if (p === '/api/custom' && req.method === 'GET') return json(res, 200, { questions: custom, builtInCount: builtIn.length });
    if (p === '/api/custom' && req.method === 'POST') {
      const body = JSON.parse(await readBody(req) || '{}');
      const items = Array.isArray(body.questions) ? body.questions : [body];
      const clean = [];
      for (const it of items) {
        const q = {
          q: String(it.q || '').trim(), options: (it.options || []).map(o => String(o || '').trim()),
          answer: Number(it.answer), category: String(it.category || 'Family').trim().slice(0, 30) || 'Family',
        };
        if (!validQ(q)) return json(res, 400, { error: 'Each question needs text, 4 different answers and a correct answer.' });
        clean.push(q);
      }
      custom = custom.concat(clean); saveCustom(custom); broadcast();
      return json(res, 200, { ok: true, added: clean.length, total: custom.length });
    }
    if (p === '/api/import' && req.method === 'POST') {
      const body = JSON.parse(await readBody(req) || '{}');
      const { questions, errors } = parseBank(body.text || '', body.filename || '');
      const fallback = String(body.category || '').trim().slice(0, 30) || categoryFromFilename(body.filename) || 'Custom';
      for (const q of questions) if (!q.category) q.category = fallback;
      const cats = {};
      for (const q of questions) cats[q.category] = (cats[q.category] || 0) + 1;
      if (body.dryRun) return json(res, 200, { count: questions.length, errors, categories: cats, preview: questions.slice(0, 300) });
      if (!questions.length) return json(res, 400, { error: errors[0] || 'No questions found.' });
      if (body.mode === 'replace') custom = custom.filter(q => !cats[q.category]);
      const seen = new Set(allQuestions().map(q => q.q.toLowerCase()));
      let dupes = 0;
      const fresh = questions.filter(q => { const k = q.q.toLowerCase(); if (seen.has(k)) { dupes++; return false; } seen.add(k); return true; });
      custom = custom.concat(fresh); saveCustom(custom); broadcast();
      return json(res, 200, { ok: true, added: fresh.length, duplicates: dupes, errors: errors.length, total: custom.length });
    }
    if (p === '/api/export' && req.method === 'GET') {
      const cell = v => /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
      const lines = ['question,correct,wrong1,wrong2,wrong3,category'].concat(custom.map(q => {
        const wrong = q.options.filter((_, i) => i !== q.answer);
        return [q.q, q.options[q.answer], ...wrong, q.category].map(cell).join(',');
      }));
      res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="my-questions.csv"' });
      return res.end('\uFEFF' + lines.join('\r\n'));
    }
    if (p === '/api/custom' && req.method === 'DELETE' && url.searchParams.has('category')) {
      const cat = url.searchParams.get('category');
      const before = custom.length;
      custom = custom.filter(q => q.category !== cat); saveCustom(custom); broadcast();
      return json(res, 200, { ok: true, removed: before - custom.length });
    }
    if (p === '/api/custom' && req.method === 'DELETE') {
      const i = Number(url.searchParams.get('i'));
      if (!(i >= 0 && i < custom.length)) return json(res, 400, { error: 'Not found' });
      custom.splice(i, 1); saveCustom(custom); broadcast();
      return json(res, 200, { ok: true });
    }
    if (p === '/healthz') return json(res, 200, { ok: true, players: hub.players.length, mode: hub.mode, phase: hub.active.phase });
    if (p === '/soundtest') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>TV sound test</title>
<style>body{font-family:system-ui,sans-serif;background:#141c63;color:#fff;padding:18px}button{display:block;width:100%;margin:10px 0;padding:16px;font-size:18px;font-weight:800;border-radius:12px;border:0;background:#ffe14d}pre{white-space:pre-wrap;background:#0b0f3a;padding:10px;border-radius:8px;font-size:12px}</style>
<h2>TV sound test</h2><p>Tap a button and listen to the TV. The TV will also show which test it's playing.</p>
<button onclick="t('beep')">1. Beep (made by the browser)</button>
<button onclick="t('sample')">2. Fanfare recording (Web Audio)</button>
<button onclick="t('media')">3. Fanfare recording (plain audio player)</button>
<button onclick="t('voice')">4. Announcer voice</button>
<button onclick="t('caller')">5. Bingo caller (needs Shield app 1.6)</button>
<pre id="o"></pre>
<script>async function t(k){await fetch('/api/soundtest?kind='+k);setTimeout(async()=>{document.getElementById('o').textContent=JSON.stringify(await (await fetch('/api/diag')).json(),null,1)},2500)}</script>`);
    }
    if (p === '/api/soundtest') {
      const kind = String(url.searchParams.get('kind') || 'beep').slice(0, 10);
      let n = 0; for (const c of clients) if (c.role === 'tv') { send(c, { type: 'soundtest', kind }); n++; }
      return json(res, 200, { sent: n });
    }
    if (p === '/api/diag') return json(res, 200, tvDiag || { note: 'The TV has not reported in yet. Open the game on the TV and wait 10 seconds.' });
    if (p === '/api/racing-ledger') return json(res, 200, hub.racing.last || {});

    const file = ROUTES[p] || p.replace(/^\/+/, '');
    const full = path.normalize(path.join(PUBLIC_DIR, file));
    if (!full.startsWith(PUBLIC_DIR)) { res.writeHead(403); return res.end(); }
    fs.readFile(full, (err, data) => {
      if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(data);
    });
  } catch (e) {
    json(res, 500, { error: e.message });
  }
});

// ---------- websocket ----------
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 256 * 1024 });
wss.on('connection', (ws, req) => {
  const role = new URL(req.url, 'http://x').searchParams.get('role') === 'tv' ? 'tv' : 'player';
  const c = { ws, role, playerId: null, alive: true };
  clients.add(c);
  ws.on('pong', () => { c.alive = true; });
  sendState(c);

  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object' || typeof m.type !== 'string') return;
    try { handle(c, m); } catch (e) { console.error(`Message "${m.type}" failed:`, e && e.stack || e); }
  });
  function handle(c, m) {
    const who = c.role === 'tv' ? 'tv' : c.playerId;
    // while the game's paused, nobody can play a move
    if (hub.paused && ['bet', 'dab', 'claim', 'buy', 'bjBet', 'bjAct', 'bjDeal', 'hlPick', 'answer', 'passTo', 'buzz', 'start', 'playAgain', 'pickGame', 'addBot'].includes(m.type)) return;
    switch (m.type) {
      case 'join': {
        if (c.role !== 'player') return;
        const r = hub.join(m);
        if (r.error) return send(c, { type: 'error', error: r.error });
        // detach any older socket for this player
        for (const o of clients) if (o !== c && o.playerId === r.player.id) { o.playerId = null; try { o.ws.close(); } catch {} }
        c.playerId = r.player.id;
        send(c, { type: 'joined', token: r.player.token, id: r.player.id });
        sendState(c);
        break;
      }
      case 'leave': if (c.playerId) { hub.leave(c.playerId); c.playerId = null; sendState(c); } break;
      case 'bet': if (c.playerId && hub.mode === 'racing') hub.racing.bet(c.playerId, m.horse); break;
      case 'pickGame': if (who) hub.pickGame(who, m.game); break;
      case 'dab': if (c.playerId && hub.mode === 'bingo') hub.bingo.dab(c.playerId, m.n); break;
      case 'claim': if (c.playerId && hub.mode === 'bingo') hub.bingo.claim(c.playerId); break;
      case 'buy': if (c.playerId && hub.mode === 'bingo') hub.bingo.buy(c.playerId, m.n, m.ready); break;
      case 'bjBet': if (c.playerId && hub.mode === 'blackjack') hub.blackjack.placeBet(c.playerId, m.amount, m.ready); break;
      case 'bjAct': if (c.playerId && hub.mode === 'blackjack') hub.blackjack.act(c.playerId, m.act); break;
      case 'bjDeal': if (who && hub.mode === 'blackjack') hub.blackjack.dealNow(who); break;
      case 'hlPick': if (c.playerId && hub.mode === 'hilo') hub.hilo.pick(c.playerId, m.choice); break;
      case 'toLobby': if (who) hub.toLobby(who); break;
      case 'answer':
        if (c.playerId && hub.mode === 'quiz') hub.quiz.answer(c.playerId, m.choice);
        break;
      case 'passTo': if (c.playerId && hub.quiz.passBombTo) hub.quiz.passBombTo(c.playerId, m.to); break;
      case 'buzz': if (c.playerId) hub.quiz.buzzIn(c.playerId); break;
      case 'profile': if (c.playerId) hub.updateProfile(c.playerId, m); break;
      case 'addBot': if (who) hub.addBot(who); break;
      case 'start': if (who) hub.start(who, m.settings || {}); break;
      case 'playAgain': if (who) hub.playAgain(who); break;
      case 'skipStep': if (who) hub.skipStep(who); break;
      case 'endGame': if (who && hub.active) { if (hub.allowed(who)) hub.unpause(); hub.active.endGame(who); } break;
      case 'pause': if (who) hub.pause(who); break;
      case 'resume': if (who) hub.resume(who); break;
      case 'resetMoney': if (who) hub.resetMoney(who); break;
      case 'pit': if (who) hub.pit(who, m); break;
      case 'endNight': if (who) hub.endNight(who); break;
      case 'reopenNight': if (who) hub.reopenNight(who); break;
      case 'setNight': if (who) hub.setNight(who, m.mode); break;
      case 'setSplit': if (who) hub.setSplit(who, m.split); break;
      case 'mergeWallet': if (who) hub.mergeWallet(who, m.from, m.to); break;
      case 'removeWallet': if (who) hub.removeWallet(who, m.id); break;
      case 'kick': {
        if (!c.playerId) return;
        const gone = hub.kick(c.playerId, m.id);
        if (gone) for (const o of clients) if (o.playerId === gone.id) { send(o, { type: 'kicked' }); o.playerId = null; }
        break;
      }
      case 'ping': send(c, { type: 'pong', t: m.t }); break;
      case 'diag': if (c.role === 'tv' && m.diag && typeof m.diag === 'object') tvDiag = { at: new Date().toISOString(), ...m.diag }; break;
    }
  }

  ws.on('close', () => {
    clients.delete(c);
    if (c.playerId && ![...clients].some(o => o.playerId === c.playerId)) hub.setConnected(c.playerId, false);
  });
});

// heartbeat so dropped phones show as disconnected
setInterval(() => {
  for (const c of clients) {
    if (!c.alive) { try { c.ws.terminate(); } catch {} continue; }
    c.alive = false; try { c.ws.ping(); } catch {}
  }
}, 10000);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Quiz Showdown running on port ${PORT}`);
  console.log(`  Phones join at: ${JOIN_URL}`);
  console.log(`  TV screen:      ${JOIN_URL}/tv`);
  console.log(`  Add questions:  ${JOIN_URL}/admin`);
});
