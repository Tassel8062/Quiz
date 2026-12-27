'use strict';
const { Clock } = require('./clock');
const fs = require('fs');
const path = require('path');
const Bots = require('./bots');
const { jokeFor } = require('./jokes');
// Quiz Showdown - authoritative game state machine.

const COLOURS = [
  { id: 'red', hex: '#ff3b3b', name: 'Red' },
  { id: 'blue', hex: '#2f7bff', name: 'Blue' },
  { id: 'orange', hex: '#ff9a1f', name: 'Orange' },
  { id: 'green', hex: '#2ecc71', name: 'Green' },
  { id: 'yellow', hex: '#ffd400', name: 'Yellow' },
  { id: 'purple', hex: '#b05cff', name: 'Purple' },
  { id: 'pink', hex: '#ff4fb3', name: 'Pink' },
  { id: 'cyan', hex: '#1fe0e0', name: 'Cyan' },
];

const AVATARS = ['🎅', '🦌', '⛄', '🐧', '🦊', '🐸', '🐼', '🐵', '🦄', '🐙', '🦖', '👽', '🤖', '👻', '🐱', '🐶'];
const SOUNDS = ['boing', 'bell', 'gong', 'doorbell', 'popper', 'cannon', 'woof', 'burp', 'roar', 'splash', 'smash', 'cork'];

const ROUND_DEFS = {
  points: {
    name: 'Point Builder',
    desc: 'Everyone answers. Get it right for 500 points.',
  },
  fastest: {
    name: 'Fastest Finger',
    desc: 'The quicker you answer correctly, the more you score. Up to 1,000 points!',
  },
  buzzin: {
    name: 'Buzz In',
    desc: 'Smash the red buzzer to answer first. Right: +750. Wrong: −250 and you\'re locked out.',
  },
  bomb: {
    name: 'Pass the Bomb',
    desc: 'Answer correctly, then pick who gets the bomb next! Holding it when it blows up costs you 500.',
  },
  tiebreak: {
    name: 'Sudden Death!',
    desc: 'It\'s a tie! Only the tied players play one last bomb. Whoever is holding it when it goes off loses.',
  },
  final: {
    name: 'The Final Countdown',
    desc: 'Your points are your podium! Podiums sink until you answer. Fastest right answer shoots you up, wrong drops you. Hit the floor and you\'re out. Last one standing wins!',
  },
};

const DEFAULT_ROUNDS = ['points', 'fastest', 'buzzin', 'bomb', 'bomb', 'final'];
const MAX_PLAYERS = 8;

const T = {
  roundIntro: 6000,
  answer: 15000,
  fastest: 12000,
  final: 12000,
  buzzOpen: 12000,
  buzzReopen: 8000,
  buzzAnswer: 7000,
  reveal: 5500,
  roundScores: 7000,
  bombFeedback: 1300,
  bombPick: 12000,
  bombExplode: 6000,
  bombFuseMin: 18000,
  bombFuseMax: 75000,
  questionLead: 400,
};

// TIME_SCALE=0.3 speeds everything up (handy for testing)
const SCALE = Number(process.env.TIME_SCALE || 1);
if (SCALE !== 1) for (const k of Object.keys(T)) T[k] = Math.round(T[k] * SCALE);

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function randId(n = 8) {
  const c = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let s = '';
  for (let i = 0; i < n; i++) s += c[Math.floor(Math.random() * c.length)];
  return s;
}

class Game {
  constructor({ getQuestions, onChange, registry, clock, funds }) {
    this.clock = clock || new Clock();
    this.funds = funds || (() => null); // tonight's pit: what a player can still stake (null = no pit)
    this.stakeBank = new Map(); // the quiz stake: id -> { name, avatar, colour, paid, back }; kept after the game for the night's total
    this.getQuestions = getQuestions; // () => [{q, options[], answer, category}]
    this.onChange = onChange; // called whenever state changes
    this.registry = registry || { list: [] }; // players, shared with the other game
    // question texts already asked: kept on disk so a container restart doesn't bring old questions back
    this.usedFile = path.join(process.env.DATA_DIR || path.join(__dirname, 'data'), 'used-questions.json');
    this.used = new Set();
    this.recentAnswers = []; // the last couple of hundred answers, across games and restarts
    try {
      const saved = JSON.parse(fs.readFileSync(this.usedFile, 'utf8'));
      if (Array.isArray(saved)) this.used = new Set(saved);
      else { this.used = new Set(saved.used || []); this.recentAnswers = saved.recent || []; }
    } catch (e) {}
    this.gameAnswers = new Set(); // answers already given this game, so 'Oasis' doesn't come up twice in one night
    this.gameAsked = new Set();
    this.settings = { questionsPerRound: 5, categories: null, rounds: DEFAULT_ROUNDS.slice(), stake: 50 };
    this.timer = null;
    this.fuseTimer = null;
    this.resetToLobby();
  }

  get players() { return this.registry.list; }
  set players(v) { this.registry.list = v; }

