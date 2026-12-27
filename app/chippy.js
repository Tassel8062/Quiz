'use strict';
const { Clock } = require('./clock');
// Chippy Link: a hold & spin slot machine, played in turns. The reels are on the TV; whoever's turn it is
// presses SPIN on their phone. Everyone's buy-in goes into one pot; everyone gets the same number of spins;
// every win is paid out of the pot and kept by the winner. When the spins run out (or the pot's cleaned out),
// whatever's left in the pot is shared back equally. Money in always equals money out, to the penny.
const fs = require('fs');
const path = require('path');
const M = require('./chippy-maths');

const SCALE = Number(process.env.TIME_SCALE || 1);
const T = { turnIntro: 2600, spin: 2700, tease: 2200, noWin: 900, win: 2600, bigWin: 4200, featureIntro: 3500, respin: 1700, respinGap: 700, featureEnd: 5000, idle: 15000, respinIdle: 6000 };
if (SCALE !== 1) for (const k of Object.keys(T)) T[k] = Math.round(T[k] * SCALE);
// jackpots are a share of the whole kitty (everyone's buy-ins), so they grow with the number of players,
// with a floor in bets so they're never tiny; always capped by what's left in the pot
const JACKPOT_SHARE = { MINI: 0.04, MINOR: 0.10, MAJOR: 0.25, GRAND: 0.5 };
const JACKPOT_FLOOR = { MINI: 10, MINOR: 25, MAJOR: 60, GRAND: 150 };

class ChippyGame {
  constructor({ registry, onChange, dataDir, clock, funds }) {
    this.clock = clock || new Clock();
    this.funds = funds || (() => null); // tonight's pit: what a player can still stake (null = no pit)
    this.registry = registry;
    this.onChange = onChange;
    this.file = path.join(dataDir || path.join(__dirname, 'data'), 'chippy-ledger.json');
    this.settings = { buyIn: 1000, value: 20, perTurn: 3 };
    this.timer = null; this.idleTimer = null;
    this.last = this.loadLast();
    this.resetToLobby();
  }
  get players() { return this.registry.list; }
  now() { return this.clock.now(); }
  changed() { this.onChange(); }
  player(id) { return this.players.find(p => p.id === id); }
  humans() { return this.players.filter(p => !p.bot); }
  host() { return this.players.find(p => p.connected && !p.bot) || this.players.find(p => !p.bot) || null; }
  isHost(id) { const h = this.host(); return !!h && h.id === id; }
  allowed(who) { return who === 'tv' || this.isHost(who); }
  clearTimers() { this.clock.clearTimeout(this.timer); this.clock.clearTimeout(this.idleTimer); this.timer = this.idleTimer = null; }
  schedule(ms, fn) { this.clock.clearTimeout(this.timer); this.timer = this.clock.setTimeout(() => { this.timer = null; fn(); }, ms); }
  idle(ms, fn) { this.clock.clearTimeout(this.idleTimer); this.idleTimer = this.clock.setTimeout(() => { this.idleTimer = null; fn(); }, ms); }

  resetToLobby() {
    this.clearTimers();
    this.phase = 'lobby'; this.stage = null;
    this.bank = new Map(); // id -> { id, name, avatar, colour, paid, won, spins, biggest, features, jackpots: [], share }
    this.pot = 0; this.order = []; this.turn = -1; this.turnLeft = 0; this.current = null;
    this.grid = null; this.win = null; this.feature = null; this.spinId = 0; this.endReason = null; this.leftover = 0;
    this.ticker = []; // recent big moments
  }

