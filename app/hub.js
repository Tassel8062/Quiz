'use strict';
// The hub: one set of players shared by every game, plus tonight's points table and the pot.
//
// Game night points: no game has stakes any more (Derby Day and Blackjack play with pretend money, bingo cards are
// free). Every game played to the end awards night points by finishing place: 10, 7, 5, 4, 3, 2, 1, 1 (players
// level share the points of the places they cover, so everyone always scores). A bingo session (several games until
// the settle-up) counts as one game. On a money night everyone puts money in the pot at the start (the host enters
// it), and at the end the top three on points share the pot. The points and the split were picked by simulating
// thousands of game nights (see README).
const path = require('path');
const fs = require('fs');
const { Clock } = require('./clock');
const { Game, COLOURS, AVATARS, SOUNDS } = require('./game');
const { RacingGame } = require('./racing');
const { BingoGame } = require('./bingo');
const { BlackjackGame } = require('./blackjack');
const { HiLoGame } = require('./hilo');

const GAMES = [
  { id: 'quiz', name: 'Quiz Showdown', emoji: '🎤', tagline: 'Buzz in, beat the bomb, win the crown' },
  { id: 'racing', name: 'Derby Day', emoji: '🏇', tagline: 'Back a horse, share the winnings, top the table' },
  { id: 'bingo', name: 'Eyes Down Bingo', emoji: '🎱', tagline: 'Balls on the telly, dab your card, shout house' },
  { id: 'blackjack', name: 'Blackpool Blackjack', emoji: '🃏', tagline: 'Beat the dealer to 21; what the dealer wins rolls over' },
  { id: 'hilo', name: 'Higher or Lower', emoji: '🔼', tagline: 'Call the cards, stick or twist, clear the row' },
];

const PLACE_POINTS = [10, 7, 5, 4, 3, 2, 1, 1];
// The set game night: nine games in this order, with Derby Day as a double-points Grand Finale. Picked by
// simulating thousands of nights for our 7 players: with a doubled finale the winner is almost never decided
// before the last game (3% of nights, against 22% without), and it stays just as fair (see README).
const PROGRAMME = [
  { game: 'quiz' }, { game: 'bingo', settings: { speed: 4500, cards: 2 } }, { game: 'hilo', settings: { rows: 5 } },
  { game: 'quiz' }, { game: 'bingo', settings: { speed: 4500, cards: 2 } }, { game: 'blackjack', settings: { hands: 10 } },
  { game: 'quiz' }, { game: 'bingo', settings: { speed: 4500, cards: 2 } },
  { game: 'racing', settings: { races: 6 }, double: true },
];
const MONEY = ['money', 'set']; // both have a pot
// the end of a money night: the top three on points share the pot (or the winner takes the lot)
const SPLITS = { '50/30/20': [50, 30, 20], '60/30/10': [60, 30, 10], '70/20/10': [70, 20, 10], '100': [100] };
const DEFAULT_SPLIT = '50/30/20';

// rows: [{ id, score }] (higher is better) -> Map id -> { place, pts }; level scores share their places' points
function placePoints(rows) {
  const r = rows.slice().sort((a, b) => b.score - a.score), out = new Map();
  for (let i = 0; i < r.length;) {
    let j = i; while (j + 1 < r.length && r[j + 1].score === r[i].score) j++;
    let sum = 0; for (let k = i; k <= j; k++) sum += PLACE_POINTS[Math.min(k, PLACE_POINTS.length - 1)];
    const pts = Math.round(sum / (j - i + 1) * 10) / 10;
    for (let k = i; k <= j; k++) out.set(r[k].id, { place: i + 1, pts });
    i = j + 1;
  }
  return out;
}

