'use strict';
// "The Traitors" for the living room: one sitting, faithfuls vs secret traitors, with computer players.
const { COLOURS, AVATARS, SOUNDS, shuffle } = require('./game');
const Bots = require('./bots');
const { MISSIONS, TEAMS, TASKS } = require('./traitors-missions');

const T = {
  roles: 18000, dayIntro: 5000, breakfast: 9000, mIntro: 75000, mIntroMin: 20000, missionEnd: 18000,
  discuss: 60000, vote: 30000, slate: 2600, banish: 11000, night: 25000, endVote: 20000, finale: 14000, lead: 600,
};
const SCALE = Number(process.env.TIME_SCALE || 1);
if (SCALE !== 1) for (const k of Object.keys(T)) T[k] = Math.round(T[k] * SCALE);

const MIN_PLAYERS = 5;
const MISSION_QS = 3;
const POT_PER_ANSWER = 1000;

const FLAVOUR = ["Something about them just feels off.", "They've been far too quiet.", "They're trying too hard to look innocent.",
  "My gut says so, and my gut is never wrong.", "Did anyone else see that smirk?", "They keep changing the subject."];

class TraitorsGame {
  constructor({ registry, onChange, getQuestions }) {
    this.registry = registry; this.onChange = onChange; this.getQuestions = getQuestions;
    this.used = new Set(); this.timer = null; this.botTimers = [];
    this.resetToLobby();
  }
  get players() { return this.registry.list; }
  set players(v) { this.registry.list = v; }
  now() { return Date.now(); }
  changed() { this.onChange(); }
  player(id) { return this.players.find(p => p.id === id); }
  host() { return this.players.find(p => p.connected && !p.bot) || this.players.find(p => !p.bot) || null; }
  isHost(id) { const h = this.host(); return !!h && h.id === id; }
  schedule(ms, fn) { clearTimeout(this.timer); this.timer = setTimeout(() => { this.timer = null; fn(); }, ms); }
  setDeadline(ms) { this.deadline = ms ? this.now() + ms : null; this.deadlineTotal = ms || null; }
  later(ms, fn) { this.botTimers.push(setTimeout(fn, ms)); }
  clearBots() { this.botTimers.forEach(clearTimeout); this.botTimers = []; }

  // ----- roles and life -----
  role(id) { return this.roles.get(id); }
  alive() { return this.players.filter(p => this.isAlive(p.id)); }
  isAlive(id) { return this.roles.has(id) && !this.dead.has(id); }
  traitorsAlive() { return this.alive().filter(p => this.role(p.id) === 'traitor'); }
  faithfulAlive() { return this.alive().filter(p => this.role(p.id) === 'faithful'); }
  aliveBots() { return this.alive().filter(p => p.bot); }

  resetToLobby() {
    clearTimeout(this.timer); this.timer = null; this.clearBots();
    this.phase = 'lobby'; this.day = 0;
    this.roles = new Map(); this.dead = new Map(); // id -> 'murdered' | 'banished'
    this.ready = new Set(); this.pot = 0; this.shield = null;
    this.mission = null; this.votes = new Map(); this.slates = []; this.slateIndex = 0;
    this.banished = null; this.murdered = null; this.night = null; this.recruitNight = false; this.recruited = null;
    this.traitorChat = []; this.plan = null; // secret traitor messages + the agreed target
    this.botChat = []; this.endVotes = new Map(); this.revoteAmong = null; this.result = null; this.endgame = false;
    this.stash = 0; this.tasks = new Map(); this.taskResults = new Map(); this.evidence = null;
    this.voteHistory = []; // [{day, votes:[{from,to}], banished, role}]
    this.suspicion = new Map(); // bot id -> {playerId: score}
    this.setDeadline(0);
  }

