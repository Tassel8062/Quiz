'use strict';
// The hub: one set of players, shared by Quiz Showdown and Derby Day (horse racing).
const path = require('path');
const fs = require('fs');
const { Clock } = require('./clock');
const { Game, COLOURS, AVATARS, SOUNDS } = require('./game');
const { RacingGame } = require('./racing');
const { BingoGame } = require('./bingo');
const { BlackjackGame } = require('./blackjack');

const GAMES = [
  { id: 'quiz', name: 'Quiz Showdown', emoji: '🎤', tagline: 'Buzz in, beat the bomb, win the crown' },
  { id: 'racing', name: 'Derby Day', emoji: '🏇', tagline: 'Back a horse, share the pot, settle up at the end' },
  { id: 'bingo', name: 'Eyes Down Bingo', emoji: '🎱', tagline: 'Balls on the telly, dab your card, shout house' },
  { id: 'blackjack', name: 'Blackpool Blackjack', emoji: '🃏', tagline: 'Beat the dealer to 21; what the dealer wins rolls over' },
];

// the end of a money night: the top three share the whole pot (or everyone just keeps their balance)
const SPLITS = { '50/30/20': [50, 30, 20], '60/30/10': [60, 30, 10], '70/20/10': [70, 20, 10], keep: null };
const DEFAULT_SPLIT = '50/30/20';
// share the pot by finishing place; players level on up/down share their places' cut equally; odd pence go to the top
function shareOut(rows, pot, split) {
  const pct = SPLITS[split];
  const out = new Map(rows.map(r => [r.id, { gets: pct ? 0 : r.balance, place: null }]));
  const ranked = rows.filter(r => r.pitIn > 0).sort((a, b) => (b.balance - b.pitIn) - (a.balance - a.pitIn));
  // places (1st, 2nd, =3rd…) by up/down
  if (ranked.every(r => r.balance === r.pitIn)) return pct ? evenOut(rows, pot, out) : out;
  ranked.forEach((r, i) => { const prev = ranked[i - 1]; out.get(r.id).place = prev && prev.balance - prev.pitIn === r.balance - r.pitIn ? out.get(prev.id).place : i + 1; });
  if (!pct || !ranked.length) return out;
  const n = Math.min(3, ranked.length), w = pct.slice(0, n), tot = w.reduce((s, x) => s + x, 0);
  const cut = w.map(x => Math.floor(pot * x / tot));
  cut[0] += pot - cut.reduce((s, x) => s + x, 0);
  for (let i = 0; i < ranked.length;) {
    let j = i; while (j + 1 < ranked.length && ranked[j + 1].balance - ranked[j + 1].pitIn === ranked[i].balance - ranked[i].pitIn) j++;
    const share = cut.slice(i, j + 1).reduce((s, x) => s + x, 0), k = j - i + 1, each = Math.floor(share / k);
    for (let q = i; q <= j; q++) out.get(ranked[q].id).gets = each + (q === i ? share - each * k : 0);
    i = j + 1;
  }
  return out;
}

// nobody's up or down yet: no places, and the pot would go back evenly
function evenOut(rows, pot, out) {
  const r = rows.filter(x => x.pitIn > 0); r.forEach(x => { out.get(x.id).gets = x.pitIn; });
  return out;
}

