'use strict';
const { Clock } = require('./clock');
// Eyes Down: UK 90-ball bingo. The TV draws the balls and calls them; each phone has real 90-ball tickets
// (3 rows x 9 columns, 15 numbers, 5 per row) that you dab yourself. Prizes: one line, two lines, full house.
// A claim only counts if you've dabbed the numbers yourself: call it wrong and you're benched for a bit.
// A "bingo night" is several games. Everyone buys 1-3 cards a game at the host's price; the card money makes
// the pot (20% line, 30% two lines, 50% house). A tally of who spent and won what runs all night, and at the
// end the settle-up says who gets paid and who owes. Every penny of the pot is always paid out.
const fs = require('fs');
const path = require('path');

const SCALE = Number(process.env.TIME_SCALE || 1);
const T = { cards: 30000, lead: 3000, start: 6000, win: 9000, falseLock: 10000, nudge: 12000, tail: 25000 };
if (SCALE !== 1) for (const k of Object.keys(T)) T[k] = Math.round(T[k] * SCALE);
const PRIZES = [
  { id: 'line', name: 'One line', rows: 1, share: 20 },
  { id: 'two', name: 'Two lines', rows: 2, share: 30 },
  { id: 'house', name: 'Full house', rows: 3, share: 50 },
];
const MAX_CARDS = 3;
// the bingo night's ranking for tonight's table: a full house beats two lines beats a line (shared prizes are split)
const SCORE = { line: 1, two: 2, house: 3 };
const splitEvenly = (n, k) => { const b = Math.floor(n / k), out = Array(k).fill(b); for (let i = 0; i < n - b * k; i++) out[i]++; return out; };
// traditional calls, with a few cheekier northern ones
// the classic calls (said most of the time) ...
const CALLS = {
  1: "Kelly's eye", 2: 'One little duck', 3: 'Cup of tea', 4: 'Knock at the door', 5: 'Man alive', 6: 'Tom Mix', 7: 'Lucky seven',
  8: 'Garden gate', 9: "Doctor's orders", 10: 'Cock and hen', 11: 'Legs eleven', 12: 'One dozen', 13: 'Unlucky for some', 14: "Valentine's Day",
  15: 'Young and keen', 16: 'Sweet sixteen', 17: 'Dancing queen', 18: 'Coming of age', 19: 'Goodbye teens', 20: 'One score', 21: 'Key of the door',
  22: 'Two little ducks, quack quack', 23: 'Thee and me', 24: 'Two dozen', 25: 'Duck and dive', 26: 'Pick and mix', 27: 'Gateway to heaven',
  28: 'In a state', 29: 'Rise and shine', 30: 'Dirty Gertie', 31: 'Get up and run', 32: 'Buckle my shoe', 33: 'Dirty knee', 34: 'Ask for more',
  35: 'Jump and jive', 36: 'Three dozen', 37: 'More than eleven', 38: 'Christmas cake', 39: 'Steps', 40: 'Naughty forty', 41: 'Time for fun',
  42: 'Winnie the Pooh', 43: 'Down on your knees', 44: 'Droopy drawers', 45: 'Halfway there', 46: 'Up to tricks', 47: 'Four and seven',
  48: 'Four dozen', 49: 'PC', 50: 'Half a century', 51: 'Tweak of the thumb', 52: 'Danny La Rue', 53: 'Here comes Herbie', 54: 'Clean the floor',
  55: 'Snakes alive', 56: 'Was she worth it?', 57: 'Heinz varieties', 58: 'Make them wait', 59: 'Brighton line', 60: 'Five dozen',
  61: "Baker's bun", 62: 'Tickety-boo', 63: 'Tickle me', 64: 'Red raw', 65: 'Old age pension', 66: 'Clickety click', 67: 'Stairway to heaven',
  68: 'Saving grace', 69: 'Either way up', 70: 'Three score and ten', 71: 'Bang on the drum', 72: 'Six dozen', 73: 'Queen bee', 74: 'Candy store',
  75: 'Strive and strive', 76: 'Trombones', 77: 'Sunset strip', 78: "Heaven's gate", 79: 'One more time', 80: "Gandhi's breakfast",
  81: 'Stop and run', 82: 'Straight on through', 83: 'Time for tea', 84: 'Seven dozen', 85: 'Staying alive', 86: 'Between the sticks',
  87: 'Torquay in Devon', 88: 'Two fat ladies', 89: 'Nearly there', 90: 'Top of the shop',
};
// ... and cheeky ones for the grown-ups, short and sweet (the caller mixes them in)
const CHEEKY = {
  1: ['Had my fun'], 2: ['Peek-a-boo'], 3: ['Ménage à three'], 4: ['Pinned to the door'], 5: ['Sex drive', 'Feeling alive'], 6: ['Kinky kicks'],
  7: ['Seventh heaven'], 8: ['Stayed out late', 'Up for a date'], 9: ['Bottle of wine'], 10: ['Do it again', "Uncle Gary's den"], 11: ['Legs akimbo'],
  20: ['Getting plenty'], 21: ['Spread the fun'], 22: ['Ooh, me too'], 24: ['Up for more'], 25: ['Strip and dive'], 26: ['Dirty tricks'],
  27: ['Saucy heaven'], 28: ['Overweight, like our kid', 'Late, late date'], 29: ['Bubbles and wine'], 30: ['Feeling flirty'], 31: ['Fun in the sun'],
  32: ['Me and you'], 33: ['Fish, chips and peas'], 34: ['Back for more'], 35: ['Hot and alive'], 36: ['Up to tricks'], 37: ['A bit of heaven'],
  38: ['Up till late'], 39: ['Feeling fine'], 40: ['Life begins, allegedly'], 41: ['Bit of fun'], 42: ['Ooh, you too'], 44: ["Like Grandad's"],
  45: ['Still alive'], 47: ['Up for heaven'], 48: ["Can't wait"], 49: ['Ooh, divine'], 50: ['Nifty fifty', "Mam's age, allegedly"], 51: ['Still got some'],
  52: ['Kiss me too'], 53: ['Cheeky wee'], 54: ['Lock the door'], 55: ['Wiggle and jive'], 59: ['Lovely and fine'], 60: ['Sexy sixty'],
  61: ['Lots of fun'], 65: ['Still got drive'], 66: ['Dirty trick'], 67: ['Made in heaven'], 69: ['Your place or mine?', 'Ooh matron', 'Any way up'],
  70: ['Still randy'], 72: ['Par for two'], 73: ['Saucy spree'], 74: ['Hit the floor'], 75: ['Hot and alive'], 78: ['Never too late'],
  80: ['Eight and nowt'], 81: ['Fun at eighty-one'], 83: ['Ooh, cheeky'], 84: ['Give it more'], 88: ['Wobble wobble'], 89: ["Almost there, don't stop!"],
};
// ... and home turf: Preston, Blackpool, Leicester and Manchester
const LOCAL = {
  1: ['Proud Preston, number one'], 3: ['Three piers, Blackpool'], 5: ['Ay up me duck'], 12: ['King in the car park'],
  16: ['Foxes win the league'], 20: ['Every Preston Guild'], 30: ['Rainy day in Manchester'], 48: ['Manchester Baby'],
  58: ['Preston bypass'], 60: ['Corrie\'s first night'], 79: ['Lights on in Blackpool'], 88: ['Two fat donkeys on the beach'],
  94: ['The Big One'], 96: ['Oasis at Maine Road'], 99: ['United\'s treble'],
};
const pickOne = a => a[Math.floor(Math.random() * a.length)];
const callFor = n => { const r = Math.random(); return LOCAL[n] && r < 0.35 ? pickOne(LOCAL[n]) : CHEEKY[n] && r < 0.65 ? pickOne(CHEEKY[n]) : CALLS[n]; };

