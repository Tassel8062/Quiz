'use strict';
// "Who's Faking?": a find-the-faker party game (inspired by Jackbox's Fakin' It).
// Everyone gets a secret instruction on their phone, except the faker, who has to blend in.
const { shuffle } = require('./game');

const CATEGORIES = {
  hands: { name: 'Hands of Truth', emoji: '✋', physical: true,
    howto: 'Your phone tells you what to raise your hand for. When the TV says GO, hands up or hands down!' },
  fingers: { name: 'Number Pressure', emoji: '☝️', physical: true,
    howto: 'Your phone asks a question. When the TV says GO, hold up your answer on your fingers (0 to 10).' },
  point: { name: 'You Gotta Point', emoji: '👉', physical: true,
    howto: 'Your phone says who to point at. When the TV says GO, everyone points at once!' },
  face: { name: 'Face Value', emoji: '😜', physical: true,
    howto: 'Your phone tells you what face to pull. When the TV says GO, pull it and hold it!' },
  type: { name: 'Number Crunch', emoji: '📱', physical: false,
    howto: 'Your phone asks a question. Type a number. The answers go up on the TV.' },
};

const T = {
  caseIntro: 8000, read: 7000, countdown: 3600, act: 6000, input: 30000,
  discuss: 35000, vote: 25000, reveal: 10000, scores: 7000, lead: 500,
};
const SCALE = Number(process.env.TIME_SCALE || 1);
if (SCALE !== 1) for (const k of Object.keys(T)) T[k] = Math.round(T[k] * SCALE);

const POINTS = { catch1: 500, catch2: 300, escape: 1000 };
const MIN_PLAYERS = 3;

class FakerGame {
  constructor({ registry, onChange, prompts }) {
    this.registry = registry;
    this.onChange = onChange;
    this.prompts = prompts;
    this.used = new Set();
    this.settings = { cases: 4 };
    this.timer = null;
    this.lastFaker = null;
    this.resetToLobby();
  }
  get players() { return this.registry.list; }
  set players(v) { this.registry.list = v; }
  now() { return Date.now(); }
  changed() { this.onChange(); }
  connected() { return this.players.filter(p => p.connected); }
  player(id) { return this.players.find(p => p.id === id); }
  host() { return this.players.find(p => p.connected) || this.players[0] || null; }
  isHost(id) { const h = this.host(); return !!h && h.id === id; }
  schedule(ms, fn) { clearTimeout(this.timer); this.timer = setTimeout(() => { this.timer = null; fn(); }, ms); }
  setDeadline(ms) { this.deadline = ms ? this.now() + ms : null; this.deadlineTotal = ms || null; }

  resetToLobby() {
    clearTimeout(this.timer); this.timer = null;
    this.phase = 'lobby';
    this.caseIndex = -1; this.caseOrder = [];
    this.category = null; this.fakerId = null; this.taskNum = 0; this.prompt = null;
    this.votes = new Map(); this.inputs = new Map(); this.result = null;
    this.setDeadline(0);
  }

  // ----- players (join is handled by the hub; these keep the game sane when people drop) -----
  setConnected(id, val) {
    const p = this.player(id); if (!p) return;
    p.connected = val;
    this.checkEarly();
    this.changed();
  }
  kick(byId, targetId) {
    if (!this.isHost(byId) || byId === targetId) return;
    const p = this.player(targetId); if (!p) return;
    this.players = this.players.filter(x => x !== p);
    this.onGone(p);
    this.changed();
    return p;
  }
  leave(id) {
    const p = this.player(id); if (!p) return;
    this.players = this.players.filter(x => x !== p);
    this.onGone(p);
    if (!this.players.length) this.resetToLobby();
    this.changed();
  }
  onGone(p) {
    if (p.id === this.fakerId && this.phase !== 'lobby' && this.phase !== 'gameOver' && this.phase !== 'scores') {
      // the faker left: end this case with no points
      this.result = { outcome: 'fakerLeft', fakerId: p.id, fakerName: p.name, tally: {}, votes: [], points: {} };
      this.phase = 'reveal'; this.setDeadline(T.reveal); this.schedule(T.reveal, () => this.nextCase());
    } else this.checkEarly();
  }