class Hub {
  constructor({ getQuestions, onChange: notify, dataDir }) {
    this.registry = { list: [] };
    dataDir = dataDir || path.join(__dirname, 'data');
    this.clock = new Clock(); // one clock for every game, so the remote's pause freezes whatever's on
    const onChange = () => { this.trackMoney(); notify(); };
    this.onChange = onChange;
    this.ledgerFile = path.join(dataDir, 'night-money.json');
    this.ledger = this.loadLedger();
    const clock = this.clock;
    // tonight's pit: what each player can still stake (null when there's no pit, so games use their own buy-ins)
    const funds = id => this.funds(id);
    this.quiz = new Game({ getQuestions, onChange, registry: this.registry, clock, funds });
    this.racing = new RacingGame({ registry: this.registry, onChange, dataDir, clock, funds });
    this.bingo = new BingoGame({ registry: this.registry, onChange, dataDir, clock, funds });
    // the dealer's rollover lasts the whole night (a fun night keeps its own pretend one)
    this.funRoll = 0;
    const rollover = { get: () => (this.night === 'money' ? this.ledger.rollover || 0 : this.funRoll),
      set: v => { if (this.night === 'money') { this.ledger.rollover = v; this.saveLedger(); } else this.funRoll = v; } };
    this.blackjack = new BlackjackGame({ registry: this.registry, onChange, dataDir, clock, funds, rollover });
    this.mode = 'quiz';
    this.quiz.resetToLobby();
  }
  get players() { return this.registry.list; }
  get active() { return { racing: this.racing, bingo: this.bingo, blackjack: this.blackjack }[this.mode] || this.quiz; }
  host() { return this.players.find(p => p.connected && !p.bot) || this.players.find(p => !p.bot) || null; }
  isHost(id) { const h = this.host(); return !!h && h.id === id; }
  allowed(who) { return who === 'tv' || this.isHost(who); }
  idle() { const a = this.active; return a.phase === 'lobby' || a.phase === 'gameOver'; }

  // ---------- pause (the remote's Back button, or the host's phone) ----------
  get paused() { return this.clock.paused; }
  canPause() { return !['lobby', 'gameOver', 'settle'].includes(this.active.phase); }
  pause(who) { if (!this.allowed(who) || this.paused || !this.canPause()) return; this.clock.pause(); this.pausedBy = who === 'tv' ? 'tv' : 'host'; this.onChange(); }
  resume(who) { if (!this.allowed(who) || !this.paused) return; this.clock.resume(); this.onChange(); }
  unpause() { if (this.paused) this.clock.resume(); }