  // ----- players -----
  setConnected(id, val) { const p = this.player(id); if (!p) return; p.connected = val; this.checkEarly(); this.changed(); }
  kick(byId, targetId) {
    if (!this.isHost(byId) || byId === targetId) return;
    const p = this.player(targetId); if (!p) return;
    if (this.phase !== 'lobby') { this.dead.set(p.id, 'left'); }
    else this.players = this.players.filter(x => x !== p);
    this.checkEarly(); this.changed();
    return p;
  }
  leave(id) {
    const p = this.player(id); if (!p) return;
    if (this.phase === 'lobby' || this.phase === 'gameOver') this.players = this.players.filter(x => x !== p);
    else this.dead.set(p.id, 'left');
    this.checkEarly(); this.changed();
  }
  addBot(byId) {
    if (byId !== 'tv' && !this.isHost(byId)) return;
    if (this.phase !== 'lobby' || this.players.length >= 8) return;
    const b = Bots.makeBot(this.players, COLOURS, SOUNDS); if (!b) return;
    const takenAv = new Set(this.players.map(p => p.avatar));
    if (takenAv.has(b.avatar)) b.avatar = AVATARS.find(a => !takenAv.has(a)) || b.avatar;
    this.players.push(b); this.changed();
  }

  // ----- start -----
  start(byId) {
    if (byId !== 'tv' && !this.isHost(byId)) return;
    if (this.phase !== 'lobby' && this.phase !== 'gameOver') return;
    const live = this.players.filter(p => p.connected);
    if (live.length < MIN_PLAYERS) return;
    this.resetToLobby();
    for (const p of this.players) p.score = 0;
    const nTraitors = live.length >= 7 ? 2 : 1;
    const order = shuffle(live);
    order.forEach((p, i) => this.roles.set(p.id, i < nTraitors ? 'traitor' : 'faithful'));
    for (const b of live.filter(p => p.bot)) {
      const m = {}; for (const p of live) if (p.id !== b.id) m[p.id] = Math.random() * .6; this.suspicion.set(b.id, m);
    }
    this.phase = 'roles';
    this.setDeadline(T.roles);
    this.schedule(T.roles, () => this.startDay());
    for (const b of live.filter(p => p.bot)) this.later(Bots.rand(1500, 5000), () => this.markReady(b.id));
    this.changed();
  }
  markReady(id) {
    if (this.phase !== 'roles' || !this.roles.has(id)) return;
    this.ready.add(id); this.changed(); this.checkEarly();
  }
  playAgain(byId) { if (this.phase === 'gameOver') this.start(byId); }
  endGame(byId) { if (byId !== 'tv' && !this.isHost(byId)) return; for (const p of this.players) p.score = 0; this.resetToLobby(); this.changed(); }

  // ----- day: breakfast -> mission -> round table -----
  startDay() {
    this.clearBots();
    this.day++;
    this.assignTasks();
    this.phase = 'dayIntro';
    this.setDeadline(T.dayIntro);
    this.schedule(T.dayIntro, () => (this.day > 1 ? this.breakfast() : this.startMission()));
    this.changed();
  }
  breakfast() {
    this.phase = 'breakfast';
    this.setDeadline(T.breakfast);
    this.schedule(T.breakfast, () => (this.checkWin() || (this.alive().length <= 4 ? this.roundTable() : this.startMission())));
    this.changed();
  }

