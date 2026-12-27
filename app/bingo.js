'use strict';
// Eyes Down: UK 90-ball bingo. The TV draws the balls; each phone has a real 90-ball ticket (3 rows x 9 columns,
// 15 numbers, 5 per row) that you dab yourself. Prizes in order: one line, two lines, full house.
// A claim only counts if you've dabbed the numbers yourself: call it wrong and you're benched for a bit.

const SCALE = Number(process.env.TIME_SCALE || 1);
const T = { start: 6000, win: 9000, falseLock: 10000, nudge: 12000, tail: 25000 };
if (SCALE !== 1) for (const k of Object.keys(T)) T[k] = Math.round(T[k] * SCALE);
const PRIZES = [
  { id: 'line', name: 'One line', rows: 1 },
  { id: 'two', name: 'Two lines', rows: 2 },
  { id: 'house', name: 'Full house', rows: 3 },
];
// traditional calls, with a few cheekier northern ones
const CALLS = {
  1: "Kelly's eye", 2: 'One little duck', 3: 'Cup of tea', 4: 'Knock at the door', 5: 'Man alive', 6: 'Tom Mix', 7: 'Lucky seven',
  8: 'Garden gate', 9: "Doctor's orders", 10: "Uncle Gary's den", 11: 'Legs eleven', 12: 'One dozen', 13: 'Unlucky for some', 14: "Valentine's Day",
  15: 'Young and keen', 16: 'Sweet sixteen', 17: 'Dancing queen', 18: 'Coming of age', 19: 'Goodbye teens', 20: 'One score', 21: 'Key of the door',
  22: 'Two little ducks, quack quack', 23: 'Thee and me', 24: 'Two dozen', 25: 'Duck and dive', 26: 'Pick and mix', 27: 'Gateway to heaven',
  28: 'Overweight, like our kid', 29: 'Rise and shine', 30: 'Dirty Gertie', 31: 'Get up and run', 32: 'Buckle my shoe', 33: 'All the threes, fish, chips and peas',
  34: 'Ask for more', 35: 'Jump and jive', 36: 'Three dozen', 37: 'More than eleven', 38: 'Christmas cake', 39: 'Steps', 40: 'Naughty forty',
  41: 'Time for fun', 42: 'Winnie the Pooh', 43: 'Down on your knees', 44: "Droopy drawers, like Grandad's", 45: 'Halfway there', 46: 'Up to tricks',
  47: 'Four and seven', 48: 'Four dozen', 49: 'PC', 50: "Half a century, Mam's age, allegedly", 51: 'Tweak of the thumb', 52: 'Danny La Rue',
  53: 'Stuck in the tree', 54: 'Clean the floor', 55: 'Snakes alive', 56: 'Was she worth it?', 57: 'Heinz varieties', 58: 'Make them wait',
  59: 'Brighton line', 60: 'Five dozen', 61: "Baker's bun", 62: 'Tickety-boo', 63: 'Tickle me', 64: 'Red raw', 65: 'Old age pension',
  66: 'Clickety click', 67: 'Stairway to heaven', 68: 'Saving grace', 69: 'Either way up, ooh matron', 70: 'Three score and ten', 71: 'Bang on the drum',
  72: 'Six dozen', 73: 'Queen bee', 74: 'Candy store', 75: 'Strive and strive', 76: 'Trombones', 77: 'Sunset strip', 78: "Heaven's gate",
  79: 'One more time', 80: 'Gandhi\'s breakfast, eight and nowt', 81: 'Stop and run', 82: 'Straight on through', 83: 'Time for tea', 84: 'Seven dozen',
  85: 'Staying alive', 86: 'Between the sticks', 87: 'Torquay in Devon', 88: 'Two fat ladies, wobble wobble', 89: 'Nearly there', 90: 'Top of the shop',
};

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
  constructor({ registry, onChange }) {
    this.registry = registry;
    this.onChange = onChange;
    this.settings = { speed: 4500, tickets: 1 };
    this.timer = null; this.nudgeTimer = null;
    this.resetToLobby();
  }
  get players() { return this.registry.list; }
  now() { return Date.now(); }
  changed() { this.onChange(); }
  player(id) { return this.players.find(p => p.id === id); }
  humans() { return this.players.filter(p => !p.bot); }
  host() { return this.players.find(p => p.connected && !p.bot) || this.players.find(p => !p.bot) || null; }
  isHost(id) { const h = this.host(); return !!h && h.id === id; }
  allowed(who) { return who === 'tv' || this.isHost(who); }
  clearTimers() { clearTimeout(this.timer); clearTimeout(this.nudgeTimer); this.timer = this.nudgeTimer = null; }
  schedule(ms, fn) { clearTimeout(this.timer); this.timer = setTimeout(() => { this.timer = null; fn(); }, ms); }

  resetToLobby() {
    this.clearTimers();
    this.phase = 'lobby';
    this.bag = []; this.called = [];
    this.prize = 0; this.winners = []; // [{ prize, ids }]
    this.cards = new Map(); // id -> { tickets: [grid], dabs: Set, lockedUntil, falseCalls }
    this.lastWin = null; this.falseCall = null; this.sleeper = null;
  }

  card(p) {
    let c = this.cards.get(p.id);
    if (!c) { c = { tickets: Array.from({ length: this.settings.tickets }, makeTicket), dabs: new Set(), lockedUntil: 0, falseCalls: 0 }; this.cards.set(p.id, c); }
    return c;
  }

  start(who, s) {
    if (!this.allowed(who) || this.phase !== 'lobby' || !this.humans().length) return;
    const pick = (v, ok, d) => ok.includes(Number(v)) ? Number(v) : d;
    this.settings = { speed: pick(s.speed, [6500, 4500, 3000], this.settings.speed), tickets: pick(s.tickets, [1, 2], this.settings.tickets) };
    this.resetToLobby();
    for (const p of this.humans()) this.card(p);
    this.bag = shuffle(Array.from({ length: 90 }, (_, i) => i + 1));
    this.phase = 'playing';
    this.paused = true;
    this.schedule(T.start, () => { this.paused = false; this.draw(); });
    this.changed();
  }

  draw() {
    if (this.phase !== 'playing') return;
    for (const p of this.humans()) this.card(p); // late joiners get a ticket
    if (!this.bag.length) { this.schedule(T.tail, () => this.gameOver()); return this.changed(); }
    const n = this.bag.shift();
    this.called.push(n);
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
    if (this.prize >= PRIZES.length) return null;
    const want = PRIZES[this.prize].rows, called = new Set(this.called);
    let best = 99;
    for (const g of c.tickets) {
      const left = g.map(row => row.filter(n => n != null && !called.has(n)).length).sort((a, b) => a - b);
      best = Math.min(best, left.slice(0, want).reduce((a, b) => a + b, 0));
    }
    return best;
  }

  dab(id, n) {
    const c = this.cards.get(id); n = Number(n);
    if (!c || !['playing', 'win'].includes(this.phase) || !c.tickets.some(g => g.some(r => r.includes(n)))) return;
    if (c.dabs.has(n)) c.dabs.delete(n);
    else if (this.called.includes(n)) c.dabs.add(n);
    else return; // can't dab a number that hasn't been called
    this.changed();
  }

  claim(id) {
    const p = this.player(id), c = this.cards.get(id);
    if (!p || !c || this.phase !== 'playing' || this.paused) return;
    if (this.now() < c.lockedUntil) return;
    // valid only for numbers that are called AND dabbed
    const set = new Set([...c.dabs].filter(n => this.called.includes(n)));
    if (this.best(c, set) >= PRIZES[this.prize].rows) {
      this.win([id]);
    } else {
      c.lockedUntil = this.now() + T.falseLock; c.falseCalls++;
      this.falseCall = { id, at: this.now() };
      this.changed();
    }
  }

  win(ids) {
    clearTimeout(this.nudgeTimer); this.sleeper = null;
    // anyone else who could also claim right now shares the prize
    const prize = PRIZES[this.prize];
    for (const [pid, c] of this.cards) {
      if (ids.includes(pid)) continue;
      const set = new Set([...c.dabs].filter(n => this.called.includes(n)));
      if (this.best(c, set) >= prize.rows) ids.push(pid);
    }
    this.winners.push({ prize: prize.id, ids, ball: this.called.length });
    this.lastWin = { prize: prize.id, name: prize.name, ids };
    this.phase = 'win';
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
    const sleeper = [...this.cards].find(([, c]) => this.best(c, called) >= want);
    if (sleeper && !this.nudgeTimer && !this.sleeper) {
      this.nudgeTimer = setTimeout(() => { this.nudgeTimer = null; if (this.phase === 'playing') { this.sleeper = sleeper[0]; this.changed(); } }, T.nudge);
    }
  }

  gameOver() { this.clearTimers(); this.phase = 'gameOver'; this.changed(); }
  endGame(who) { if (this.allowed(who) && !['lobby', 'gameOver'].includes(this.phase)) this.gameOver(); }
  playAgain(who) { if (this.allowed(who) && this.phase === 'gameOver') { this.resetToLobby(); this.changed(); } }
  setConnected(id, v) { const p = this.player(id); if (p) p.connected = v; this.changed(); }
  onGone() {}

  view(forId) {
    const v = {
      game: 'bingo', phase: this.phase, settings: this.settings, paused: !!this.paused,
      called: this.called, last: this.called[this.called.length - 1] || null, call: this.called.length ? CALLS[this.called[this.called.length - 1]] : null,
      prize: PRIZES[Math.min(this.prize, PRIZES.length - 1)], prizes: PRIZES, winners: this.winners, lastWin: this.lastWin,
      falseCall: this.falseCall, sleeper: this.sleeper,
      players: this.players.filter(p => !p.bot).map(p => {
        const c = this.cards.get(p.id);
        return { id: p.id, name: p.name, colour: p.colour, avatar: p.avatar, sound: p.sound, connected: p.connected, score: 0,
          needs: c && this.phase !== 'lobby' ? this.needs(c) : null, wins: this.winners.filter(w => w.ids.includes(p.id)).map(w => w.prize) };
      }),
    };
    if (forId) {
      const c = this.cards.get(forId);
      if (c) v.myCard = { tickets: c.tickets, dabs: [...c.dabs], lockedFor: Math.max(0, c.lockedUntil - this.now()) };
    }
    return v;
  }
}

module.exports = { BingoGame, makeTicket, CALLS, PRIZES };