const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// a valid 90-ball ticket: 9 columns (1-9, 10-19 … 80-90), 1-3 numbers per column, exactly 5 numbers per row
function makeTicket() {
  for (;;) {
    const counts = Array(9).fill(1);
    for (let extra = 6; extra > 0;) { const c = Math.floor(Math.random() * 9); if (counts[c] < 3) { counts[c]++; extra--; } }
    // place numbers into rows so every row gets 5
    const grid = [Array(9).fill(null), Array(9).fill(null), Array(9).fill(null)];
    const rowCount = [0, 0, 0];
    const order = shuffle([...Array(9).keys()]).sort((a, b) => counts[b] - counts[a]);
    let ok = true;
    for (const c of order) {
      const rows = [0, 1, 2].filter(r => rowCount[r] < 5).sort((a, b) => rowCount[a] - rowCount[b] || Math.random() - .5).slice(0, counts[c]);
      if (rows.length < counts[c]) { ok = false; break; }
      rows.forEach(r => { grid[r][c] = 0; rowCount[r]++; });
    }
    if (!ok || rowCount.some(n => n !== 5)) continue;
    for (let c = 0; c < 9; c++) {
      const lo = c === 0 ? 1 : c * 10, hi = c === 8 ? 90 : c * 10 + 9;
      const nums = shuffle(Array.from({ length: hi - lo + 1 }, (_, i) => lo + i)).slice(0, counts[c]).sort((a, b) => a - b);
      let k = 0; for (let r = 0; r < 3; r++) if (grid[r][c] === 0) grid[r][c] = nums[k++];
    }
    return grid;
  }
}