  drawQ() {
    const all = this.getQuestions();
    let fresh = all.filter(q => !this.used.has(q.q));
    if (!fresh.length) { this.used.clear(); fresh = all; }
    const q = fresh[Math.floor(Math.random() * fresh.length)];
    this.used.add(q.q);
    const right = q.options[q.answer], options = shuffle(q.options);
    return { text: q.q, options, correct: options.indexOf(right), category: q.category };
  }
  // ----- missions -----
  startMission() {
    if (!this.missionOrder || !this.missionOrder.length) this.missionOrder = process.env.MISSION_ORDER ? process.env.MISSION_ORDER.split(',') : shuffle(Object.keys(MISSIONS));
    const id = this.missionOrder.shift();
    const def = MISSIONS[id];
    const ctx = this.missionCtx();
    this.mission = { id, def, st: def.setup(ctx), ready: new Set(), result: null, introAt: this.now() };
    this.evidence = null;
    this.phase = 'missionIntro';
    this.setDeadline(T.mIntro);
    this.schedule(T.mIntro, () => this.playMission());
    for (const b of this.aliveBots()) this.later(Bots.rand(1500, 4000), () => this.missionReady(b.id));
    this.changed();
  }
  missionCtx() {
    const players = this.alive();
    let soon = null;
    return {
      players, humans: players.filter(p => !p.bot && p.connected), bots: players.filter(p => p.bot),
      later: (ms, fn) => this.later(Math.round(ms * SCALE), fn),
      changed: () => this.changed(),
      changedSoon: () => { if (!soon) soon = setTimeout(() => { soon = null; this.changed(); }, 120); },
      done: () => { if (this.phase === 'missionPlay') this.schedule(1500, () => this.finishMission()); },
      role: id => this.role(id),
      rand: Bots.rand, rint: (a, b) => a + Math.floor(Math.random() * (b - a + 1)), pick: Bots.pick, shuffle,
    };
  }
  missionReady(id) {
    if (this.phase !== 'missionIntro' || !this.isAlive(id)) return;
    this.mission.ready.add(id); this.changed(); this.checkEarly();
  }
  playMission() {
    if (this.phase !== 'missionIntro') return;
    const m = this.mission;
    m.ctx = this.missionCtx();
    this.phase = 'missionPlay';
    const dur = Math.round(m.def.duration * SCALE);
    this.setDeadline(dur);
    this.schedule(dur, () => this.finishMission());
    m.def.start(m.st, m.ctx);
    this.changed();
  }
  missionInput(id, data) {
    if (this.phase !== 'missionPlay' || !this.mission || !this.isAlive(id)) return;
    this.mission.def.input(this.mission.st, this.mission.ctx, id, data || {});
  }
  finishMission() {
    if (this.phase !== 'missionPlay') return;
    this.clearBots();
    const m = this.mission;
    const r = m.def.resolve(m.st, m.ctx);
    m.result = r;
    this.pot += r.earned || 0;
    this.stash += r.stash || 0;
    this.evidence = { mission: m.def.name, emoji: m.def.emoji, lines: r.evidence || [] };
    this.shield = null;
    if (r.shieldTo && this.isAlive(r.shieldTo) && this.alive().length > 4) this.shield = r.shieldTo;
    m.shieldWon = !!this.shield;
    this.phase = 'missionEnd';
    this.setDeadline(T.missionEnd);
    this.schedule(T.missionEnd, () => this.roundTable());
    this.changed();
  }

  // ----- round table -----
  roundTable() {
    this.clearBots();
    this.botChatter('vote');
    this.revoteAmong = null;
    this.phase = 'discuss';
    this.botChat = this.makeBotChat();
    const ms = this.endgame ? Math.round(T.discuss * .5) : T.discuss;
    this.setDeadline(ms);
    this.schedule(ms, () => this.startVote());
    this.changed();
  }
  skipDiscuss(byId) { if (this.phase === 'discuss' && (byId === 'tv' || this.isHost(byId))) this.startVote(); }
  candidates() { return (this.revoteAmong || this.alive().map(p => p.id)).filter(id => this.isAlive(id)); }
  voters() { return this.alive().filter(p => !(this.revoteAmong || []).includes(p.id) || !this.revoteAmong); }
  startVote() {
    this.clearBots();
    this.phase = 'vote'; this.votes = new Map();
    this.setDeadline(T.vote);
    this.schedule(T.vote, () => this.startSlates());
    for (const b of this.voters().filter(p => p.bot)) this.later(Bots.rand(2000, 9000), () => this.vote(b.id, this.botVote(b)));
    this.changed();
  }
  vote(id, target) {
    if (this.phase !== 'vote' || !this.voters().some(p => p.id === id) || this.votes.has(id)) return;
    if (id === target || !this.candidates().includes(target)) return;
    this.votes.set(id, target); this.changed(); this.checkEarly();
  }
  startSlates() {
    this.clearBots();
    // everyone who didn't vote gets a random vote, like a spoiled ballot you're stuck with
    for (const p of this.voters()) if (!this.votes.has(p.id)) {
      const opts = this.candidates().filter(id => id !== p.id); if (opts.length) this.votes.set(p.id, Bots.pick(opts));
    }
    this.slates = shuffle([...this.votes].map(([from, to]) => ({ from, to })));
    this.slateIndex = 0;
    this.phase = 'slates';
    this.setDeadline(0);
    this.changed();
    this.nextSlate();
  }
  nextSlate() {
    if (this.slateIndex >= this.slates.length) return this.schedule(1800, () => this.decideBanish());
    this.schedule(T.slate, () => { this.slateIndex++; this.changed(); this.nextSlate(); });
  }
  decideBanish() {
    if (!this.slates.length) { const c = this.candidates(); return c.length ? this.banish(Bots.pick(c)) : this.afterBanish(); }
    const tally = {};
    for (const s of this.slates) tally[s.to] = (tally[s.to] || 0) + 1;
    const max = Math.max(...Object.values(tally));
    const top = Object.keys(tally).filter(id => tally[id] === max);
    if (top.length > 1 && !this.revoteAmong) {
      this.revoteAmong = top;
      this.phase = 'tie'; this.setDeadline(5000);
      this.schedule(5000, () => this.startVote());
      return this.changed();
    }
    const out = top.length > 1 ? Bots.pick(top) : top[0];
    this.banish(out);
  }
  banish(id) {
    const role = this.role(id);
    this.dead.set(id, 'banished');
    if (this.shield === id) this.shield = null;
    this.banished = { id, role };
    this.voteHistory.push({ day: this.day, votes: this.slates.slice(), banished: id, role });
    this.learnFromBanish(id, role);
    this.checkTasks(id);
    this.phase = 'banish';
    this.setDeadline(T.banish);
    this.schedule(T.banish, () => this.afterBanish());
    this.changed();
  }
  afterBanish() {
    if (this.checkWin()) return;
    if (this.alive().length <= 2) return this.finale();
    if (this.alive().length <= 4) { this.endgame = true; return this.startEndVote(); }
    this.startNight();
  }

