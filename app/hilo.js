'use strict';
// Higher or Lower (Play Your Cards Right style). A row of six cards on the telly; the first is face up. For each
// of the next five, everyone calls Higher or Lower on their phone, or Sticks to bank what they've won in this row.
// Right: your row points go up (1, 2, 3, 4, 5 for each card along the row). Wrong: you lose this row's points and
// you're out of the row. A pair (same value) is safe: nobody loses, nobody gains. Get through the whole row and you
// bank the lot plus a bonus. Aces are high. Most points after all the rows wins (night points by place).
const { Clock } = require('./clock');

const SCALE = Number(process.env.TIME_SCALE || 1);
const T = { guess: 12000, reveal: 3200, rowEnd: 5000, start: 2500 };
if (SCALE !== 1) for (const k of Object.keys(T)) T[k] = Math.round(T[k] * SCALE);
const ROW = 6; // cards in a row: 5 calls
const STEP = [1, 2, 3, 4, 5]; // row points for a right call on each card along the row
const BONUS = 5; // for getting all the way along a row
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const SUITS = ['♠', '♥', '♦', '♣'];
const value = c => RANKS.indexOf(c.r) + 2;
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

class HiLoGame {
  constructor({ registry, onChange, clock }) {
    this.clock = clock || new Clock();
    this.registry = registry;
    this.onChange = onChange;
    this.settings = { rows: 5 };
    this.timer = null;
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
  clearTimers() { this.clock.clearTimeout(this.timer); this.timer = null; }
  schedule(ms, fn) { this.clock.clearTimeout(this.timer); this.timer = this.clock.setTimeout(() => { this.timer = null; fn(); }, ms); }
  setDeadline(ms) { this.deadline = ms ? this.now() + ms : null; this.deadlineTotal = ms || null; }

  resetToLobby() {
    this.clearTimers();
    this.phase = 'lobby';
    this.table = new Map(); // id -> { id, name, avatar, colour, total, row, status: in|stuck|bust|cleared|out, choice, result, rights, cleared, best }
    this.rowNum = 0; this.cards = []; this.pos = 0; this.last = null; this.deck = [];
    this.setDeadline(null);
  }
  seat(p) {
    let a = this.table.get(p.id);
    if (!a) { a = { id: p.id, name: p.name, avatar: p.avatar, colour: p.colour, total: 0, row: 0, status: 'out', choice: null, result: null, rights: 0, cleared: 0, best: 0 }; this.table.set(p.id, a); }
    a.name = p.name; a.avatar = p.avatar; a.colour = p.colour;
    return a;
  }
  start(who, s) {
    if (!this.allowed(who) || this.phase !== 'lobby' || !this.humans().length) return;
    const rows = Number(s && s.rows);
    this.settings = { rows: [3, 5, 8].includes(rows) ? rows : this.settings.rows };
    this.resetToLobby();
    this.sessionId = 'S' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    this.phase = 'starting';
    this.changed();
    this.schedule(T.start, () => this.nextRow());
  }
  draw() { if (!this.deck.length) this.deck = shuffle(RANKS.flatMap(r => SUITS.map(s => ({ r, s })))); return this.deck.pop(); }
  nextRow() {
    if (this.rowNum >= this.settings.rows) return this.gameOver();
    this.rowNum++;
    this.deck = []; // a fresh deck every row
    this.cards = [this.draw()]; this.pos = 0; this.last = null;
    for (const p of this.humans()) { const a = this.seat(p); a.row = 0; a.status = p.connected ? 'in' : 'out'; a.choice = null; a.result = null; }
    if (![...this.table.values()].some(a => a.status === 'in')) return this.gameOver();
    this.openGuess();
  }
  openGuess() {
    this.phase = 'guess';
    for (const a of this.table.values()) { a.choice = null; if (a.status === 'in') a.result = null; }
    this.setDeadline(T.guess);
    this.schedule(T.guess, () => this.reveal());
    this.changed();
  }
  // a call from a phone: 'higher', 'lower' or 'stick'
  pick(id, choice) {
    if (this.phase !== 'guess' || !['higher', 'lower', 'stick'].includes(choice)) return;
    const a = this.table.get(id); if (!a || a.status !== 'in') return;
    a.choice = choice;
    this.checkAll();
    this.changed();
  }
  // everyone still in has called: turn the card over
  checkAll() {
    if (this.phase !== 'guess') return;
    const live = [...this.table.values()].filter(x => x.status === 'in' && (this.player(x.id) || {}).connected);
    if (live.every(x => x.choice) && this.deadline) { this.setDeadline(null); this.schedule(T.start * .4, () => this.reveal()); }
  }
  reveal() {
    if (this.phase !== 'guess') return;
    this.clearTimers();
    const from = this.cards[this.pos], to = this.draw();
    this.cards.push(to);
    const dir = value(to) > value(from) ? 'higher' : value(to) < value(from) ? 'lower' : 'same';
    const step = STEP[this.pos];
    for (const a of this.table.values()) {
      if (a.status !== 'in') continue;
      const c = a.choice || 'stick'; // no call in time: you stick with what you've got
      if (c === 'stick') { a.total += a.row; a.result = { kind: 'stick', banked: a.row, auto: !a.choice }; a.status = 'stuck'; }
      else if (dir === 'same') a.result = { kind: 'pair' };
      else if (c === dir) { a.row += step; a.rights++; a.result = { kind: 'right', gain: step }; }
      else { a.result = { kind: 'wrong', lost: a.row }; a.row = 0; a.status = 'bust'; }
    }
    this.pos++;
    this.last = { from, to, dir, step };
    this.phase = 'reveal';
    this.setDeadline(null);
    this.changed();
    this.schedule(T.reveal, () => this.afterReveal());
  }
  afterReveal() {
    const live = [...this.table.values()].filter(a => a.status === 'in');
    if (this.pos >= ROW - 1 || !live.length) {
      // the end of the row: anyone still in clears it and banks the lot plus the bonus
      for (const a of live) { a.total += a.row + BONUS; a.result = { kind: 'cleared', banked: a.row + BONUS }; a.status = 'cleared'; a.cleared++; }
      for (const a of this.table.values()) a.best = Math.max(a.best, a.result && a.result.banked || 0);
      this.phase = 'rowEnd';
      this.changed();
      return this.schedule(T.rowEnd, () => this.nextRow());
    }
    this.openGuess();
  }
  gameOver() {
    this.clearTimers();
    // ended early: whoever's still in a row banks what they've got
    for (const a of this.table.values()) if (a.status === 'in' && a.row) { a.total += a.row; a.row = 0; a.status = 'stuck'; }
    this.phase = 'gameOver'; this.setDeadline(null);
    this.changed();
  }
  endGame(who) { if (this.allowed(who) && !['lobby', 'gameOver'].includes(this.phase)) this.gameOver(); }
  playAgain(who) { if (this.allowed(who) && this.phase === 'gameOver') { this.resetToLobby(); this.changed(); } }
  setConnected(id, v) {
    const p = this.player(id); if (p) p.connected = v;
    if (!v) this.checkAll();
    this.changed();
  }
  onGone() {}
  results() {
    if (!this.sessionId) return null;
    const rows = [...this.table.values()].map(a => ({ id: a.id, name: a.name, avatar: a.avatar, colour: a.colour, score: a.total }));
    return { sid: this.sessionId, final: this.phase === 'gameOver' && this.rowNum > 0, rows };
  }
  view(forId) {
    const seat = a => ({ id: a.id, name: a.name, avatar: a.avatar, colour: a.colour, total: a.total, row: a.row, status: a.status, rights: a.rights, cleared: a.cleared, best: a.best,
      locked: !!a.choice, choice: this.phase === 'guess' ? null : a.choice, result: a.result, present: !!this.player(a.id) });
    const v = {
      game: 'hilo', phase: this.phase, settings: this.settings, rowNum: this.rowNum, rowLen: ROW, steps: STEP, bonus: BONUS,
      cards: this.cards, pos: this.pos, last: this.phase === 'reveal' || this.phase === 'rowEnd' ? this.last : null,
      next: this.pos < STEP.length ? STEP[this.pos] : null,
      table: [...this.table.values()].map(seat).sort((a, b) => b.total - a.total),
      remainingMs: this.deadline ? Math.max(0, this.deadline - this.now()) : null, totalMs: this.deadlineTotal,
      players: this.players.filter(p => !p.bot).map(p => ({ id: p.id, name: p.name, colour: p.colour, avatar: p.avatar, sound: p.sound, connected: p.connected, score: 0 })),
    };
    if (forId) { const a = this.table.get(forId); v.me = a ? { ...seat(a), choice: a.choice } : null; }
    return v;
  }
}

module.exports = { HiLoGame, value, STEP, BONUS, ROW };