  // ---------- the night's money: a running total across every money game ----------
  // Every money game reports what each player has put in and what they'd get back. Each game (or bingo night)
  // is one "session"; the night's total is the sum of every session, saved to disk so a restart keeps it.
  loadLedger() {
    try { const d = JSON.parse(fs.readFileSync(this.ledgerFile, 'utf8')); if (d && d.sessions) return { since: d.since, sessions: d.sessions, cleared: d.cleared || [], wallets: d.wallets || {}, closed: d.closed || null, night: d.night || null, aliases: d.aliases || {}, split: d.split || DEFAULT_SPLIT, rollover: d.rollover || 0 }; } catch (e) {}
    return { since: new Date().toISOString(), sessions: {}, cleared: [], wallets: {}, closed: null, night: null, split: DEFAULT_SPLIT, rollover: 0 };
  }
  saveLedger() {
    clearTimeout(this.ledgerTimer);
    this.ledgerDirty = true;
    this.ledgerTimer = setTimeout(() => this.flushLedger(), 500);
  }
  // write it now (also on shut-down, so an update never loses the last change)
  flushLedger() {
    clearTimeout(this.ledgerTimer);
    if (!this.ledgerDirty) return;
    try { fs.writeFileSync(this.ledgerFile + '.tmp', JSON.stringify(this.ledger, null, 1)); fs.renameSync(this.ledgerFile + '.tmp', this.ledgerFile); this.ledgerDirty = false; }
    catch (e) { console.error('Could not save the night\'s money:', e.message); }
  }
  trackMoney() {
    if (!this.ledger || this.ledger.night !== 'money') return; // just for fun: nothing's counted
    let changed = false;
    for (const [id, g] of [['quiz', this.quiz], ['racing', this.racing], ['bingo', this.bingo], ['blackjack', this.blackjack]]) {
      if (!g || !g.sessionId || this.ledger.cleared.includes(g.sessionId) || !g.money) continue;
      const rows = g.money(); if (!rows.length) continue;
      const players = {}, al = this.ledger.aliases || {};
      for (const r of rows) { const id = al[r.id] || r.id, x = players[id]; if (x) { x.paid += r.paid; x.back += r.back; } else players[id] = { name: r.name, avatar: r.avatar, colour: r.colour, paid: r.paid, back: r.back }; }
      const json = JSON.stringify(players), cur = this.ledger.sessions[g.sessionId];
      if (cur && cur.json === json) continue;
      this.ledger.sessions[g.sessionId] = { game: id, at: cur ? cur.at : new Date().toISOString(), players, json };
      changed = true;
    }
    if (changed) this.saveLedger();
  }
  // ---------- the pit: everyone puts money in once, every game plays from it, the host pays out at the end ----------
  // tonight: 'money' or 'fun' (the host's phone asks at the start of the night; null = not chosen yet)
  get night() { return this.ledger.night; }
  setNight(who, mode) {
    if (!this.allowed(who) || !['money', 'fun'].includes(mode) || this.active.phase !== 'lobby') return;
    this.ledger.night = mode; this.saveLedger(); this.onChange();
  }
  get pitOn() { return this.night === 'money' && Object.keys(this.ledger.wallets).length > 0; }
  netFor(id) { let n = 0; for (const s of Object.values(this.ledger.sessions)) { const r = s.players[id]; if (r) n += r.back - r.paid; } return n; }
  funds(id) {
    if (!this.pitOn) return null;
    if (this.ledger.closed) return 0;
    const w = this.ledger.wallets[id]; if (!w) return 0;
    return Math.max(0, w.pitIn + this.netFor(id));
  }
  // a player puts money in the pit (or tops up); the host (or the TV) can correct anyone's amount
  pit(who, m) {
    if (this.ledger.closed || this.night !== 'money' || !this.allowed(who)) return;
    const target = m.id, p = this.players.find(x => x.id === target);
    if (!p || p.bot) return;
    const w = this.ledger.wallets[target] || (this.ledger.wallets[target] = { name: p.name, avatar: p.avatar, colour: p.colour, pitIn: 0, at: new Date().toISOString() });
    if (m.set != null) { const v = Math.round(Number(m.set)); if (!(v >= 0 && v <= 20000)) return; w.pitIn = v; }
    else { const add = Math.round(Number(m.add) || 0); if (!add || Math.abs(add) > 10000) return; w.pitIn = Math.max(0, w.pitIn + add); } w.name = p.name; w.avatar = p.avatar; w.colour = p.colour;
    if (!w.pitIn && !Object.values(this.ledger.sessions).some(s => s.players[target])) delete this.ledger.wallets[target];
    this.saveLedger(); this.onChange();
  }
  // the end of the night: everyone's balance is frozen and shown as the pay-out
  endNight(who) {
    if (!this.allowed(who) || this.active.phase !== 'lobby' || !this.pitOn) return;
    this.ledger.closed = { at: new Date().toISOString() };
    this.saveLedger(); this.onChange();
  }
  setSplit(who, split) {
    if (!this.allowed(who) || !(split in SPLITS) || this.ledger.closed) return;
    this.ledger.split = split; this.saveLedger(); this.onChange();
  }
  reopenNight(who) { if (!this.allowed(who) || !this.ledger.closed) return; this.ledger.closed = null; this.saveLedger(); this.onChange(); }