  // ----- endgame -----
  startEndVote() {
    this.clearBots();
    this.phase = 'endVote'; this.endVotes = new Map();
    this.setDeadline(T.endVote);
    this.schedule(T.endVote, () => this.resolveEndVote());
    for (const b of this.aliveBots()) this.later(Bots.rand(2000, 7000), () => this.endVote(b.id, this.botEndVote(b)));
    this.changed();
  }
  endVote(id, choice) {
    if (this.phase !== 'endVote' || !this.isAlive(id) || this.endVotes.has(id) || !['end', 'banish'].includes(choice)) return;
    this.endVotes.set(id, choice); this.changed(); this.checkEarly();
  }
  resolveEndVote() {
    if (this.phase !== 'endVote') return;
    const all = this.alive();
    const unanimous = all.every(p => this.endVotes.get(p.id) === 'end');
    this.endResult = { unanimous, votes: Object.fromEntries(this.endVotes) };
    if (unanimous) return this.finale();
    this.roundTable();
  }

  // ----- night -----
  startNight() {
    this.clearBots();
    if (this.plan && this.plan.day < this.day) this.plan = null;
    this.recruitNight = this.banished && this.banished.role === 'traitor' && this.traitorsAlive().length >= 1 && this.faithfulAlive().length >= 3 && !this.recruitedOnce;
    this.night = { picks: new Map(), decoys: new Map() };
    this.phase = 'night';
    this.setDeadline(T.night);
    this.botChatter('night');
    this.schedule(T.night, () => this.resolveNight());
    for (const b of this.aliveBots()) {
      this.later(Bots.rand(3000, 10000), () => {
        if (this.role(b.id) === 'traitor') this.nightPick(b.id, this.botNightPick(b));
        else this.nightPick(b.id, Bots.pick(this.alive().filter(p => p.id !== b.id)).id);
      });
    }
    this.changed();
  }
  nightTargets(id) {
    if (this.role(id) === 'traitor') return this.faithfulAlive().map(p => p.id);
    return this.alive().filter(p => p.id !== id).map(p => p.id);
  }
  nightPick(id, target) {
    if (this.phase !== 'night' || !this.isAlive(id) || !this.nightTargets(id).includes(target)) return;
    const n = this.night;
    if (this.role(id) === 'traitor') n.picks.set(id, target); else n.decoys.set(id, target);
    this.changed(); this.checkEarly();
  }
  resolveNight() {
    if (this.phase !== 'night') return;
    const n = this.night;
    // a human traitor's choice beats the bots'; otherwise the most-picked victim
    const traitors = this.traitorsAlive();
    const humanPick = traitors.filter(p => !p.bot).map(p => n.picks.get(p.id)).find(Boolean);
    let target = humanPick;
    if (!target) {
      const tally = {}; for (const t of n.picks.values()) tally[t] = (tally[t] || 0) + 1;
      const max = Math.max(0, ...Object.values(tally));
      const top = Object.keys(tally).filter(id => tally[id] === max);
      target = top.length ? Bots.pick(top) : (this.faithfulAlive().length ? Bots.pick(this.faithfulAlive()).id : null);
    }
    this.murdered = null; this.recruited = null; this.saved = null;
    if (target && this.recruitNight) {
      this.roles.set(target, 'traitor'); this.recruited = target; this.recruitedOnce = true;
      this.postChat(null, `🗡️ ${(this.player(target) || {}).name} has joined the traitors.`, true);
      const s = this.suspicion.get(target); if (s) for (const k of Object.keys(s)) s[k] *= .5;
    } else if (target && this.shield === target) {
      this.saved = target;
    } else if (target) {
      this.dead.set(target, 'murdered'); this.murdered = target;
    }
    this.shield = null;
    this.startDay();
  }