  // ---------- helpers ----------
  now() { return this.clock.now(); }
  changed() { this.onChange(); }
  // ---------- computer players ----------
  bots() { return this.players.filter(p => p.bot && p.connected); }
  later(ms, fn) { this.botTimers = this.botTimers || []; this.botTimers.push(this.clock.setTimeout(fn, ms)); }
  clearBots() { (this.botTimers || []).forEach(t => this.clock.clearTimeout(t)); this.botTimers = []; }
  botsPlayQuestion() {
    this.clearBots();
    const t = this.roundType, q = this.q;
    if (!q) return;
    if (t === 'buzzin') return this.botsMaybeBuzz(T.buzzOpen);
    const window = t === 'fastest' ? T.fastest : t === 'final' ? T.final : T.answer;
    for (const b of this.bots()) {
      // sharper bots answer faster
      const ms = Bots.rand(.18, .75 - (b.skill - .4) * .5) * window;
      this.later(ms, () => { if (this.q === q && this.phase === 'question') this.answer(b.id, Bots.answer(b, q.correct)); });
    }
  }
  botsMaybeBuzz(window) {
    const q = this.q;
    for (const b of this.bots()) {
      if (this.buzz && this.buzz.locked.has(b.id)) continue;
      // a bot only buzzes if it "knows" it (or fancies a gamble)
      const knows = Math.random() < b.skill;
      if (!knows && Math.random() > .25) continue;
      const ms = Bots.rand(.15, .8) * window;
      this.later(ms, () => {
        if (this.q !== q || this.phase !== 'question' || !this.buzz || !this.buzz.open) return;
        this.buzzIn(b.id);
        if (this.buzz.currentId === b.id) {
          this.later(Bots.rand(900, 2600), () => {
            if (this.q === q && this.buzz && this.buzz.currentId === b.id) this.answer(b.id, knows ? q.correct : Bots.answer({ skill: 0 }, q.correct));
          });
        }
      });
    }
  }
  botBombTurn() {
    if (!this.bomb || !this.q) return;
    const b = this.player(this.bomb.holderId);
    if (!b || !b.bot) return;
    const q = this.q;
    this.later(Bots.rand(1800, 4500) * (1.3 - b.skill * .5), () => {
      if (this.q === q && this.bomb && this.bomb.holderId === b.id && !this.bomb.exploded) this.answer(b.id, Bots.answer(b, q.correct));
    });
  }
  addBot(byId) {
    if (byId !== 'tv' && !this.isHost(byId)) return;
    if (this.phase !== 'lobby' || this.players.length >= MAX_PLAYERS) return;
    const b = Bots.makeBot(this.players, COLOURS, SOUNDS); if (!b) return;
    const takenAv = new Set(this.players.map(p => p.avatar));
    if (takenAv.has(b.avatar)) b.avatar = AVATARS.find(a => !takenAv.has(a)) || b.avatar;
    this.players.push(b);
    this.changed();
  }

  clearTimers() {
    this.clearBots();
    this.clock.clearTimeout(this.timer); this.timer = null;
    this.clock.clearTimeout(this.fuseTimer); this.fuseTimer = null;
    clearInterval(this.heatTimer); this.heatTimer = null;
  }
  schedule(ms, fn) {
    this.clock.clearTimeout(this.timer);
    this.timer = this.clock.setTimeout(() => { this.timer = null; fn(); }, ms);
  }
  setDeadline(ms) { this.deadline = ms ? this.now() + ms : null; this.deadlineTotal = ms || null; }
  connected() { return this.players.filter(p => p.connected); }
  player(id) { return this.players.find(p => p.id === id); }
  host() { return this.players.find(p => p.connected && !p.bot) || this.players.find(p => !p.bot) || null; }
  isHost(id) { const h = this.host(); return !!h && h.id === id; }
  get roundType() { return this.tiebreak ? 'bomb' : this.settings.rounds[this.roundIndex]; }
  // who's in the bomb: everyone, or just the tied players in a sudden-death tie-break
  bombLive() { return this.connected().filter(p => !this.tiebreak || this.tiebreak.includes(p.id)); }

  resetToLobby() {
    this.clearTimers();
    this.tiebreak = null;
    this.phase = 'lobby';
    this.roundIndex = -1;
    this.gameAnswers = new Set(); this.gameAsked = new Set();
    this.qIndex = 0;
    this.q = null;
    this.reveal = null;
    this.bomb = null;
    this.buzz = null;
    this.setDeadline(0);
    this.winners = null;
    this.fc = null; this.finalRanking = null;
  }