  moneyTotals() {
    const by = new Map();
    for (const [id, w] of Object.entries(this.ledger.wallets)) by.set(id, { id, name: w.name, avatar: w.avatar, colour: w.colour, paid: 0, back: 0, pitIn: w.pitIn, games: { quiz: 0, racing: 0, bingo: 0, blackjack: 0 } });
    for (const s of Object.values(this.ledger.sessions)) {
      for (const [id, r] of Object.entries(s.players)) {
        const live = this.players.find(p => p.id === id);
        let t = by.get(id);
        if (!t) { t = { id, name: r.name, avatar: r.avatar, colour: r.colour, paid: 0, back: 0, pitIn: 0, games: { quiz: 0, racing: 0, bingo: 0, blackjack: 0 } }; by.set(id, t); }
        if (live) { t.name = live.name; t.avatar = live.avatar; t.colour = live.colour; }
        t.paid += r.paid; t.back += r.back; t.games[s.game] = (t.games[s.game] || 0) + r.back - r.paid;
      }
    }
    for (const t of by.values()) { const live = this.players.find(p => p.id === t.id); if (live) { t.name = live.name; t.avatar = live.avatar; t.colour = live.colour; } }
    return [...by.values()].map(t => ({ ...t, net: t.back - t.paid, balance: t.pitIn + t.back - t.paid })).sort((a, b) => b.net - a.net || a.name.localeCompare(b.name));
  }
  // clear tonight's running total (main menu only, so nothing's mid-game)
  resetMoney(who) {
    if (!this.allowed(who) || this.active.phase !== 'lobby') return;
    for (const g of [this.quiz, this.racing, this.bingo, this.blackjack]) {
      if (g.sessionId) this.ledger.cleared.push(g.sessionId);
      g.last = null; try { fs.unlinkSync(g.file); } catch (e) {}
    }
    this.ledger = { since: new Date().toISOString(), sessions: {}, cleared: this.ledger.cleared.slice(-50), wallets: {}, closed: null, night: null, split: this.ledger.split || DEFAULT_SPLIT, rollover: 0 };
    this.funRoll = 0;
    this.saveLedger();
    this.onChange();
  }

  // joining: if your name matches someone in tonight's pot who isn't here any more (the server was updated, or a
  // phone lost its sign-in), you carry on as them rather than turning up as a second you
  join(m) {
    const before = new Set(this.players.map(p => p.id));
    const r = this.quiz.join(m);
    if (r.player && !before.has(r.player.id) && this.night === 'money') {
      const old = this.orphanFor(r.player.name);
      if (old) r.player.id = old;
    }
    return r;
  }
  ledgerIds() {
    const ids = new Map();
    for (const s of Object.values(this.ledger.sessions)) for (const [id, x] of Object.entries(s.players)) ids.set(id, x.name);
    for (const [id, w] of Object.entries(this.ledger.wallets)) ids.set(id, w.name);
    return ids;
  }
  orphanFor(name) {
    const here = new Set(this.players.map(p => p.id)), nm = String(name || '').toLowerCase();
    const c = [...this.ledgerIds()].filter(([id, n]) => !here.has(id) && String(n).toLowerCase() === nm).map(([id]) => id);
    return c.find(id => this.ledger.wallets[id]) || c[0] || null;
  }
  // the host tidies up the pot: an old entry for someone who's not here gets merged into the player who is
  // (keeping their games' money), or removed if it never played a game
  mergeWallet(who, from, to) {
    if (!this.allowed(who) || this.ledger.closed || !this.idle() || from === to) return;
    if (this.players.some(p => p.id === from) || !this.players.some(p => p.id === to && !p.bot)) return;
    const L = this.ledger;
    for (const s of Object.values(L.sessions)) {
      const a = s.players[from]; if (!a) continue;
      const b = s.players[to];
      if (b) { b.paid += a.paid; b.back += a.back; } else s.players[to] = a;
      delete s.players[from]; s.json = null;
    }
    const wf = L.wallets[from], p = this.players.find(x => x.id === to);
    if (wf) {
      const wt = L.wallets[to] || (L.wallets[to] = { name: p.name, avatar: p.avatar, colour: p.colour, pitIn: 0, at: wf.at });
      if (!wt.pitIn) wt.pitIn = wf.pitIn; // if both had money entered, the one who's here keeps theirs (check it after)
      delete L.wallets[from];
    }
    (L.aliases || (L.aliases = {}))[from] = to;
    this.saveLedger(); this.onChange();
  }
  removeWallet(who, id) {
    if (!this.allowed(who) || this.ledger.closed || this.players.some(p => p.id === id)) return;
    if (Object.values(this.ledger.sessions).some(s => s.players[id])) return; // played games: merge instead
    delete this.ledger.wallets[id]; this.saveLedger(); this.onChange();
  }
  setConnected(id, v) { this.quiz.setConnected(id, v); if (this.mode !== 'quiz') this.active.setConnected(id, v); }
  kick(by, id) { const p = this.quiz.kick(by, id); if (p) this.racing.onGone(p.id); return p; }
  leave(id) { this.quiz.leave(id); this.racing.onGone(id); }
  updateProfile(id, m) { this.quiz.updateProfile(id, m); }
  addBot(who) { if (this.mode === 'quiz') this.quiz.addBot(who); }
  start(who, settings) {
    if (!this.night) return; // money or just for fun? the host's phone asks first
    settings = { ...(settings || {}) };
    if (this.night === 'fun') { settings.stake = 0; settings.price = 0; } // no quiz stake or bingo card money; Derby and Blackjack use pretend money
    // on a pit night, money games need someone with money left (and not once the night's been ended)
    if (this.mode !== 'quiz' && this.pitOn && (this.ledger.closed || !this.players.some(p => !p.bot && this.funds(p.id) > 0))) return;
    this.active.start(who, settings);
  }