  // ----- secret tasks -----
  assignTasks() {
    this.tasks = new Map(); this.taskResults = new Map();
    for (const p of this.alive().filter(x => !x.bot)) {
      const role = this.role(p.id), list = TASKS[role] || [];
      const others = this.alive().filter(x => x.id !== p.id);
      const pool = list.filter(t => t.needs !== 'faithful' || others.some(x => this.role(x.id) === 'faithful'));
      const t = Bots.pick(pool); if (!t) continue;
      let target = null;
      if (t.needs === 'any') target = Bots.pick(others);
      if (t.needs === 'faithful') target = Bots.pick(others.filter(x => this.role(x.id) === 'faithful'));
      this.tasks.set(p.id, { id: t.id, text: t.text(target ? target.name : ''), target: target ? target.id : null, reward: t.reward, role });
    }
  }
  checkTasks(banishedId) {
    const tally = {}, myVote = {};
    for (const s of this.slates) { tally[s.to] = (tally[s.to] || 0) + 1; myVote[s.from] = s.to; }
    for (const [id, t] of this.tasks) {
      let done = false;
      switch (t.id) {
        case 'voteOut': done = myVote[id] === banishedId; break;
        case 'noVotes': done = !tally[id]; break;
        case 'oneVote': done = (tally[t.target] || 0) >= 1; break;
        case 'twoVotes': done = (tally[t.target] || 0) >= 2; break;
        case 'sameAs': done = !!myVote[id] && myVote[id] === myVote[t.target]; break;
        case 'faithfulOut': done = this.role(banishedId) === 'faithful'; break;
      }
      if (done) { if (t.role === 'traitor') this.stash += t.reward; else this.pot += t.reward; }
      this.taskResults.set(id, { done, reward: t.reward, text: t.text, role: t.role });
    }
  }

  // ----- win checks -----
  checkWin() {
    const t = this.traitorsAlive().length, f = this.faithfulAlive().length;
    if (t === 0) { this.finish('faithful'); return true; }
    if (t >= f) { this.finish('traitor'); return true; }
    return false;
  }
  finale() {
    const t = this.traitorsAlive().length;
    this.finish(t > 0 ? 'traitor' : 'faithful');
  }
  finish(side) {
    this.clearBots();
    const winners = side === 'traitor' ? this.traitorsAlive() : this.faithfulAlive();
    const total = this.pot + (side === 'traitor' ? this.stash : 0);
    const share = winners.length ? Math.floor(total / winners.length) : 0;
    for (const p of winners) p.score = share;
    this.result = { side, winners: winners.map(p => p.id), share, pot: this.pot, stash: this.stash };
    this.phase = 'finale';
    this.setDeadline(T.finale);
    this.schedule(T.finale, () => { this.phase = 'gameOver'; this.setDeadline(0); this.changed(); });
    this.changed();
  }