// places on the night (by points) and, on a money night, each player's share of the pot
function standings(rows, pot, split) {
  const out = new Map(rows.map(r => [r.id, { place: null, gets: 0 }]));
  const ranked = rows.filter(r => r.pts > 0).sort((a, b) => b.pts - a.pts);
  ranked.forEach((r, i) => { const prev = ranked[i - 1]; out.get(r.id).place = prev && prev.pts === r.pts ? out.get(prev.id).place : i + 1; });
  const pct = SPLITS[split];
  if (!pot || !pct) return out;
  const eligible = ranked.filter(r => r.pitIn > 0);
  if (!eligible.length) { rows.filter(r => r.pitIn > 0).forEach(r => { out.get(r.id).gets = r.pitIn; }); return out; } // nothing played yet: everyone's money back
  const n = Math.min(pct.length, eligible.length), w = pct.slice(0, n), tot = w.reduce((s, x) => s + x, 0);
  const cut = w.map(x => Math.floor(pot * x / tot)); cut[0] += pot - cut.reduce((s, x) => s + x, 0);
  for (let i = 0; i < eligible.length && i < cut.length;) {
    let j = i; while (j + 1 < eligible.length && eligible[j + 1].pts === eligible[i].pts) j++;
    const share = cut.slice(i, j + 1).reduce((s, x) => s + x, 0), k = j - i + 1, each = Math.floor(share / k);
    for (let q = i; q <= j; q++) out.get(eligible[q].id).gets = each + (q === i ? share - each * k : 0);
    i = j + 1;
  }
  return out;
}

class Hub {
  constructor({ getQuestions, onChange: notify, dataDir }) {
    this.registry = { list: [] };
    dataDir = dataDir || path.join(__dirname, 'data');
    this.clock = new Clock(); // one clock for every game, so the remote's pause freezes whatever's on
    const onChange = () => { this.trackPoints(); notify(); };
    this.onChange = onChange;
    this.ledgerFile = path.join(dataDir, 'night-points.json');
    this.ledger = this.loadLedger();
    const clock = this.clock;
    this.quiz = new Game({ getQuestions, onChange, registry: this.registry, clock });
    this.racing = new RacingGame({ registry: this.registry, onChange, dataDir, clock });
    this.bingo = new BingoGame({ registry: this.registry, onChange, dataDir, clock });
    // the dealer's (pretend) rollover lasts the whole night
    const rollover = { get: () => this.ledger.rollover || 0, set: v => { this.ledger.rollover = v; this.saveLedger(); } };
    this.blackjack = new BlackjackGame({ registry: this.registry, onChange, dataDir, clock, rollover });
    this.hilo = new HiLoGame({ registry: this.registry, onChange, clock });
    this.mode = 'quiz';
    this.quiz.resetToLobby();
  }
  get players() { return this.registry.list; }
  get games() { return [['quiz', this.quiz], ['racing', this.racing], ['bingo', this.bingo], ['blackjack', this.blackjack], ['hilo', this.hilo]]; }
  get active() { return { racing: this.racing, bingo: this.bingo, blackjack: this.blackjack, hilo: this.hilo }[this.mode] || this.quiz; }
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