  pickGame(who, id) {
    if (!this.allowed(who) || !GAMES.some(g => g.id === id) || id === this.mode || !this.idle()) return;
    this.unpause();
    this.active.resetToLobby();
    for (const p of this.players) p.score = 0;
    this.mode = id;
    this.active.resetToLobby();
    this.onChange();
  }

  // from the end-of-game screen back to the lobby (the remote's Back button)
  toLobby(who) {
    if (!this.allowed(who) || !['gameOver', 'settle'].includes(this.active.phase)) return;
    this.unpause();
    for (const p of this.players) p.score = 0;
    if (this.active.toLobby) return this.active.toLobby();
    this.active.resetToLobby();
    this.onChange();
  }

  view(forId, joinInfo) {
    const common = { colours: COLOURS, avatars: AVATARS, sounds: SOUNDS, games: GAMES, minPlayers: 1, hostId: this.host() ? this.host().id : null };
    const v = this.mode !== 'quiz'
      ? { ...common, ...this.active.view(forId), mode: this.mode, ...(joinInfo || {}) }
      : { ...common, game: 'quiz', ...this.quiz.view(forId, null), mode: 'quiz', ...(joinInfo || {}) };
    v.paused = this.paused; v.pausedBy = this.paused ? this.pausedBy : null; v.canPause = this.canPause();
    const totals = this.moneyTotals();
    v.night = this.night; v.fun = this.night === 'fun';
    v.nightMoney = this.night === 'money' && totals.length ? { since: this.ledger.since, players: totals, pit: this.pitOn, closed: !!this.ledger.closed,
      pitTotal: totals.reduce((s, t) => s + t.pitIn, 0), split: this.ledger.split || DEFAULT_SPLIT, splits: Object.keys(SPLITS), rollover: this.ledger.rollover || 0 } : null;
    if (v.nightMoney) {
      // what everyone would get if the night ended now (top three share the pot, or everyone keeps their balance)
      const sh = shareOut(totals, v.nightMoney.pitTotal, this.pitOn ? v.nightMoney.split : 'keep');
      for (const t of totals) Object.assign(t, sh.get(t.id));
      v.nightMoney.payout = totals.reduce((s, t) => s + t.gets, 0);
    }
    if (forId && this.pitOn) v.myFunds = this.funds(forId);
    if (forId) {
      v.youId = forId;
      v.isHost = this.isHost(forId);
      if (!this.players.some(p => p.id === forId)) v.kicked = true;
    }
    return v;
  }
}

module.exports = { Hub, GAMES, shareOut, SPLITS };