  checkEarly() {
    const live = this.alive().filter(p => p.connected);
    if (this.phase === 'roles' && this.players.filter(p => this.roles.has(p.id) && p.connected).every(p => this.ready.has(p.id))) this.schedule(T.lead * 2, () => this.startDay());
    if (this.phase === 'missionIntro' && this.mission && !this.mission.early && live.every(p => this.mission.ready.has(p.id))) {
      // everyone's read it, but leave the instructions up long enough for the slowest reader on the sofa
      this.mission.early = true;
      const wait = Math.max(T.lead * 2, this.mission.introAt + T.mIntroMin - this.now());
      this.setDeadline(wait); this.schedule(wait, () => this.playMission());
    }
    if (this.phase === 'vote' && this.voters().filter(p => p.connected).every(p => this.votes.has(p.id))) this.schedule(T.lead, () => this.startSlates());
    if (this.phase === 'endVote' && live.every(p => this.endVotes.has(p.id))) this.schedule(T.lead, () => this.resolveEndVote());
    if (this.phase === 'night' && this.night && live.every(p => (this.role(p.id) === 'traitor' ? this.night.picks : this.night.decoys).has(p.id))) this.schedule(T.lead * 2, () => this.resolveNight());
  }

  // ----- secret traitor chat -----
  postChat(id, text, sys) {
    const msg = { id: Math.random().toString(36).slice(2, 9), from: id, text: String(text).slice(0, 200), at: this.now(), sys: !!sys };
    this.traitorChat.push(msg);
    if (this.traitorChat.length > 60) this.traitorChat.shift();
    this.changed();
    return msg;
  }
  chat(id, text) {
    if (['lobby', 'gameOver'].includes(this.phase) || this.role(id) !== 'traitor' || !this.isAlive(id)) return;
    text = String(text || '').trim().replace(/\s+/g, ' ');
    if (!text) return;
    this.postChat(id, text);
    // did they name a faithful? then that's the plan, and the bots go along with it
    const lower = text.toLowerCase();
    const named = this.faithfulAlive().filter(p => lower.includes(p.name.toLowerCase())).sort((a, b) => b.name.length - a.name.length)[0];
    if (named) this.plan = { target: named.id, by: id, day: this.day };
    const bots = this.traitorsAlive().filter(p => p.bot);
    bots.forEach((b, i) => this.later(Bots.rand(1500, 3500) + i * 1200, () => {
      if (!this.isAlive(b.id) || this.role(b.id) !== 'traitor') return;
      const planned = this.player(this.planTarget());
      const replies = named
        ? [`👍 Agreed. ${named.name} it is.`, `Good shout. I'll go for ${named.name} too.`, `${named.name}? Ruthless. I'm in 🗡️`, `Done. ${named.name} won't see it coming.`]
        : planned ? [`Got it. Still going for ${planned.name} 🗡️`, `👍 Sticking with ${planned.name}.`, 'Act natural. Nobody suspects a thing.', '😂 They have no idea.']
        : ['Keep your head down at the round table 🤫', 'Act natural. Nobody suspects a thing.', "Who's our target? Just name them and I'll follow.", "Don't defend me too hard if they turn on me 😬", '😂 They have no idea.'];
      this.postChat(b.id, Bots.pick(replies));
    }));
  }
  botChatter(when) {
    // a bot traitor nudges the plan along when there's no human traitor making the calls
    const bots = this.traitorsAlive().filter(p => p.bot);
    if (!bots.length) return;
    const b = Bots.pick(bots);
    let target = this.plan && this.isAlive(this.plan.target) && this.role(this.plan.target) === 'faithful' ? this.player(this.plan.target) : null;
    if (!target) {
      const id = when === 'night' ? this.botNightPick(b) : this.botVote(b);
      target = this.player(id);
      if (target && this.role(target.id) === 'faithful') this.plan = { target: target.id, by: b.id, day: this.day };
    }
    if (!target) return;
    const humans = this.traitorsAlive().some(p => !p.bot);
    if (!humans) return; // nobody to talk to
    const lines = when === 'night'
      ? [`I fancy getting rid of ${target.name} tonight. Thoughts?`, `${target.name} is getting too close. Murder them?`, `My vote's for ${target.name} tonight 🌙`]
      : [`Round table: let's all pile on ${target.name}.`, `Vote ${target.name}. Stick together.`, `If anyone asks, I've always thought ${target.name} was dodgy.`];
    this.later(Bots.rand(2500, 6000), () => { if (this.isAlive(b.id) && this.role(b.id) === 'traitor') this.postChat(b.id, Bots.pick(lines)); });
  }
  planTarget() {
    const t = this.plan && this.plan.target;
    return t && this.isAlive(t) && this.role(t) === 'faithful' ? t : null;
  }