  // ---------- tonight: points from every game, and the pot ----------
  blank() { return { since: new Date().toISOString(), night: null, games: {}, wallets: {}, closed: null, split: DEFAULT_SPLIT, rollover: 0, aliases: {} }; }
  loadLedger() {
    try { const d = JSON.parse(fs.readFileSync(this.ledgerFile, 'utf8')); if (d && d.games) return { ...this.blank(), ...d }; } catch (e) {}
    return this.blank();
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
    catch (e) { console.error('Could not save tonight\'s points:', e.message); }
  }
  // a game that's just finished hands out its points (once)
  trackPoints() {
    if (!this.ledger || !this.night || this.ledger.closed) return;
    for (const [gid, g] of this.games) {
      const r = g.results && g.results();
      if (!r || !r.final || !r.sid || this.ledger.games[r.sid]) continue;
      const al = this.ledger.aliases || {};
      const rows = r.rows.filter(x => !x.bot).map(x => ({ ...x, id: al[x.id] || x.id }));
      if (!rows.length) continue;
      // a game that didn't separate anyone (a bingo session nobody won anything in) gives no points
      // on a set game night, this game ticks off its step in the programme (the finale is worth double)
      const pr = this.ledger.prog, step = this.night === 'set' && pr && pr.playing != null && pr.steps[pr.playing] && pr.steps[pr.playing].game === gid ? pr.playing : null;
      const mult = step != null && pr.steps[step].double ? 2 : 1;
      if (step != null) { pr.steps[step].done = true; pr.steps[step].sid = r.sid; pr.playing = null; }
      if (rows.every(x => x.score === rows[0].score)) { this.ledger.games[r.sid] = { game: gid, at: new Date().toISOString(), rows: {}, none: true, step }; this.saveLedger(); continue; }
      const pp = placePoints(rows), out = {};
      for (const x of rows) { const q = pp.get(x.id); out[x.id] = { name: x.name, avatar: x.avatar, colour: x.colour, score: x.score, place: q.place, pts: q.pts * mult }; }
      this.ledger.games[r.sid] = { game: gid, at: new Date().toISOString(), rows: out, step, double: mult > 1 };
      this.lastAward = r.sid;
      this.saveLedger();
    }
  }
  get night() { return this.ledger.night; }
  setNight(who, mode) {
    if (!this.allowed(who) || !['money', 'fun', 'set'].includes(mode) || this.active.phase !== 'lobby' || this.ledger.closed) return;
    this.ledger.night = mode;
    if (mode === 'set' && !this.ledger.prog) this.ledger.prog = { steps: PROGRAMME.map(x => ({ ...x, done: false })), playing: null };
    this.saveLedger(); this.syncProgramme(); this.onChange();
  }
  // ---------- the set game night ----------
  nextStep() { const pr = this.ledger.prog; if (this.night !== 'set' || !pr) return null; const i = pr.steps.findIndex(x => !x.done); return i < 0 ? null : i; }
  // in the lobby, the next game in the programme is the one on screen
  syncProgramme() {
    const i = this.nextStep(); if (i == null || this.active.phase !== 'lobby') return;
    const g = this.ledger.prog.steps[i].game;
    if (this.mode !== g) { this.unpause(); this.active.resetToLobby(); for (const p of this.players) p.score = 0; this.mode = g; this.active.resetToLobby(); }
  }
  // the host skips a game in the programme (it gives no points)
  skipStep(who) {
    const i = this.nextStep(); if (!this.allowed(who) || i == null || this.active.phase !== 'lobby') return;
    this.ledger.prog.steps[i].done = true; this.ledger.prog.steps[i].skipped = true; this.ledger.prog.playing = null;
    this.saveLedger(); this.syncProgramme(); this.onChange();
  }
  // from the end of a game: on a set night, straight on to the next game in the programme
  goNext() {
    this.unpause();
    for (const p of this.players) p.score = 0;
    this.active.resetToLobby();
    this.syncProgramme();
    this.onChange();
  }
  playAgain(who) {
    if (!this.allowed(who)) return;
    if (this.night === 'set' && this.ledger.prog) {
      if (this.mode === 'bingo' && this.active.phase === 'gameOver') return this.bingo.toLobby(); // one game of bingo per step: score it
      if (['gameOver', 'settle'].includes(this.active.phase)) return this.goNext();
    }
    this.active.playAgain(who);
  }
  // the host enters what everyone's put in the pot (money nights)
  pit(who, m) {
    if (this.ledger.closed || !MONEY.includes(this.night) || !this.allowed(who)) return;
    const target = m.id, p = this.players.find(x => x.id === target);
    if (!p || p.bot) return;
    const w = this.ledger.wallets[target] || (this.ledger.wallets[target] = { name: p.name, avatar: p.avatar, colour: p.colour, pitIn: 0, at: new Date().toISOString() });
    if (m.set != null) { const v = Math.round(Number(m.set)); if (!(v >= 0 && v <= 20000)) return; w.pitIn = v; }
    else { const add = Math.round(Number(m.add) || 0); if (!add || Math.abs(add) > 10000) return; w.pitIn = Math.max(0, w.pitIn + add); }
    w.name = p.name; w.avatar = p.avatar; w.colour = p.colour;
    if (!w.pitIn) delete this.ledger.wallets[target];
    this.saveLedger(); this.onChange();
  }
  setSplit(who, split) {
    if (!this.allowed(who) || !(split in SPLITS) || this.ledger.closed) return;
    this.ledger.split = split; this.saveLedger(); this.onChange();
  }
  // the end of the night: final table (and the pay-out on a money night)
  endNight(who) {
    if (!this.allowed(who) || this.active.phase !== 'lobby' || !this.night) return;
    this.ledger.closed = { at: new Date().toISOString() };
    this.saveLedger(); this.onChange();
  }
  reopenNight(who) { if (!this.allowed(who) || !this.ledger.closed) return; this.ledger.closed = null; this.saveLedger(); this.onChange(); }
  resetMoney(who) { // a new night
    if (!this.allowed(who) || this.active.phase !== 'lobby') return;
    for (const [, g] of this.games) { g.last = null; try { fs.unlinkSync(g.file); } catch (e) {} }
    this.ledger = { ...this.blank(), split: this.ledger.split || DEFAULT_SPLIT };
    this.lastAward = null;
    this.saveLedger(); this.onChange();
  }