  // ----- flow -----
  start(byId, settings = {}) {
    if (byId !== 'tv' && !this.isHost(byId)) return;
    if (this.phase !== 'lobby' && this.phase !== 'gameOver') return;
    if (this.connected().length < MIN_PLAYERS) return;
    if ([3, 4, 6, 8].includes(Number(settings.cases))) this.settings.cases = Number(settings.cases);
    for (const p of this.players) p.score = 0;
    this.resetToLobby();
    const cats = Object.keys(CATEGORIES);
    // spread the categories out so each game gets a mix
    const only = Array.isArray(settings.categories) ? settings.categories.filter(c => CATEGORIES[c]) : [];
    const pool = only.length ? only : cats;
    let order = [];
    while (order.length < this.settings.cases) order = order.concat(shuffle(pool));
    this.caseOrder = order.slice(0, this.settings.cases);
    this.nextCase();
  }
  playAgain(byId) { if (this.phase === 'gameOver') this.start(byId); }
  endGame(byId) {
    if (byId !== 'tv' && !this.isHost(byId)) return;
    for (const p of this.players) p.score = 0;
    this.resetToLobby(); this.changed();
  }

  pickFaker() {
    const live = this.connected();
    let pool = live.filter(p => p.id !== this.lastFaker);
    if (!pool.length) pool = live;
    const f = pool[Math.floor(Math.random() * pool.length)];
    this.lastFaker = f.id;
    return f.id;
  }
  drawPrompt(cat) {
    const list = this.prompts[cat] || [];
    let fresh = list.filter(p => !this.used.has(p));
    if (!fresh.length) { list.forEach(p => this.used.delete(p)); fresh = list; }
    const pick = fresh[Math.floor(Math.random() * fresh.length)];
    this.used.add(pick);
    return pick;
  }

  nextCase() {
    this.caseIndex++;
    if (this.caseIndex >= this.caseOrder.length) return this.gameOver();
    if (this.connected().length < MIN_PLAYERS) return this.gameOver();
    this.category = this.caseOrder[this.caseIndex];
    this.fakerId = this.pickFaker();
    this.taskNum = 0;
    this.result = null;
    this.phase = 'caseIntro';
    this.setDeadline(T.caseIntro);
    this.schedule(T.caseIntro, () => this.nextTask());
    this.changed();
  }

  nextTask() {
    this.taskNum++;
    this.prompt = this.drawPrompt(this.category);
    this.votes = new Map(); this.inputs = new Map(); this.result = null;
    if (CATEGORIES[this.category].physical) {
      this.phase = 'read';
      this.setDeadline(T.read);
      this.schedule(T.read, () => {
        this.phase = 'countdown'; this.setDeadline(T.countdown); this.changed();
        this.schedule(T.countdown, () => {
          this.phase = 'act'; this.setDeadline(T.act); this.changed();
          this.schedule(T.act, () => this.discuss());
        });
      });
    } else {
      this.phase = 'input';
      this.setDeadline(T.input);
      this.schedule(T.input, () => this.discuss());
    }
    this.changed();
  }

  input(id, value) {
    if (this.phase !== 'input') return;
    const p = this.player(id); if (!p) return;
    const v = String(value == null ? '' : value).replace(/[^0-9.\-]/g, '').slice(0, 6);
    if (v === '') return;
    this.inputs.set(id, v);
    this.changed();
    this.checkEarly();
  }

  discuss() {
    this.phase = 'discuss';
    this.setDeadline(T.discuss);
    this.schedule(T.discuss, () => this.startVote());
    this.changed();
  }
  skipDiscuss(byId) {
    if (this.phase !== 'discuss') return;
    if (byId !== 'tv' && !this.isHost(byId)) return;
    this.startVote();
  }
  startVote() {
    this.phase = 'vote';
    this.votes = new Map();
    this.setDeadline(T.vote);
    this.schedule(T.vote, () => this.reveal());
    this.changed();
  }
  vote(id, target) {
    if (this.phase !== 'vote') return;
    if (!this.player(id) || id === target || !this.player(target)) return;
    if (this.votes.has(id)) return;
    this.votes.set(id, target);
    this.changed();
    this.checkEarly();
  }