  // ---------- money ----------
  bets(x) { return Math.round(x * this.settings.value); } // bets -> pence
  jackpots() {
    const pot = this.pot;
    const kitty = [...this.bank.values()].reduce((a, x) => a + x.paid, 0), out = {};
    for (const k of Object.keys(JACKPOT_SHARE)) out[k] = Math.min(pot, Math.max(this.bets(JACKPOT_FLOOR[k]), Math.round(kitty * JACKPOT_SHARE[k])));
    return out;
  }
  pay(id, pence) {
    const amt = Math.max(0, Math.min(this.pot, Math.round(pence)));
    this.pot -= amt;
    const a = this.bank.get(id); if (a) { a.won += amt; a.biggest = Math.max(a.biggest, amt); }
    return amt;
  }
  save(final) {
    const data = { at: new Date().toISOString(), finished: !!final, pot: this.pot, accounts: [...this.bank.values()].map(a => ({ name: a.name, avatar: a.avatar, paid: a.paid, won: a.won, share: a.share, gets: a.won + a.share })) };
    try { fs.writeFileSync(this.file + '.tmp', JSON.stringify(data, null, 2)); fs.renameSync(this.file + '.tmp', this.file); } catch (e) { console.error('Could not save Chippy Link ledger:', e.message); }
    this.last = data;
  }
  loadLast() { try { return JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { return null; } }

  // ---------- flow ----------
  start(who, s) {
    if (!this.allowed(who) || this.phase !== 'lobby' || !this.humans().length) return;
    const pick = (v, ok, d) => ok.includes(Number(v)) ? Number(v) : d;
    this.settings = { buyIn: pick(s.buyIn, [500, 1000, 2000], this.settings.buyIn), value: pick(s.value, [10, 20, 50], this.settings.value), perTurn: pick(s.perTurn, [1, 3, 5], this.settings.perTurn) };
    this.resetToLobby();
    this.sessionId = 'S' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); // for the night's running money total
    const spins = Math.floor(this.settings.buyIn / this.settings.value);
    for (const p of this.humans()) {
      const f = this.funds(p.id), amt = f == null ? this.settings.buyIn : Math.floor(Math.min(this.settings.buyIn, f) / this.settings.value) * this.settings.value;
      if (amt <= 0) continue; // skint: sits this one out
      this.bank.set(p.id, { id: p.id, name: p.name, avatar: p.avatar, colour: p.colour, paid: amt, won: 0, spins: amt / this.settings.value, biggest: 0, features: 0, jackpots: [], share: 0 });
      this.pot += amt;
    }
    if (!this.bank.size) { this.resetToLobby(); return this.changed(); }
    this.order = [...this.bank.keys()];
    this.phase = 'playing';
    this.save(false);
    this.nextTurn();
  }

  money() {
    return [...this.bank.values()].map(a => ({ id: a.id, name: a.name, avatar: a.avatar, colour: a.colour, paid: a.paid, back: a.won + a.share }));
  }

  nextTurn() {
    this.clearTimers();
    if (this.pot <= 0) return this.gameOver('pot');
    const live = this.order.filter(id => this.bank.get(id).spins > 0);
    if (!live.length) return this.gameOver('spins');
    // the next player in the order who still has spins
    for (let k = 1; k <= this.order.length; k++) {
      const id = this.order[(this.turn + k) % this.order.length];
      if (this.bank.get(id).spins > 0) { this.turn = this.order.indexOf(id); this.current = id; break; }
    }
    this.turnLeft = Math.min(this.settings.perTurn, this.bank.get(this.current).spins);
    this.stage = 'turnIntro'; this.win = null; this.feature = null;
    this.schedule(T.turnIntro, () => this.ready());
    this.changed();
  }
  ready() {
    this.stage = 'ready';
    // nobody pressing? spin for them so the game keeps moving
    this.idle(T.idle, () => this.spin(this.current));
    this.changed();
  }

  spin(id) {
    if (this.phase !== 'playing' || id !== this.current) return;
    if (this.stage === 'featureReady') return this.respin(id);
    if (this.stage !== 'ready') return;
    this.clearTimers();
    const a = this.bank.get(id);
    a.spins--; this.turnLeft--;
    this.grid = M.spinGrid();
    this.spinId++;
    this.win = null; this.feature = null;
    this.stage = 'spinning';
    // tease: 4+ scallops on the first four reels, so the last reel could trigger Hold & Spin - it spins longer
    this.tease = this.grid.slice(0, 4).flat().filter(c => c.s === 'scallop').length >= 4;
    this.schedule(T.spin + (this.tease ? T.tease : 0), () => this.settleSpin());
    this.changed();
  }

  settleSpin() {
    const w = M.waysWins(this.grid);
    const pence = this.pay(this.current, this.bets(w.total));
    const big = w.total >= 15;
    this.win = { pence, bets: w.total, big, wins: w.wins.map(x => ({ s: x.s, len: x.len, ways: x.ways, cells: x.cells })) };
    if (big && pence) this.note(`${this.name(this.current)} landed a big win: ${pence}p`);
    this.save(false);
    if (M.countScallops(this.grid) >= 6) {
      this.stage = 'featureIntro';
      const locked = this.grid.flat().map(c => c.s === 'scallop' ? { v: c.v } : null); // index = reel*3 + row
      this.feature = { locked, respins: 3, total: 0, fresh: [], done: false };
      this.bank.get(this.current).features++;
      this.schedule((pence ? T.win : T.noWin) + T.featureIntro, () => this.featureReady());
    } else {
      this.stage = 'result';
      this.schedule(pence ? (big ? T.bigWin : T.win) : T.noWin, () => this.afterSpin());
    }
    this.changed();
  }