  // ----- bot brains -----
  sus(botId) { return this.suspicion.get(botId) || {}; }
  learnFromBanish(id, role) {
    const h = this.voteHistory[this.voteHistory.length - 1];
    for (const b of this.players.filter(p => p.bot)) {
      const s = this.suspicion.get(b.id); if (!s) continue;
      for (const v of h.votes) {
        if (v.from === b.id || s[v.from] == null) continue;
        if (v.to === id) s[v.from] += role === 'faithful' ? .35 : -.3; // voted out a faithful? suspicious
      }
      for (const k of Object.keys(s)) s[k] += Math.random() * .15; // a bit of paranoia every day
    }
  }
  botVote(b) {
    const opts = this.candidates().filter(id => id !== b.id);
    if (!opts.length) return null;
    if (this.role(b.id) === 'traitor') {
      const faithful = opts.filter(id => this.role(id) === 'faithful');
      const planned = this.planTarget();
      if (planned && opts.includes(planned) && Math.random() < .9) return planned;
      // jump on the bandwagon against a faithful; occasionally throw a fellow traitor under the bus if they're doomed
      const tally = {}; for (const t of this.votes.values()) tally[t] = (tally[t] || 0) + 1;
      const doomedMate = opts.find(id => this.role(id) === 'traitor' && (tally[id] || 0) > this.voters().length / 2);
      if (doomedMate && Math.random() < .6) return doomedMate;
      const band = faithful.sort((x, y) => (tally[y] || 0) - (tally[x] || 0))[0];
      return band && (tally[band] || 0) > 0 && Math.random() < .7 ? band : Bots.pick(faithful.length ? faithful : opts);
    }
    const s = this.sus(b.id);
    let best = null;
    for (const id of opts) { const sc = (s[id] || 0) + Math.random() * .45; if (!best || sc > best.sc) best = { id, sc }; }
    return best.id;
  }
  botNightPick(b) {
    const targets = this.faithfulAlive().map(p => p.id); if (!targets.length) return null;
    const planned = this.planTarget();
    if (planned && targets.includes(planned)) return planned;
    // murder whoever has been pointing at traitors most
    const score = {};
    for (const id of targets) score[id] = Math.random() * .5;
    for (const h of this.voteHistory) for (const v of h.votes) if (score[v.from] != null && this.role(v.to) === 'traitor') score[v.from] += .6;
    return Object.entries(score).sort((x, y) => y[1] - x[1])[0][0];
  }
  botEndVote(b) {
    if (this.role(b.id) === 'traitor') return 'end';
    const s = this.sus(b.id);
    const worst = Math.max(0, ...this.alive().filter(p => p.id !== b.id).map(p => s[p.id] || 0));
    return worst > .75 ? 'banish' : 'end';
  }
  makeBotChat() {
    const lines = [];
    const last = this.voteHistory[this.voteHistory.length - 1];
    for (const b of this.aliveBots()) {
      const target = this.botVote(b); const t = this.player(target); if (!t) continue;
      let reason = Bots.pick(FLAVOUR);
      if (last && last.role === 'faithful') {
        const v = last.votes.find(x => x.from === target && x.to === last.banished);
        const victim = this.player(last.banished);
        if (v && victim) reason = `They voted for ${victim.name}, and ${victim.name} was faithful!`;
      }
      lines.push({ id: b.id, text: `I don't trust ${t.name}. ${reason}` });
      if (lines.length >= 3) break;
    }
    return lines;
  }