  checkEarly() {
    const live = this.connected();
    if (!live.length) return;
    if (this.phase === 'input' && live.every(p => this.inputs.has(p.id))) this.schedule(T.lead, () => this.discuss());
    if (this.phase === 'vote' && live.every(p => this.votes.has(p.id))) this.schedule(T.lead, () => this.reveal());
  }

  reveal() {
    const tally = {};
    for (const t of this.votes.values()) tally[t] = (tally[t] || 0) + 1;
    const ranked = Object.entries(tally).sort((a, b) => b[1] - a[1]);
    const top = ranked[0], tied = ranked[1] && top && ranked[1][1] === top[1];
    const accusedId = top && !tied ? top[0] : null;
    const caught = accusedId === this.fakerId;
    const points = {};
    const faker = this.player(this.fakerId);
    let outcome;
    if (caught) {
      outcome = 'caught';
      const pts = this.taskNum === 1 ? POINTS.catch1 : POINTS.catch2;
      for (const [from, to] of this.votes) if (to === this.fakerId) points[from] = pts;
    } else if (this.taskNum >= 2) {
      outcome = 'escaped';
      points[this.fakerId] = POINTS.escape;
      // anyone who spotted them still gets a little something
      for (const [from, to] of this.votes) if (to === this.fakerId) points[from] = 150;
    } else {
      outcome = accusedId ? 'wrongPerson' : 'undecided';
    }
    for (const [id, d] of Object.entries(points)) { const p = this.player(id); if (p) p.score += d; }
    this.result = {
      outcome, accusedId, tally,
      votes: [...this.votes].map(([from, to]) => ({ from, to })),
      fakerId: outcome === 'caught' || outcome === 'escaped' ? this.fakerId : null,
      fakerName: faker ? faker.name : '', points,
    };
    this.phase = 'reveal';
    this.setDeadline(T.reveal);
    this.schedule(T.reveal, () => (outcome === 'caught' || outcome === 'escaped' ? this.scores() : this.nextTask()));
    this.changed();
  }

  scores() {
    this.phase = 'scores';
    this.setDeadline(T.scores);
    this.schedule(T.scores, () => this.nextCase());
    this.changed();
  }
  gameOver() {
    clearTimeout(this.timer);
    this.phase = 'gameOver';
    this.setDeadline(0);
    this.changed();
  }

  // ----- view -----
  view(forId) {
    const cat = this.category ? { id: this.category, ...CATEGORIES[this.category] } : null;
    const promptPublic = ['discuss', 'vote', 'reveal'].includes(this.phase);
    const v = {
      game: 'faker',
      phase: this.phase,
      caseNum: this.caseIndex + 1,
      caseCount: this.caseOrder.length || this.settings.cases,
      category: cat,
      taskNum: this.taskNum,
      remainingMs: this.deadline ? Math.max(0, this.deadline - this.now()) : null,
      totalMs: this.deadlineTotal,
      settings: this.settings,
      minPlayers: MIN_PLAYERS,
      points: POINTS,
      players: this.players.map(p => ({
        id: p.id, name: p.name, colour: p.colour, avatar: p.avatar, sound: p.sound, score: p.score, connected: p.connected,
        voted: this.phase === 'vote' && this.votes.has(p.id),
        typed: this.phase === 'input' && this.inputs.has(p.id),
      })),
    };
    if (promptPublic) v.prompt = this.prompt;
    if (['discuss', 'vote', 'reveal'].includes(this.phase) && cat && !cat.physical) v.inputs = Object.fromEntries(this.inputs);
    if (this.result) v.result = this.result;
    if (this.phase === 'scores' || this.phase === 'gameOver') v.ranking = this.players.slice().sort((a, b) => b.score - a.score).map(p => p.id);
    if (forId) {
      const isFaker = forId === this.fakerId && !['lobby', 'gameOver'].includes(this.phase);
      v.isFaker = isFaker;
      if (!isFaker && this.prompt && ['read', 'countdown', 'act', 'input'].includes(this.phase)) v.prompt = this.prompt;
      if (this.votes.has(forId)) v.myVote = this.votes.get(forId);
      if (this.inputs.has(forId)) v.myInput = this.inputs.get(forId);
    }
    return v;
  }
}

module.exports = { FakerGame, CATEGORIES, MIN_PLAYERS };