  featureReady() {
    this.stage = 'featureReady';
    this.idle(T.respinIdle, () => this.respin(this.current));
    this.changed();
  }
  respin(id) {
    if (id !== this.current || this.stage !== 'featureReady') return;
    this.clearTimers();
    const f = this.feature, fresh = [];
    f.locked.forEach((c, i) => { if (!c && Math.random() < M.RESPIN_CHANCE) { f.locked[i] = { v: M.scallopValue() }; fresh.push(i); } });
    f.fresh = fresh;
    f.respins = fresh.length ? 3 : f.respins - 1;
    this.spinId++;
    this.stage = 'respinning';
    this.schedule(T.respin, () => {
      if (f.respins <= 0 || f.locked.every(Boolean)) return this.endFeature();
      this.stage = 'featureReady';
      this.schedule(T.respinGap, () => this.featureReady());
      this.changed();
    });
    this.changed();
  }
  endFeature() {
    const f = this.feature, jp = this.jackpots(), a = this.bank.get(this.current);
    let total = 0;
    // values are worked out now, so jackpots reflect the pot at the moment they're won
    f.locked.forEach(c => { if (!c) return; c.amt = typeof c.v === 'number' ? this.bets(c.v) : jp[c.v]; total += c.amt; if (typeof c.v === 'string') a.jackpots.push(c.v); });
    f.grand = f.locked.every(Boolean);
    if (f.grand) { total += jp.GRAND; a.jackpots.push('GRAND'); }
    f.total = this.pay(this.current, total);
    f.done = true;
    if (f.grand || f.locked.some(c => c && typeof c.v === 'string')) this.note(`${this.name(this.current)} won ${f.grand ? 'THE GRAND' : f.locked.filter(c => c && typeof c.v === 'string').map(c => c.v).join(' + ')}!`);
    else this.note(`${this.name(this.current)} collected ${f.total}p from hold & spin`);
    this.stage = 'featureEnd';
    this.save(false);
    this.schedule(T.featureEnd, () => this.afterSpin());
    this.changed();
  }

  afterSpin() {
    if (this.pot <= 0) return this.gameOver('pot');
    if (this.turnLeft > 0 && this.bank.get(this.current).spins > 0) return this.ready();
    this.nextTurn();
  }

  gameOver(reason) {
    this.clearTimers();
    // whatever's left in the pot goes back to everyone equally
    const accts = [...this.bank.values()];
    this.leftover = this.pot;
    if (this.pot > 0 && accts.length) {
      const b = Math.floor(this.pot / accts.length);
      accts.forEach((a, i) => { a.share = b + (i < this.pot - b * accts.length ? 1 : 0); });
      this.pot = 0;
    }
    this.phase = 'gameOver'; this.stage = null; this.endReason = reason || 'ended';
    this.save(true);
    this.changed();
  }
  endGame(who) {
    if (!this.allowed(who) || this.phase !== 'playing') return;
    // a hold & spin in progress gets paid out first
    if (this.feature && !this.feature.done) { const f = this.feature; f.respins = 0; this.endFeature(); }
    this.gameOver('host');
  }
  playAgain(who) { if (this.allowed(who) && this.phase === 'gameOver') { this.resetToLobby(); this.changed(); } }
  setConnected(id, v) { const p = this.player(id); if (p) p.connected = v; this.changed(); }
  onGone() {}
  name(id) { const a = this.bank.get(id); return a ? a.name : 'Someone'; }
  note(t) { this.ticker.unshift(t); this.ticker = this.ticker.slice(0, 6); }

  view(forId) {
    const v = {
      game: 'chippy', phase: this.phase, stage: this.stage, settings: this.settings, spinId: this.spinId, tease: !!this.tease,
      symbols: M.SYMBOLS, grid: this.grid, win: this.stage === 'spinning' ? null : this.win, feature: this.feature,
      current: this.current, turnLeft: this.turnLeft, pot: this.pot, kitty: [...this.bank.values()].reduce((a, x) => a + x.paid, 0),
      jackpots: this.jackpots(), ticker: this.ticker, endReason: this.endReason, leftover: this.leftover,
      bank: [...this.bank.values()].map(a => ({ ...a, present: !!this.player(a.id) })),
      last: this.phase === 'lobby' && this.last && !this.last.finished ? this.last : null,
      players: this.players.filter(p => !p.bot).map(p => ({ id: p.id, name: p.name, colour: p.colour, avatar: p.avatar, sound: p.sound, connected: p.connected, score: 0 })),
    };
    if (forId) { const a = this.bank.get(forId); v.me = a ? { won: a.won, spins: a.spins, paid: a.paid, share: a.share } : null; }
    return v;
  }
}

module.exports = { ChippyGame };