  // ----- view -----
  view(forId) {
    const pub = p => ({
      id: p.id, name: p.name, colour: p.colour, avatar: p.avatar, sound: p.sound, score: p.score, connected: p.connected, bot: !!p.bot,
      alive: this.phase === 'lobby' ? true : this.isAlive(p.id), fate: this.dead.get(p.id) || null,
      revealedRole: this.dead.get(p.id) === 'banished' || this.phase === 'finale' || this.phase === 'gameOver' ? this.role(p.id) || null : null,
      ready: this.ready.has(p.id),
      voted: this.phase === 'vote' && this.votes.has(p.id),
      answered: this.phase === 'missionIntro' && this.mission && this.mission.ready.has(p.id),
      endVoted: this.phase === 'endVote' && this.endVotes.has(p.id),
      nightDone: this.phase === 'night' && this.night && (this.night.picks.has(p.id) || this.night.decoys.has(p.id)),
    });
    const v = {
      game: 'traitors', phase: this.phase, day: this.day, pot: this.pot, minPlayers: MIN_PLAYERS,
      remainingMs: this.deadline ? Math.max(0, this.deadline - this.now()) : null, totalMs: this.deadlineTotal,
      players: this.players.map(pub),
      traitorCount: [...this.roles.values()].filter(r => r === 'traitor').length || (this.players.filter(p => p.connected).length >= 7 ? 2 : 1),
      endgame: this.endgame,
    };
    if (this.mission && ['missionIntro', 'missionPlay', 'missionEnd'].includes(this.phase)) {
      const m = this.mission, def = m.def;
      v.mission = { id: m.id, name: def.name, emoji: def.emoji, team: def.team, pairs: !!def.pairs, intro: def.intro, steps: def.steps, twist: def.twist, roles: def.roles(m.st, m.ctx || this.missionCtx()), teams: TEAMS,
        ready: [...m.ready], pub: def.pub(m.st, m.ctx || this.missionCtx()), result: m.result, shieldWon: m.shieldWon };
    }
    if (['discuss', 'vote'].includes(this.phase)) v.botChat = this.botChat;
    if (['missionEnd', 'discuss', 'vote'].includes(this.phase) && this.evidence) v.evidence = this.evidence;
    if (this.revoteAmong) v.revoteAmong = this.revoteAmong;
    if (this.phase === 'slates') v.slates = this.slates.slice(0, this.slateIndex), v.slateTotal = this.slates.length;
    if (['banish'].includes(this.phase)) v.banished = this.banished, v.slates = this.slates;
    if (this.phase === 'breakfast') v.breakfast = { murdered: this.murdered, recruited: !!this.recruited, saved: !!this.saved };
    if (this.phase === 'endVote') v.endVoteCount = this.endVotes.size;
    if (this.endResult && this.phase === 'discuss' && this.endgame) v.endResult = { unanimous: this.endResult.unanimous };
    if (this.result) v.result = this.result;
    if (this.phase === 'gameOver') v.ranking = this.players.slice().sort((a, b) => b.score - a.score).map(p => p.id);
    if (forId) {
      const role = this.role(forId);
      v.myRole = role || null;
      v.myAlive = this.isAlive(forId);
      v.myFate = this.dead.get(forId) || null;
      if (role === 'traitor') v.fellowTraitors = this.players.filter(p => p.id !== forId && this.role(p.id) === 'traitor').map(p => p.id);
      v.hasShield = this.shield === forId;
      v.ready = this.ready.has(forId);
      if (this.mission && ['missionIntro', 'missionPlay', 'missionEnd'].includes(this.phase) && this.isAlive(forId)) {
        v.missionMe = this.mission.def.me(this.mission.st, this.mission.ctx || this.missionCtx(), forId);
        v.missionMe.role = this.mission.def.roles(this.mission.st, this.mission.ctx || this.missionCtx())[forId] || null;
        v.missionMe.ready = this.mission.ready.has(forId);
      }
      if (this.votes.has(forId)) v.myVote = this.votes.get(forId);
      v.canVote = this.phase === 'vote' && this.voters().some(p => p.id === forId);
      v.candidates = this.candidates();
      if (this.phase === 'night' && this.isAlive(forId)) {
        v.nightTargets = this.nightTargets(forId);
        v.recruitNight = role === 'traitor' ? this.recruitNight : false;
        const mine = role === 'traitor' ? this.night.picks.get(forId) : this.night.decoys.get(forId);
        if (mine) v.myNight = mine;
        if (role === 'traitor') v.traitorPicks = Object.fromEntries(this.night.picks);
      }
      if (this.endVotes.has(forId)) v.myEndVote = this.endVotes.get(forId);
      if (this.tasks.has(forId) && this.isAlive(forId)) v.myTask = this.tasks.get(forId);
      if (this.taskResults.has(forId)) v.myTaskResult = this.taskResults.get(forId);
      if (role === 'traitor') v.stash = this.stash;
      if (role === 'traitor') { v.traitorChat = this.traitorChat; v.plan = this.planTarget(); }
      if (this.phase === 'breakfast' && this.recruited === forId) v.wasRecruited = true;
    }
    return v;
  }
}

module.exports = { TraitorsGame, MIN_PLAYERS };