class BingoGame {
  constructor({ registry, onChange, dataDir, clock, funds }) {
    this.clock = clock || new Clock();
    this.funds = funds || (() => null); // tonight's pit: what a player can still stake (null = no pit)
    this.registry = registry;
    this.onChange = onChange;
    this.file = path.join(dataDir || path.join(__dirname, 'data'), 'bingo-ledger.json');
    this.settings = { speed: 4500, cards: 2 }; // free cards, everyone the same number (tonight's table is by points)
    this.timer = null; this.nudgeTimer = null;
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
  clearTimers() { this.clock.clearTimeout(this.timer); this.clock.clearTimeout(this.nudgeTimer); this.timer = this.nudgeTimer = null; }
  schedule(ms, fn) { this.clock.clearTimeout(this.timer); this.timer = this.clock.setTimeout(() => { this.timer = null; fn(); }, ms); }
  setDeadline(ms) { this.deadline = ms ? this.now() + ms : null; this.deadlineTotal = ms || null; }

  resetToLobby() {
    this.clearTimers();
    this.phase = 'lobby';
    this.night = null; // { games, tally: Map id -> {...} }
    this.resetGame();
    this.setDeadline(0);
  }
  resetGame() {
    this.bag = []; this.called = []; this.paused = false;
    this.prize = 0; this.winners = []; // [{ prize, ids, each, ball }]
    this.cards = new Map(); // id -> { tickets: [grid], dabs: Set, lockedUntil, ready }
    this.lastWin = null; this.falseCall = null; this.sleeper = null;
    this.pot = 0; this.prizeMoney = [0, 0, 0];
  }

  // ---------- the night's tally (and the saved copy, in case the NAS restarts) ----------
  tallyFor(p) {
    let t = this.night.tally.get(p.id);
    if (!t) { t = { id: p.id, name: p.name, avatar: p.avatar, colour: p.colour, games: 0, cards: 0, spent: 0, won: 0, line: 0, two: 0, house: 0, score: 0 }; this.night.tally.set(p.id, t); }
    t.name = p.name; t.avatar = p.avatar; t.colour = p.colour;
    return t;
  }
  save(final) {
    if (!this.night) return;
    const tally = [...this.night.tally.values()];
    const data = { at: new Date().toISOString(), settled: !!final, price: this.settings.price, games: this.night.games,
      tally: tally.map(t => ({ name: t.name, avatar: t.avatar, spent: t.spent, won: t.won, net: t.won - t.spent })) };
    try { fs.writeFileSync(this.file + '.tmp', JSON.stringify(data, null, 2)); fs.renameSync(this.file + '.tmp', this.file); } catch (e) { console.error('Could not save bingo ledger:', e.message); }
    this.last = data;
  }
  loadLast() { try { return JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { return null; } }

  // ---------- flow ----------
  start(who, s) {
    if (!this.allowed(who) || !this.humans().length) return;
    if (this.phase === 'lobby') {
      const pick = (v, ok, d) => ok.includes(Number(v)) ? Number(v) : d;
      this.settings = { speed: pick(s.speed, [6500, 4500, 3000], this.settings.speed), cards: pick(s.cards, [1, 2, 3], this.settings.cards), price: 0 };
      this.night = { games: 0, tally: new Map() };
      this.sessionId = 'S' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); // for the night's running money total
      return this.openCards();
    }
    if (this.phase === 'gameOver') return this.openCards(); // next game of the night
    if (this.phase === 'cards') return this.beginGame(); // host says go now
  }
  openCards() {
    this.clearTimers();
    this.resetGame();
    this.phase = 'cards';
    for (const p of this.humans()) this.cards.set(p.id, { n: 1, ready: false });
    this.setDeadline(T.cards);
    this.schedule(T.cards, () => this.beginGame());
    this.changed();
  }
  buy(id, n, ready) {
    if (this.phase !== 'cards') return;
    const p = this.player(id); if (!p || p.bot) return;
    const c = this.cards.get(id) || { n: 1, ready: false };
    if (n != null) { n = Math.round(Number(n)); if (n >= 0 && n <= MAX_CARDS) c.n = n; }
    if (ready != null) c.ready = !!ready;
    this.cards.set(id, c);
    const live = this.humans().filter(x => x.connected);
    if (live.length && live.every(x => (this.cards.get(x.id) || {}).ready) && this.deadline - this.now() > T.lead) { this.setDeadline(T.lead); this.schedule(T.lead, () => this.beginGame()); }
    this.changed();
  }
  beginGame() {
    if (this.phase !== 'cards') return;
    this.clearTimers();
    const price = 0, cards = new Map();
    for (const p of this.humans()) {
      if (!p.connected) continue;
      const want = this.settings.cards; // everyone gets the same number of free cards
      cards.set(p.id, { tickets: Array.from({ length: want }, makeTicket), dabs: new Set(), lockedUntil: 0 });
      const t = this.tallyFor(p); t.games++; t.cards += want; t.spent += want * price;
      this.pot += want * price;
    }
    if (!cards.size) { this.cards = new Map(); return this.openCards(); }
    this.cards = cards;
    this.night.games++;
    // the pot split 20/30/50; the house takes any odd pennies so it always adds up
    const a = Math.floor(this.pot * PRIZES[0].share / 100), b = Math.floor(this.pot * PRIZES[1].share / 100);
    this.prizeMoney = [a, b, this.pot - a - b];
    this.bag = shuffle(Array.from({ length: 90 }, (_, i) => i + 1));
    this.phase = 'playing';
    this.paused = true;
    this.setDeadline(0);
    this.schedule(T.start, () => { this.paused = false; this.draw(); });
    this.save(false);
    this.changed();
  }

  draw() {
    if (this.phase !== 'playing') return;
    if (!this.bag.length) { this.schedule(T.tail, () => this.gameOver()); return this.changed(); }
    const n = this.bag.shift();
    this.called.push(n); this.callText = callFor(n);
    this.falseCall = null;
    this.checkSleepers();
    this.schedule(Math.round(this.settings.speed * SCALE), () => this.draw());
    this.changed();
  }

  // the best each ticket can do for the current prize, counting only called numbers
  rowsDone(grid, set) { return grid.filter(row => row.every(n => n == null || set.has(n))).length; }
  best(c, set) { return Math.max(...c.tickets.map(g => this.rowsDone(g, set))); }
  needs(c) {
    // fewest numbers still to be called to win the current prize
    if (this.prize >= PRIZES.length || !c.tickets) return null;
    const want = PRIZES[this.prize].rows, called = new Set(this.called);
    let best = 99;
    for (const g of c.tickets) {
      const left = g.map(row => row.filter(n => n != null && !called.has(n)).length).sort((a, b) => a - b);
      best = Math.min(best, left.slice(0, want).reduce((a, b) => a + b, 0));
    }
    return best;
  }

  // the numbers that would win the current prize for this player with one more ball (they're "sweating")
  waitingOn(c) {
    if (this.prize >= PRIZES.length || !c.tickets) return [];
    const want = PRIZES[this.prize].rows, called = new Set(this.called), out = new Set();
    for (const g of c.tickets) {
      const left = g.map(row => row.filter(n => n != null && !called.has(n)));
      const done = left.filter(r => !r.length).length;
      if (done >= want) continue; // already has it
      if (done === want - 1) left.filter(r => r.length === 1).forEach(r => out.add(r[0]));
    }
    return [...out].sort((a, b) => a - b);
  }

  dab(id, n) {
    const c = this.cards.get(id); n = Number(n);
    if (!c || !c.tickets || !['playing', 'win'].includes(this.phase) || !c.tickets.some(g => g.some(r => r.includes(n)))) return;
    if (c.dabs.has(n)) c.dabs.delete(n);
    else if (this.called.includes(n)) c.dabs.add(n);
    else return; // can't dab a number that hasn't been called
    this.changed();
  }

  claim(id) {
    const p = this.player(id), c = this.cards.get(id);
    if (!p || !c || !c.tickets || this.phase !== 'playing' || this.paused) return;
    if (this.now() < c.lockedUntil) return;
    // valid only for numbers that are called AND dabbed
    const set = new Set([...c.dabs].filter(n => this.called.includes(n)));
    if (this.best(c, set) >= PRIZES[this.prize].rows) {
      this.win([id]);
    } else {
      c.lockedUntil = this.now() + T.falseLock;
      this.falseCall = { id, at: this.now() };
      this.changed();
    }
  }

  win(ids) {
    this.clock.clearTimeout(this.nudgeTimer); this.nudgeTimer = null; this.sleeper = null;
    // anyone else who could also claim right now shares the prize
    const prize = PRIZES[this.prize];
    for (const [pid, c] of this.cards) {
      if (ids.includes(pid) || !c.tickets) continue;
      const set = new Set([...c.dabs].filter(n => this.called.includes(n)));
      if (this.best(c, set) >= prize.rows) ids.push(pid);
    }
    const shares = splitEvenly(this.prizeMoney[this.prize], ids.length);
    ids.forEach((id, i) => { const p = this.player(id); if (!p) return; const t = this.tallyFor(p); t.won += shares[i]; t[prize.id]++; t.score += SCORE[prize.id] / ids.length; });
    this.winners.push({ prize: prize.id, ids, each: shares[0], amounts: shares, ball: this.called.length });
    this.lastWin = { prize: prize.id, name: prize.name, ids, each: shares[0] };
    this.phase = 'win';
    this.save(false);
    this.schedule(T.win, () => {
      this.prize++;
      if (this.prize >= PRIZES.length) return this.gameOver();
      this.phase = 'playing';
      this.lastWin = null;
      this.draw();
    });
    this.changed();
  }

  // someone has a winning ticket (by called numbers) but hasn't noticed: the TV gives them some stick
  checkSleepers() {
    if (this.prize >= PRIZES.length) return;
    const want = PRIZES[this.prize].rows, called = new Set(this.called);
    const sleeper = [...this.cards].find(([, c]) => c.tickets && this.best(c, called) >= want);
    if (sleeper && !this.nudgeTimer && !this.sleeper) {
      this.nudgeTimer = this.clock.setTimeout(() => { this.nudgeTimer = null; if (this.phase === 'playing') { this.sleeper = sleeper[0]; this.changed(); } }, T.nudge);
    }
  }

  gameOver() {
    this.clearTimers();
    // a game ended early: prize money nobody won goes back to the card buyers, by number of cards
    if (this.night && this.prize < PRIZES.length && ['playing', 'win', 'cards'].includes(this.phase)) {
      const from = this.phase === 'win' ? this.prize + 1 : this.prize;
      const left = this.prizeMoney.slice(from).reduce((a, b) => a + b, 0);
      const buyers = [...this.cards].filter(([, c]) => c.tickets);
      const totalCards = buyers.reduce((a, [, c]) => a + c.tickets.length, 0);
      if (left > 0 && totalCards) {
        const parts = []; let given = 0;
        buyers.forEach(([id, c]) => { const v = Math.floor(left * c.tickets.length / totalCards); parts.push([id, v]); given += v; });
        for (let i = 0; given < left; i = (i + 1) % parts.length, given++) parts[i][1]++;
        for (const [id, v] of parts) { const p = this.player(id); const t = p ? this.tallyFor(p) : this.night.tally.get(id); if (t) t.won += v; }
        this.refunded = left;
      }
      this.prize = PRIZES.length;
    }
    this.phase = 'gameOver';
    this.setDeadline(0);
    this.save(false);
    this.changed();
  }
  settle() { this.clearTimers(); this.phase = 'settle'; this.save(true); this.changed(); }
  endGame(who) {
    if (!this.allowed(who)) return;
    if (['playing', 'win', 'cards'].includes(this.phase)) return this.gameOver();
    if (this.phase === 'gameOver') return this.settle();
  }
  playAgain(who) { if (!this.allowed(who)) return; if (this.phase === 'gameOver') this.openCards(); else if (this.phase === 'settle') { this.resetToLobby(); this.changed(); } }
  // Back on the remote at the end: settle up first if there's money involved, then the main menu
  results() {
    if (!this.sessionId || !this.night) return null;
    const rows = [...this.night.tally.values()].map(t => ({ id: t.id, name: t.name, avatar: t.avatar, colour: t.colour, score: Math.round(t.score * 100) / 100 }));
    return { sid: this.sessionId, final: this.phase === 'settle' && this.night.games > 0, rows };
  }
  money() {
    return this.night ? [...this.night.tally.values()].map(t => ({ id: t.id, name: t.name, avatar: t.avatar, colour: t.colour, paid: t.spent, back: t.won })) : [];
  }
  toLobby() { if (this.phase === 'gameOver' && this.night) return this.settle(); this.resetToLobby(); this.changed(); }
  setConnected(id, v) { const p = this.player(id); if (p) p.connected = v; this.changed(); }
  onGone() {}

  view(forId) {
    const tally = this.night ? [...this.night.tally.values()].map(t => ({ ...t, net: t.won - t.spent, present: !!this.player(t.id) })) : [];
    const v = {
      game: 'bingo', phase: this.phase, settings: this.settings, paused: !!this.paused,
      remainingMs: this.deadline ? Math.max(0, this.deadline - this.now()) : null, totalMs: this.deadlineTotal,
      called: this.called, last: this.called[this.called.length - 1] || null, call: this.called.length ? (this.callText || CALLS[this.called[this.called.length - 1]]) : null,
      prize: PRIZES[Math.min(this.prize, PRIZES.length - 1)], prizes: PRIZES, winners: this.winners, lastWin: this.lastWin,
      falseCall: this.falseCall, sleeper: this.sleeper, pot: this.pot, prizeMoney: this.prizeMoney, maxCards: MAX_CARDS,
      gameNum: this.night ? this.night.games : 0, tally, refunded: this.refunded || 0,
      lastNight: this.phase === 'lobby' && this.last && !this.last.settled ? this.last : null,
      players: this.players.filter(p => !p.bot).map(p => {
        const c = this.cards.get(p.id);
        return { id: p.id, name: p.name, colour: p.colour, avatar: p.avatar, sound: p.sound, connected: p.connected, score: 0,
          cards: c ? (c.tickets ? c.tickets.length : c.n) : 0, ready: !!(c && c.ready),
          needs: c && c.tickets && ['playing', 'win'].includes(this.phase) ? this.needs(c) : null,
          waiting: c && c.tickets && this.phase === 'playing' ? this.waitingOn(c) : [],
          wins: this.winners.filter(w => w.ids.includes(p.id)).map(w => w.prize) };
      }),
    };
    if (forId) {
      const c = this.cards.get(forId);
      if (c && c.tickets) v.myCard = { tickets: c.tickets, dabs: [...c.dabs], lockedFor: Math.max(0, c.lockedUntil - this.now()),
        // you've got it (whether or not you've tapped it off yet): the claim button flashes once
        // only once they've actually marked the numbers off
        canWin: this.phase === 'playing' && this.prize < PRIZES.length && this.best(c, new Set([...c.dabs].filter(n => this.called.includes(n)))) >= PRIZES[this.prize].rows };
      if (c && !c.tickets) v.myBuy = { n: c.n, ready: c.ready };
    }
    return v;
  }
}

module.exports = { LOCAL, BingoGame, makeTicket, CALLS, CHEEKY, PRIZES };