  // ---------- players ----------
  join({ name, colour, token, avatar, sound }) {
    name = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 14);
    if (token) {
      const existing = this.players.find(p => p.token === token);
      if (existing) {
        if (name) existing.name = name;
        existing.connected = true;
        this.changed();
        return { player: existing };
      }
    }
    if (!name) return { error: 'Please enter a name.' };
    if (this.players.length >= MAX_PLAYERS) return { error: 'Sorry, the game is full (8 players max).' };
    if (this.players.some(p => p.name.toLowerCase() === name.toLowerCase())) {
      return { error: 'Someone already has that name.' };
    }
    const taken = new Set(this.players.map(p => p.colour));
    let col = COLOURS.find(c => c.id === colour && !taken.has(c.id)) || COLOURS.find(c => !taken.has(c.id));
    const takenAv = new Set(this.players.map(p => p.avatar));
    const av = AVATARS.includes(avatar) && !takenAv.has(avatar) ? avatar : (AVATARS.find(a => !takenAv.has(a)) || AVATARS[0]);
    const p = {
      id: randId(6), token: randId(16), name, colour: col.id, score: 0, connected: true, joinedAt: this.now(),
      avatar: av, sound: SOUNDS.includes(sound) ? sound : SOUNDS[this.players.length % SOUNDS.length], streak: 0,
    };
    this.players.push(p);
    this.changed();
    return { player: p };
  }

  updateProfile(id, { avatar, sound, colour, name }) {
    const p = this.player(id);
    if (!p) return;
    if (typeof name === 'string') {
      const nm = name.trim().replace(/\s+/g, ' ').slice(0, 14);
      if (nm && !this.players.some(o => o !== p && o.name.toLowerCase() === nm.toLowerCase())) p.name = nm;
    }
    if (AVATARS.includes(avatar) && !this.players.some(o => o !== p && o.avatar === avatar)) p.avatar = avatar;
    if (SOUNDS.includes(sound)) p.sound = sound;
    if (COLOURS.some(c => c.id === colour) && !this.players.some(o => o !== p && o.colour === colour)) p.colour = colour;
    this.changed();
  }

  setConnected(id, val) {
    const p = this.player(id);
    if (!p) return;
    p.connected = val;
    if (!val && this.phase === 'question') this.onPlayerGone(p);
    this.changed();
  }

  kick(byId, targetId) {
    if (!this.isHost(byId) || byId === targetId) return;
    const p = this.player(targetId);
    if (!p) return;
    this.players = this.players.filter(x => x !== p);
    if (this.phase === 'question') this.onPlayerGone(p);
    this.changed();
    return p;
  }

  leave(id) {
    const p = this.player(id);
    if (!p) return;
    this.players = this.players.filter(x => x !== p);
    if (this.phase === 'question') this.onPlayerGone(p);
    if (!this.players.length) this.resetToLobby();
    this.changed();
  }

  onPlayerGone(p) {
    if (!this.q) return;
    const t = this.roundType;
    if (t === 'bomb' && this.bomb && this.bomb.holderId === p.id) {
      this.bomb.choosing = false;
      this.passBomb();
      this.nextBombQuestion();
    } else if (t === 'buzzin' && this.buzz && this.buzz.currentId === p.id) {
      this.buzzWrong(p, true);
    } else if (['points', 'fastest', 'final'].includes(t)) {
      this.checkAllAnswered();
    }
  }

  // ---------- the final countdown (Buzz! style) ----------
  // your score becomes the height of your podium. During each question every podium sinks until its player
  // answers; the first right answer gets a boost, a wrong answer drops you. Hit zero and you're out.
  // Last one standing wins the whole game. Players at the bottom are lifted to at least 40% of the leader's
  // height, so they've still got a fighting chance.
  setupFinal() {
    const top = Math.max(0, ...this.players.map(p => p.score));
    const base = top > 0 ? top : 1000;
    const floor = Math.max(100, Math.round(base * 0.4 / 10) * 10);
    for (const p of this.players) p.score = top > 0 ? Math.max(p.score, floor) : base;
    const max = Math.max(...this.players.map(p => p.score), 100), U = max / 10;
    this.fc = {
      max, drain: U * 0.25, // points lost per second while you haven't answered
      boost: Math.round(U * 1.5 / 10) * 10, // first correct answer
      wrong: Math.round(U * 1 / 10) * 10, // wrong answer
      out: new Map(), // id -> { q, raw }
    };
  }
  standing() { return this.players.filter(p => !(this.fc && this.fc.out.has(p.id))); }
  liveTower(p) {
    if (!this.fc || !this.q || this.phase !== 'question') return p.score;
    const a = this.q.answers.get(p.id), until = a ? a.at : this.now();
    return p.score - this.fc.drain * (until - this.q.startedAt) / 1000 / SCALE;
  }
  finishFinal() {
    this.clearTimers();
    const fc = this.fc, st = this.standing().sort((a, b) => b.score - a.score);
    const out = this.players.filter(p => fc.out.has(p.id)).sort((a, b) => {
      const x = fc.out.get(a.id), y = fc.out.get(b.id);
      return y.q - x.q || y.raw - x.raw;
    });
    this.finalRanking = [...st, ...out].map(p => p.id);
    this.forceEnd = true; // the countdown decides the winner: no tie-break bomb
    this.gameOver();
  }

  // ---------- questions ----------
  saveUsed() {
    clearTimeout(this.usedSave); // real timer: just a file save
    this.usedSave = setTimeout(() => {
      try { fs.mkdirSync(path.dirname(this.usedFile), { recursive: true }); fs.writeFileSync(this.usedFile, JSON.stringify({ used: [...this.used], recent: this.recentAnswers })); } catch (e) {}
    }, 2000);
  }
  pool() {
    const all = this.getQuestions();
    const cats = this.settings.categories;
    return cats && cats.length ? all.filter(q => cats.includes(q.category)) : all;
  }

  draw() {
    let pool = this.pool();
    if (!pool.length) pool = this.getQuestions();
    let fresh = pool.filter(q => !this.used.has(q.q));
    if (!fresh.length) {
      // every question has been asked: start the bank again, but not with tonight's ones
      for (const q of pool) if (!this.gameAsked.has(q.q)) this.used.delete(q.q);
      fresh = pool.filter(q => !this.used.has(q.q));
      if (!fresh.length) { for (const q of pool) this.used.delete(q.q); fresh = pool; }
    }
    const ans = q => String(q.options[q.answer]).trim().toLowerCase();
    // never the same answer twice in one game, and steer clear of answers from the last few games too
    const varied = fresh.filter(q => !this.gameAnswers.has(ans(q)));
    if (varied.length) fresh = varied;
    const recent = new Set(this.recentAnswers);
    const unfamiliar = fresh.filter(q => !recent.has(ans(q)));
    if (unfamiliar.length) fresh = unfamiliar;
    // mix the categories up: avoid the same category twice in a row when there's a choice
    const notSameCat = fresh.filter(q => q.category !== this.lastCategory);
    if (notSameCat.length && !(this.settings.categories && this.settings.categories.length === 1)) fresh = notSameCat;
    const pick = fresh[Math.floor(Math.random() * fresh.length)];
    this.lastCategory = pick.category;
    this.used.add(pick.q); this.gameAsked.add(pick.q); this.gameAnswers.add(ans(pick));
    this.recentAnswers.push(ans(pick)); if (this.recentAnswers.length > 200) this.recentAnswers.splice(0, this.recentAnswers.length - 200);
    this.saveUsed();
    const correctText = pick.options[pick.answer];
    const options = shuffle(pick.options);
    const correct = options.indexOf(correctText);
    // swap one wrong answer for a comedy one
    let joke = null;
    const wrongs = [0, 1, 2, 3].filter(i => i !== correct && i < options.length);
    const jt = wrongs.length ? (pick.joke || jokeFor(pick.category, correctText, options)) : null;
    if (jt) { joke = wrongs[Math.floor(Math.random() * wrongs.length)]; options[joke] = jt; }
    return { text: pick.q, options, correct, joke, category: pick.category };
  }

  // ---------- flow ----------
  start(byId, settings = {}) {
    if (byId !== 'tv' && !this.isHost(byId)) return;
    if (this.phase !== 'lobby' && this.phase !== 'gameOver') return;
    if (!this.connected().length) return;
    if (settings.questionsPerRound) {
      const n = Number(settings.questionsPerRound);
      if ([3, 5, 8, 10].includes(n)) this.settings.questionsPerRound = n;
    }
    if (Array.isArray(settings.categories)) {
      const valid = new Set(this.getQuestions().map(q => q.category));
      const cats = settings.categories.filter(c => valid.has(c));
      this.settings.categories = cats.length ? cats : null;
    }
    if (Array.isArray(settings.rounds)) {
      const r = settings.rounds.filter(x => ROUND_DEFS[x]);
      if (r.length) this.settings.rounds = r;
    }
    if (settings.stake != null && [0, 20, 50, 100].includes(Number(settings.stake))) this.settings.stake = Number(settings.stake);
    for (const p of this.players) { p.score = 0; p.streak = 0; }
    this.resetToLobby();
    this.takeStakes();
    this.nextRound();
  }

  // ---------- the quiz stake: everyone antes up, the top three share the pot (60/30/10) ----------
  takeStakes() {
    this.stakeBank = new Map(); this.stakeResult = null;
    const ante = this.settings.stake;
    if (!ante) return;
    this.sessionId = 'S' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); // for the night's running money total
    for (const p of this.connected()) {
      if (p.bot) continue;
      const f = this.funds(p.id);
      if (f != null && f < ante) continue; // skint: plays for fun
      this.stakeBank.set(p.id, { id: p.id, name: p.name, avatar: p.avatar, colour: p.colour, paid: ante, back: 0 });
    }
    if (this.stakeBank.size < 2) this.stakeBank = new Map(); // no point staking against nobody
  }
  payStakes(refund) {
    const bank = this.stakeBank; if (!bank.size || this.stakeResult) return;
    const pot = [...bank.values()].reduce((s, a) => s + a.paid, 0);
    if (refund) { for (const a of bank.values()) a.back = a.paid; this.stakeResult = { pot, refunded: true, payouts: [] }; return; }
    // finishing order among the players who staked (the final countdown's order if there was one, else points)
    const order = (this.finalRanking || []).filter(id => bank.has(id));
    for (const p of this.players.slice().sort((a, b) => b.score - a.score)) if (bank.has(p.id) && !order.includes(p.id)) order.push(p.id);
    const n = order.length, shares = n >= 4 ? [60, 30, 10] : n === 3 ? [70, 30] : [100];
    // players level on points share the prizes for the places they cover (the final countdown order is never level)
    const score = id => (this.players.find(p => p.id === id) || { score: 0 }).score;
    const useScores = !(this.finalRanking && this.finalRanking.length);
    let paid = 0, i = 0;
    const amounts = shares.map((s, k) => (k === shares.length - 1 ? 0 : Math.floor(pot * s / 100)));
    amounts[amounts.length - 1] = pot - amounts.reduce((s, x) => s + x, 0);
    while (i < n && i < shares.length) {
      let j = i + 1;
      if (useScores) while (j < n && score(order[j]) === score(order[i])) j++;
      const prize = amounts.slice(i, Math.min(j, amounts.length)).reduce((s, x) => s + x, 0), each = Math.floor(prize / (j - i));
      for (let k = i; k < j; k++) { const amt = each + (k - i < prize - each * (j - i) ? 1 : 0); bank.get(order[k]).back += amt; paid += amt; }
      i = j;
    }
    this.stakeResult = { pot, payouts: order.map(id => ({ id, amt: bank.get(id).back })).filter(x => x.amt > 0) };
  }
  money() { return [...this.stakeBank.values()].map(a => ({ ...a })); }

  playAgain(byId) {
    if (byId !== 'tv' && !this.isHost(byId)) return;
    if (this.phase !== 'gameOver') return;
    this.start(byId);
  }

  endGame(byId) {
    if (byId !== 'tv' && !this.isHost(byId)) return;
    if (this.phase !== 'gameOver') this.payStakes(true); // ended early: everyone gets their stake back
    for (const p of this.players) p.score = 0;
    this.resetToLobby();
    this.changed();
  }

  nextRound() {
    this.roundIndex++;
    this.q = null; this.reveal = null; this.bomb = null; this.buzz = null;
    if (this.roundIndex >= this.settings.rounds.length) return this.gameOver();
    this.qIndex = 0;
    this.roundStart = new Map(this.players.map(p => [p.id, p.score]));
    this.fc = null;
    if (this.roundType === 'final') this.setupFinal();
    this.phase = 'roundIntro';
    this.setDeadline(T.roundIntro);
    this.schedule(T.roundIntro, () => {
      if (this.roundType === 'bomb') this.startBombRound();
      else this.nextQuestion();
    });
    this.changed();
  }

  nextQuestion() {
    if (this.roundType === 'final') {
      if (this.standing().length <= 1 || this.qIndex >= 30) return this.finishFinal();
    } else if (this.qIndex >= this.settings.questionsPerRound) return this.roundScores();
    this.qIndex++;
    this.q = this.draw();
    this.q.answers = new Map(); // playerId -> {choice, at}
    this.q.deltas = new Map(); // playerId -> points
    this.q.startedAt = this.now();
    this.reveal = null;
    this.phase = 'question';
    const t = this.roundType;
    if (t === 'buzzin') {
      this.buzz = { open: true, currentId: null, locked: new Set(), log: [] };
      this.setDeadline(T.buzzOpen);
      this.schedule(T.buzzOpen, () => this.doReveal());
      this.botsPlayQuestion();
    } else {
      const ms = t === 'fastest' ? T.fastest : t === 'final' ? T.final : T.answer;
      this.setDeadline(ms);
      this.q.duration = ms;
      this.schedule(ms, () => this.doReveal());
      this.botsPlayQuestion();
    }
    this.changed();
  }

  answer(id, choice) {
    const p = this.player(id);
    choice = Number(choice);
    if (!p || this.phase !== 'question' || !this.q || !(choice >= 0 && choice <= 3)) return;
    const t = this.roundType;
    if (t === 'bomb') return this.bombAnswer(p, choice);
    if (t === 'buzzin') return this.buzzAnswer(p, choice);
    if (this.q.answers.has(id)) return; // no changing answers
    if (t === 'final' && (this.fc.out.has(id) || this.liveTower(p) <= 0)) return; // already on the floor
    this.q.answers.set(id, { choice, at: this.now() });
    this.changed();
    this.checkAllAnswered();
  }

  checkAllAnswered() {
    if (this.phase !== 'question' || !this.q) return;
    let live = this.connected();
    if (this.roundType === 'final') live = live.filter(p => !this.fc.out.has(p.id) && this.liveTower(p) > 0);
    if (live.length && live.every(p => this.q.answers.has(p.id))) {
      this.clock.clearTimeout(this.timer);
      this.schedule(T.questionLead, () => this.doReveal());
    }
  }

  doReveal() {
    if (this.phase !== 'question' || !this.q) return;
    const t = this.roundType;
    const q = this.q;
    if (t === 'final') this.revealFinal(q);
    else if (['points', 'fastest'].includes(t)) {
      for (const p of this.players) {
        const a = q.answers.get(p.id);
        const right = a && a.choice === q.correct;
        let d = 0;
        if (t === 'points') d = right ? 500 : 0;
        else if (t === 'fastest') {
          if (right) {
            const frac = Math.max(0, 1 - (a.at - q.startedAt) / q.duration);
            d = Math.round((250 + 750 * frac) / 10) * 10;
          }
        }
        if (d) { q.deltas.set(p.id, d); p.score += d; }
        if (right) p.streak = (p.streak || 0) + 1;
        else if (p.connected || a) p.streak = 0;
      }
    }
    // buzz deltas are applied live
    const results = this.players.map(p => {
      const a = q.answers.get(p.id);
      return {
        id: p.id,
        choice: a ? a.choice : null,
        correct: a ? a.choice === q.correct : false,
        delta: q.deltas.get(p.id) || 0,
        ms: a ? a.at - q.startedAt : null,
        first: q.firstId === p.id,
        out: !!(q.knockedOut && q.knockedOut.has(p.id)),
      };
    });
    this.reveal = { correct: q.correct, joke: q.joke, results };
    this.buzz && (this.buzz.open = false);
    this.phase = 'reveal';
    this.setDeadline(T.reveal);
    this.schedule(T.reveal, () => this.nextQuestion());
    this.changed();
  }

  revealFinal(q) {
    const fc = this.fc, end = Math.min(this.now(), q.startedAt + q.duration);
    const rights = [...q.answers.entries()].filter(([, a]) => a.choice === q.correct).sort((x, y) => x[1].at - y[1].at);
    q.firstId = rights.length ? rights[0][0] : null;
    q.knockedOut = new Set();
    for (const p of this.standing()) {
      const a = q.answers.get(p.id), right = a && a.choice === q.correct;
      let d = -fc.drain * ((a ? a.at : end) - q.startedAt) / 1000 / SCALE;
      if (right && q.firstId === p.id) d += fc.boost;
      else if (a && !right) d -= fc.wrong;
      const raw = p.score + d;
      if (raw <= 0) { fc.out.set(p.id, { q: this.qIndex, raw }); q.knockedOut.add(p.id); d = -p.score; p.score = 0; }
      else { p.score = Math.round(raw / 10) * 10; d = Math.round(d / 10) * 10; }
      q.deltas.set(p.id, Math.round(d));
      if (right) p.streak = (p.streak || 0) + 1; else p.streak = 0;
    }
  }

  roundScores() {
    this.phase = 'roundScores';
    this.q = null; this.reveal = null;
    const isLast = this.roundIndex >= this.settings.rounds.length - 1;
    this.setDeadline(T.roundScores);
    this.schedule(T.roundScores, () => (isLast ? this.gameOver() : this.nextRound()));
    this.changed();
  }

  gameOver() {
    this.clearTimers();
    // a tie at the top? Sudden death: the tied players play one more bomb
    const live = this.connected(), top = live.length ? Math.max(...live.map(p => p.score)) : 0;
    const tied = live.filter(p => p.score === top);
    if (tied.length >= 2 && !this.forceEnd) return this.startTiebreak(tied.map(p => p.id));
    this.forceEnd = false;
    this.phase = 'gameOver';
    this.payStakes(false);

    this.q = null; this.reveal = null; this.bomb = null; this.buzz = null;
    this.setDeadline(0);
    this.changed();
  }

  startTiebreak(ids) {
    this.tiebreak = ids;
    this.q = null; this.reveal = null; this.bomb = null; this.buzz = null;
    this.phase = 'roundIntro';
    this.setDeadline(T.roundIntro);
    this.schedule(T.roundIntro, () => this.startBombRound());
    this.changed();
  }
  endTiebreak() {
    this.tiebreak = null;
    this.q = null; this.bomb = null;
    // if three or more were tied there may still be a tie: gameOver() checks again
    this.gameOver();
  }

  // ---------- buzz in ----------
  buzzIn(id) {
    const p = this.player(id);
    if (!p || this.phase !== 'question' || this.roundType !== 'buzzin') return;
    const b = this.buzz;
    if (!b.open || b.currentId || b.locked.has(id)) return;
    b.open = false;
    b.currentId = id;
    b.buzzedAt = this.now();
    this.setDeadline(T.buzzAnswer);
    this.schedule(T.buzzAnswer, () => this.buzzWrong(p, true));
    this.changed();
  }

  buzzAnswer(p, choice) {
    const b = this.buzz;
    if (b.currentId !== p.id) return;
    this.q.answers.set(p.id, { choice, at: this.now() });
    if (choice === this.q.correct) {
      this.q.deltas.set(p.id, 750);
      p.score += 750;
      p.streak = (p.streak || 0) + 1;
      b.currentId = null;
      this.clock.clearTimeout(this.timer);
      this.doReveal();
    } else {
      this.buzzWrong(p, false);
    }
  }

  buzzWrong(p, timedOut) {
    const b = this.buzz;
    if (!b || b.currentId !== p.id) return;
    if (timedOut && !this.q.answers.has(p.id)) this.q.answers.set(p.id, { choice: null, at: this.now() });
    this.q.deltas.set(p.id, (this.q.deltas.get(p.id) || 0) - 250);
    p.score -= 250;
    p.streak = 0;
    b.locked.add(p.id);
    b.currentId = null;
    const remaining = this.connected().filter(x => !b.locked.has(x.id));
    if (!remaining.length) {
      this.clock.clearTimeout(this.timer);
      return this.doReveal();
    }
    b.open = true;
    this.setDeadline(T.buzzReopen);
    this.schedule(T.buzzReopen, () => this.doReveal());
    this.botsMaybeBuzz(T.buzzReopen);
    this.changed();
  }

  // ---------- pass the bomb ----------
  startBombRound() {
    const n = this.bombLive().length;
    this.bomb = { left: this.tiebreak ? 1 : n >= 4 ? 2 : 1, number: 0, holderId: null, feedback: null, exploded: null };
    this.startBomb();
  }

  startBomb() {
    const live = this.bombLive();
    if (!live.length) return this.tiebreak ? this.endTiebreak() : this.roundScores();
    const b = this.bomb;
    b.number++;
    b.exploded = null;
    b.holderId = live[Math.floor(Math.random() * live.length)].id;
    b.passes = 0; b.choosing = false; b.lastPass = null;
    const fuse = T.bombFuseMin + Math.random() * (T.bombFuseMax - T.bombFuseMin);
    b.fuseEndsAt = this.now() + fuse;
    b.fuseStart = this.now();
    // what the screens show is a bluff: it ramps against a decoy fuse (could be shorter or longer than the
    // real one) and wobbles about, so the sights and sounds never give away when it'll actually go bang
    b.decoy = fuse * (0.55 + Math.random() * 0.9);
    b.wobble = 0;
    this.clock.clearTimeout(this.fuseTimer);
    this.fuseTimer = this.clock.setTimeout(() => this.explode(), fuse);
    // keep screens updated as the fuse burns down, so the tension builds smoothly
    clearInterval(this.heatTimer);
    this.heatTimer = setInterval(() => {
      if (this.clock.paused || this.phase !== 'question' || !this.bomb || this.bomb.exploded) return;
      const bb = this.bomb;
      bb.wobble = Math.max(-.15, Math.min(.15, bb.wobble + (Math.random() - .5) * .14));
      this.changed();
    }, 1000);
    this.nextBombQuestion();
  }

  passBomb() {
    const live = this.bombLive();
    if (!live.length) return;
    const order = live;
    const idx = order.findIndex(p => p.id === this.bomb.holderId);
    this.bomb.holderId = order[(idx + 1) % order.length].id;
    this.bomb.passes++;
  }

  nextBombQuestion() {
    if (!this.bomb || this.bomb.exploded) return;
    const holder = this.player(this.bomb.holderId);
    if (!holder || !holder.connected) {
      if (!this.bombLive().length) return;
      this.passBomb();
    }
    this.bomb.choosing = false;
    this.q = this.draw();
    this.q.answers = new Map();
    this.q.deltas = new Map();
    this.q.startedAt = this.now();
    this.q.locked = false;
    this.bomb.feedback = null;
    this.phase = 'question';
    this.setDeadline(0);
    this.changed();
    this.botBombTurn();
  }

  bombAnswer(p, choice) {
    const b = this.bomb;
    if (!b || b.exploded || b.choosing || b.holderId !== p.id || this.q.locked) return;
    this.q.locked = true;
    const right = choice === this.q.correct;
    p.streak = right ? (p.streak || 0) + 1 : 0;
    b.feedback = { playerId: p.id, choice, correct: this.q.correct, right };
    this.changed();
    this.schedule(T.bombFeedback, () => {
      if (b.exploded) return;
      if (right) this.startBombPick(p);
      else this.nextBombQuestion();
    });
  }

  // the holder got it right: they choose who gets the bomb next (the fuse keeps burning, so be quick!)
  startBombPick(p) {
    const b = this.bomb;
    const targets = this.bombLive().filter(x => x.id !== p.id);
    if (!targets.length) return this.nextBombQuestion();
    b.choosing = true; b.feedback = null;
    this.changed();
    const num = b.number, passes = b.passes;
    this.schedule(T.bombPick, () => { if (b.choosing && b.number === num && b.passes === passes) this.passBombTo(p.id, Bots.pick(targets).id); });
    if (p.bot) {
      // computer players love to bomb the leader
      const leader = targets.slice().sort((a, c) => c.score - a.score)[0];
      const pickId = Math.random() < .6 ? leader.id : Bots.pick(targets).id;
      this.later(Bots.rand(1200, 3000), () => { if (b.choosing && b.number === num && b.passes === passes) this.passBombTo(p.id, pickId); });
    }
  }
  passBombTo(fromId, toId) {
    const b = this.bomb;
    if (!b || b.exploded || !b.choosing || b.holderId !== fromId || fromId === toId) return;
    const to = this.player(toId); if (!to || !to.connected || (this.tiebreak && !this.tiebreak.includes(toId))) return;
    b.choosing = false;
    b.holderId = toId; b.passes++;
    b.lastPass = { from: fromId, to: toId };
    this.nextBombQuestion();
  }

  explode() {
    this.clock.clearTimeout(this.timer);
    clearInterval(this.heatTimer); this.heatTimer = null;
    const b = this.bomb;
    if (!b) return;
    const holder = this.player(b.holderId);
    if (holder) holder.score -= 500;
    b.exploded = { playerId: b.holderId, question: this.q ? { text: this.q.text, options: this.q.options, correct: this.q.correct } : null };
    b.left--;
    this.phase = 'bombExplode';
    this.q = null;
    this.setDeadline(T.bombExplode);
    this.schedule(T.bombExplode, () => (this.tiebreak ? this.endTiebreak() : b.left > 0 ? this.startBomb() : this.roundScores()));
    this.changed();
  }

  // ---------- views ----------
  view(forPlayerId, joinInfo) {
    const t = this.roundType;
    const remainingMs = this.deadline ? Math.max(0, this.deadline - this.now()) : null;
    const v = {
      phase: this.phase,
      roundIndex: this.roundIndex,
      roundCount: this.settings.rounds.length,
      round: t ? (this.tiebreak ? { type: 'bomb', ...ROUND_DEFS.tiebreak, tiebreak: true, players: this.tiebreak } : { type: t, ...ROUND_DEFS[t] }) : null,
      qNum: this.qIndex,
      qTotal: this.settings.questionsPerRound,
      remainingMs,
      totalMs: this.deadlineTotal,
      hostId: this.host() ? this.host().id : null,
      settings: this.settings,
      stakes: this.stakeBank.size ? { ante: this.settings.stake, pot: [...this.stakeBank.values()].reduce((s, a) => s + a.paid, 0), ids: [...this.stakeBank.keys()], result: this.stakeResult || null } : null,
      players: this.players.map(p => ({
        id: p.id, name: p.name, colour: p.colour, score: p.score, connected: p.connected,
        avatar: p.avatar, sound: p.sound, streak: p.streak || 0, bot: !!p.bot,
        roundGain: this.roundStart && this.roundStart.has(p.id) ? p.score - this.roundStart.get(p.id) : 0,
        answered: !!(this.q && this.q.answers && this.q.answers.has(p.id)),
        out: !!(this.fc && this.fc.out.has(p.id)),
        ansMs: this.fc && this.q && this.q.answers && this.q.answers.has(p.id) ? this.q.answers.get(p.id).at - this.q.startedAt : null,
      })),
      colours: COLOURS,
      avatars: AVATARS,
      sounds: SOUNDS,
      roundDefs: ROUND_DEFS,
    };
    if (this.q) {
      v.question = { text: this.q.text, options: this.q.options, category: this.q.category };
    }
    if (this.reveal) v.reveal = this.reveal;
    if (this.buzz && t === 'buzzin') {
      v.buzz = { open: this.buzz.open, currentId: this.buzz.currentId, locked: [...this.buzz.locked] };
    }
    if (this.bomb && t === 'bomb') {
      const b = this.bomb;
      v.bomb = {
        holderId: b.holderId, feedback: b.feedback, exploded: b.exploded, number: b.number, choosing: !!b.choosing, lastPass: b.lastPass || null,
        total: b.number + b.left - (b.exploded ? 0 : 1) + (b.exploded ? 0 : 0),
        // fuse progress is deliberately vague: 0..1 of elapsed, client uses it for tick speed
        heat: b.fuseEndsAt ? Math.max(0, Math.min(1, (this.now() - b.fuseStart) / (b.decoy || (b.fuseEndsAt - b.fuseStart)) + (b.wobble || 0))) : 0,
      };
    }
    if (this.phase === 'gameOver' || this.phase === 'roundScores') {
      v.ranking = this.players.slice().sort((a, b) => b.score - a.score).map(p => p.id);
      if (this.phase === 'gameOver' && this.finalRanking) v.ranking = this.finalRanking.filter(id => this.player(id)).concat(v.ranking.filter(id => !this.finalRanking.includes(id)));
    }
    if (this.fc && t === 'final') {
      v.fc = { max: this.fc.max, drain: this.fc.drain, boost: this.fc.boost, wrong: this.fc.wrong, standing: this.standing().length,
        elapsedMs: this.q && this.phase === 'question' ? this.now() - this.q.startedAt : null };
    }
    if (joinInfo) Object.assign(v, joinInfo);
    if (forPlayerId) {
      const me = this.player(forPlayerId);
      v.youId = forPlayerId;
      v.isHost = this.isHost(forPlayerId);
      if (this.q && this.q.answers && this.q.answers.has(forPlayerId)) {
        v.myAnswer = this.q.answers.get(forPlayerId).choice;
      }
      if (!me) v.kicked = true;
    }
    return v;
  }
}

module.exports = { Game, COLOURS, AVATARS, SOUNDS, ROUND_DEFS, DEFAULT_ROUNDS, T, shuffle, randId };