  table() {
    const by = new Map(), live = id => this.players.find(p => p.id === id);
    const row = (id, x) => by.get(id) || by.set(id, { id, name: x.name, avatar: x.avatar, colour: x.colour, pts: 0, played: 0, wins: 0, pitIn: 0, games: { quiz: 0, racing: 0, bingo: 0, blackjack: 0, hilo: 0 } }).get(id);
    for (const [id, w] of Object.entries(this.ledger.wallets)) row(id, w).pitIn = w.pitIn;
    for (const g of Object.values(this.ledger.games)) for (const [id, x] of Object.entries(g.rows)) {
      const t = row(id, x); t.pts = Math.round((t.pts + x.pts) * 10) / 10; t.played++; if (x.place === 1) t.wins++;
      t.games[g.game] = Math.round(((t.games[g.game] || 0) + x.pts) * 10) / 10;
    }
    for (const t of by.values()) { const p = live(t.id); if (p) { t.name = p.name; t.avatar = p.avatar; t.colour = p.colour; } }
    const rows = [...by.values()], pot = rows.reduce((s, t) => s + t.pitIn, 0);
    const st = standings(rows, MONEY.includes(this.night) ? pot : 0, this.ledger.split || DEFAULT_SPLIT);
    for (const t of rows) Object.assign(t, st.get(t.id));
    return { rows: rows.sort((a, b) => b.pts - a.pts || a.name.localeCompare(b.name)), pot };
  }

  // joining: if your name matches someone in tonight's table who isn't here any more (the server was updated, or a
  // phone lost its sign-in), you carry on as them rather than turning up as a second you
  join(m) {
    const before = new Set(this.players.map(p => p.id));
    const r = this.quiz.join(m);
    if (r.player && !before.has(r.player.id) && this.night) {
      const old = this.orphanFor(r.player.name);
      if (old) r.player.id = old;
    }
    return r;
  }
  ledgerIds() {
    const ids = new Map();
    for (const g of Object.values(this.ledger.games)) for (const [id, x] of Object.entries(g.rows)) ids.set(id, x.name);
    for (const [id, w] of Object.entries(this.ledger.wallets)) ids.set(id, w.name);
    return ids;
  }
  orphanFor(name) {
    const here = new Set(this.players.map(p => p.id)), nm = String(name || '').toLowerCase();
    const c = [...this.ledgerIds()].filter(([id, n]) => !here.has(id) && String(n).toLowerCase() === nm).map(([id]) => id);
    return c.find(id => this.ledger.wallets[id]) || c[0] || null;
  }
  // the host tidies up: an old entry for someone who's not here gets merged into the player who is (points
  // added together), or removed if it has no points
  mergeWallet(who, from, to) {
    if (!this.allowed(who) || this.ledger.closed || !this.idle() || from === to) return;
    if (this.players.some(p => p.id === from) || !this.players.some(p => p.id === to && !p.bot)) return;
    const L = this.ledger;
    for (const g of Object.values(L.games)) {
      const a = g.rows[from]; if (!a) continue;
      const b = g.rows[to];
      if (b) b.pts = Math.max(b.pts, a.pts); else g.rows[to] = a; // the same person can't have played one game twice
      delete g.rows[from];
    }
    const wf = L.wallets[from], p = this.players.find(x => x.id === to);
    if (wf) {
      const wt = L.wallets[to] || (L.wallets[to] = { name: p.name, avatar: p.avatar, colour: p.colour, pitIn: 0, at: wf.at });
      if (!wt.pitIn) wt.pitIn = wf.pitIn; // if both had money entered, the player who's here keeps theirs (check it after)
      delete L.wallets[from];
    }
    (L.aliases || (L.aliases = {}))[from] = to;
    this.saveLedger(); this.onChange();
  }
  removeWallet(who, id) {
    if (!this.allowed(who) || this.ledger.closed || this.players.some(p => p.id === id)) return;
    if (Object.values(this.ledger.games).some(g => g.rows[id])) return; // has points: merge instead
    delete this.ledger.wallets[id]; this.saveLedger(); this.onChange();
  }

  setConnected(id, v) { this.quiz.setConnected(id, v); if (this.mode !== 'quiz') this.active.setConnected(id, v); }
  kick(by, id) { const p = this.quiz.kick(by, id); if (p) this.racing.onGone(p.id); return p; }
  leave(id) { this.quiz.leave(id); this.racing.onGone(id); }
  updateProfile(id, m) { this.quiz.updateProfile(id, m); }
  addBot(who) { if (this.mode === 'quiz') this.quiz.addBot(who); }
  start(who, settings) {
    if (!this.night || this.ledger.closed) return; // how are we playing tonight? the host's phone asks first
    if (this.night === 'set') {
      const i = this.nextStep(); if (i == null) return; // the programme's finished: end the night
      this.syncProgramme();
      const st = this.ledger.prog.steps[i];
      this.active.start(who, { ...(settings || {}), ...(st.settings || {}) });
      if (this.active.phase !== 'lobby') { this.ledger.prog.playing = i; this.saveLedger(); this.onChange(); }
      return;
    }
    this.active.start(who, { ...(settings || {}) });
  }

  pickGame(who, id) {
    if (this.night === 'set' && this.ledger.prog && this.nextStep() != null) return; // the programme picks the games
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
    if (this.night === 'set' && this.ledger.prog && !(this.mode === 'bingo' && this.active.phase === 'gameOver')) return this.goNext();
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
    v.night = this.night; v.fun = this.night === 'fun';
    if (this.night) {
      const t = this.table(), r = this.active.results && this.active.results();
      const award = r && r.final && this.ledger.games[r.sid] && !this.ledger.games[r.sid].none && this.ledger.games[r.sid];
      v.nightPts = { players: t.rows, pot: t.pot, money: MONEY.includes(this.night), closed: !!this.ledger.closed, split: this.ledger.split || DEFAULT_SPLIT,
        splits: Object.keys(SPLITS), placePoints: PLACE_POINTS, games: Object.values(this.ledger.games).filter(g => !g.none).length, rollover: this.ledger.rollover || 0,
        // the points the game on screen has just handed out
        programme: this.night === 'set' && this.ledger.prog ? (() => {
          const pr = this.ledger.prog, nx = this.nextStep(), cur = pr.playing != null && this.active.phase !== 'lobby' ? pr.playing : nx;
          return { steps: pr.steps.map((x, i) => ({ game: x.game, double: !!x.double, done: !!x.done, skipped: !!x.skipped, name: (GAMES.find(g => g.id === x.game) || {}).name, emoji: (GAMES.find(g => g.id === x.game) || {}).emoji })),
            next: nx, current: cur, finished: nx == null, double: cur != null && !!pr.steps[cur].double };
        })() : null,
        award: award ? Object.entries(award.rows).map(([id, x]) => ({ id, name: x.name, avatar: x.avatar, place: x.place, pts: x.pts, score: x.score, double: !!award.double })).sort((a, b) => a.place - b.place) : null };
    } else v.nightPts = null;
    if (forId) {
      v.youId = forId;
      v.isHost = this.isHost(forId);
      if (!this.players.some(p => p.id === forId)) v.kicked = true;
    }
    return v;
  }
}

module.exports = { Hub, GAMES, placePoints, standings, SPLITS, PLACE_POINTS, PROGRAMME };
