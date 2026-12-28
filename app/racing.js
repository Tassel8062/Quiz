'use strict';
const { Clock } = require('./clock');
// Derby Day: a horse racing game with Tote-style pool betting.
// Everyone puts the same buy-in into the kitty and bets the same stake each race. All the stakes go into one
// pot and the backers of the winner share it. If nobody backed the winner, the pot rolls over to the next race.
// Money in always equals money out: the host never makes or loses a penny. All money is kept in whole pence.
const fs = require('fs');
const path = require('path');

const SCALE = Number(process.env.TIME_SCALE || 1);
const T = { intro: 7000, betting: 35000, lead: 3500, result: 12000, standings: 9000 };
if (SCALE !== 1) for (const k of Object.keys(T)) T[k] = Math.round(T[k] * SCALE);

const HORSE_NAMES = [
  // every one a double entendre, with a Northern twang
  'Mount Me Maureen', 'Pulls Out Early', 'Lasts Two Minutes', 'Hard Ride Home', 'Back Door Barry', 'Firm Grip Gary',
  'Well Hung Juror', 'Tight Fit Tina', 'Saddle Up Sharon', 'Grab Me Reins', 'Stiff Competition', 'Comes Up Short',
  'Fondle Me Fetlocks', 'Big Package Pete', 'Whip It Out', 'Ride Me Rodney', 'Finishes First', 'Rear Entry Ronnie',
  'Length Not Width', 'Gets Off At Edge Hill', 'Spit Or Swallow', 'Blows Hot And Cold', 'Up And Over',
  'Rides Bareback', 'Fumbling In The Dark', 'Bit Of Rough', 'Stroke Of Luck', 'Mam\'s Toyboy', 'Nibble Me Nuts',
  'Saucy Sandra', 'Easy Ride Eileen', 'Gagging For It', 'Hung Like Our Kid', 'Long Hard Shift', 'Thrust Fund',
  'Loose Woman', 'Bit Of A Handful', 'Slap And Tickle', 'Hard To Handle', 'Go On Then', 'Is It In Yet',
  'Rough Around The Edges', 'Swinger From Swinton', 'Under The Duvet', 'Knee Trembler', 'Quickie In Kendal',
  'Moist Malcolm', 'Bend Over Beverley', 'Lie Back And Think', 'Size Matters', 'Ooh Matron', 'Heavy Petting',
  'Long Time Coming', 'All Fur Coat', 'No Knickers', 'Pump Action Pete', 'Mind Me Pole', 'Nympho Nora', 'Hot To Trot',
  'Stud Muffin', 'Bang On Time', 'Up For It', 'Stallion In The Sack', 'Frisky Frank', 'Pole Position Pam',
  'Ride Of Your Life', 'Whip Hand', 'Mounting Pressure', 'Over In Seconds', 'Tickle Me Tina', 'Love Handles',
  'Easy Tiger', 'Kiss Me Quick', 'Nudge Nudge Wink Wink', 'Not Tonight Love', 'Headache Again', 'Shaggy Dog Story',
  'Fluffer Nutter', 'Willy Wonka Wonder', 'Ey Up Big Boy', 'Our Kid\'s Got A Big \'Un', 'Hotpot Totty',
  'Fancy A Brew At Mine', 'Coming In Hot', 'Spotted Dick', 'Toad In The Hole', 'Battered Sausage', 'Two In The Pocket',
  'Thrusting Thelma', 'Pop It In The Oven', 'Knob Of Butter', 'Jugs Of Gravy', 'Rumpy Pumpy Rita', 'Nookie In Nelson',
  'Bonk In Bacup', 'Shag In Shaw', 'Lusty In Lytham', 'Frisky In Formby', 'Horny In Haslingden', 'Laid In Leyland',
  'Wanton In Wigan', 'Lancashire Cream Horn', 'Ram It Home Ray', 'Grunting Gordon', 'Bouncing Betty',
  'Whopper From Whitby', 'Big In Bolton', 'Seven Inches Of Snow', 'Stiff Breeze In Blackpool', 'Hard Frost In Hyde',
  'Wet And Windy Wendy', 'Morning Glory', 'Morning Wood', 'Firm But Fair', 'Keep Your Pecker Up',
  'Get Your Coat You\'ve Pulled', 'Pulled In Prestwich', 'Fondled In Fleetwood', 'Nice Pair Of Knockers',
  // home turf
  'Once Every Preston Guild', 'Fumble On Fishergate', 'Deep In Deepdale', 'Lilywhite Lingerie', 'Bus Station Quickie',
  'Saucy Seaside Postcard', 'Cheeky Blackpool Landlady', 'Stick Of Blackpool Rock', 'Tower Of Power', 'Under The Pier',
  'Golden Mile High Club', 'Donkey Ride Doris', 'Ride The Big One', 'Red Hot Leicester', 'Ay Up Me Duck',
  'Foxy In Leicester', 'Found In A Car Park', 'Hot Night On Belgrave Road', 'Wet Weekend In Manchester', 'Our Kid\'s Knickers',
  'Curry Mile High Club', 'Northern Quarter Pounder', 'Arndale After Dark', 'Mint Night In Manny',
  'Sausage In A Barm', 'Meat And Two Veg', 'Two Scoops Please', 'Cream Horn Colin', 'Hairy Biker', 'Ride \'Em Cowgirl',
  'Saddle Sore Sandra', 'Bucking Bronco Brenda', 'Strap Yourself In', 'Rub Down Rodney', 'Groom Me Gently',
  'Stable Relationship', 'Rides Like A Dream', 'Can\'t Get Up The Hill', 'Gets Up Every Morning', 'Happy Ending Harry',
  'Fancy A Quickie', 'Tradesman\'s Entrance', 'Back Passage Pauline', 'Feeling Fruity', 'Melons In Morecambe',
  'Lovely Bunch Of Coconuts', 'Tossing In Todmorden', 'Sweaty Betty', 'How\'s Your Father', 'Hanky Panky',
  'Bottoms Up Barbara', 'Hung Over In Hindley', 'Lady Godiva Rides Again', 'Big Chopper', 'Dirty Weekend In Wigan',
  'Bedpost Notcher', 'Down Below Doreen', 'Raunchy Rita', 'Feel My Furlong', 'Frisky Filly', 'Ride The Pony',
  'Horny Old Goat', 'Stallion Of Salford', 'Saucy Sausage', 'Hot Cross Buns', 'Kinky Boots', 'Gee Gee Spot',
  'Thick And Juicy', 'Can\'t Finish', 'Come On Then', 'Get It Down Ya Gary', 'Laid In Lancaster',
  'Bonk Holiday Monday', 'Shagged Out Sheila', 'In And Out Ian', 'Polish Me Knob', 'Handful Of Haunch',
  'Ride Him Hard Hilda', 'Fill Me Up Phil', 'Big End Gone', 'Plenty Of Girth', 'Lather Me Up', 'Bit Of Mane Action',
  'Short And Stocky', 'Deep Heat Debbie', 'Pound Of Tripe', 'Dripping With Lard', 'Hold Me Back Brenda',
  'Jockey Shorts', 'Whip Me Into Shape', 'Ready When You Are', 'Fancy A Fondle', 'One Careful Owner',
  'Ridden Hard Put Away Wet', 'Ten Inch Pianist', 'Cheeky Monkey', 'Stick It Out Steve', 'Mud Flaps',
  'Big Ol\' Hooters', 'Lips Like Velvet', 'Pants On Fire', 'Rock Hard Rhonda',
];
const RACE_NAMES = [
  'The Chippy Tea Stakes', 'The Gravy Gold Cup', 'The Pie And Peas Plate', 'The Ginnel Handicap',
  'The Black Pudding Sprint', 'The Last Orders Derby', 'The Mardy Mile', 'The Lager Top Trophy', 'The Eccles Cake Classic',
  'The Barm Cake Chase', 'The Hot Pot Hurdle', 'The Whippet Novice', 'The Pint Of Mild Maiden', 'The Ee By Gum Gallop',
  'The Grand Northern National',
  // home turf: Preston, Blackpool, Leicester and Manchester
  'The Deepdale Derby', 'The Golden Mile Handicap', 'The Illuminations Stakes', 'The Pleasure Beach Plate', 'The Fishergate Flyer',
  'The Guild Year Gold Cup', 'The Tower Ballroom Trophy', 'The Three Piers Chase', 'The Ribble Valley Hurdle', 'The Belgrave Road Bumper',
  'The Car Park King Stakes', 'The Walkers Crisps Cup', 'The Foxes Fairytale Handicap', 'The Red Leicester Plate', 'The Corrie Cup',
  'The Curry Mile Classic', 'The Arndale Sprint', 'The Rainy City Steeplechase', 'The Worker Bee Novice', 'The Vimto Vase',
];
const SILKS = ['#ff2d55', '#1e9bff', '#ffd60a', '#2bd9a5', '#a855f7', '#ff8a00', '#f5f5f5', '#14b8a6'];
const STAR_WEIGHT = [0, 1, 1.5, 2.2, 3.1, 4.3]; // win chance weight by stars (1–5)
const HORSES_PER_RACE = 6;

const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const rnd = (a, b) => a + Math.random() * (b - a);

class RacingGame {
  constructor({ registry, onChange, dataDir, clock, funds }) {
    this.clock = clock || new Clock();
    this.funds = funds || (() => null); // tonight's pit: what a player can still stake (null = no pit)
    this.registry = registry;
    this.onChange = onChange;
    this.file = path.join(dataDir, 'racing-ledger.json');
    this.settings = { races: 6, stake: 100 }; // pretend money: £1 a race
    this.timer = null;
    this.usedFile = path.join(dataDir, 'racing-names-used.json');
    try { this.usedNames = JSON.parse(fs.readFileSync(this.usedFile, 'utf8')); } catch { this.usedNames = []; }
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
  schedule(ms, fn) { this.clock.clearTimeout(this.timer); this.timer = this.clock.setTimeout(() => { this.timer = null; fn(); }, ms); }
  setDeadline(ms) { this.deadline = ms ? this.now() + ms : null; this.deadlineTotal = ms || null; }

  resetToLobby() {
    this.clock.clearTimeout(this.timer); this.timer = null;
    this.phase = 'lobby';
    this.raceNum = 0;
    this.race = null;
    this.bank = new Map(); // id -> { id, name, avatar, colour, paid, balance }
    this.joinedLate = [];
    this.rollover = 0; // an unclaimed pot waiting for the next race
    this.shared = null; // a rollover shared out at the end
    this.setDeadline(0);
  }

  // ---------- money ----------
  account(p) {
    let a = this.bank.get(p.id);
    if (!a) {
      // pretend money: enough for a bet on every race, so nobody's ever skint
      const amt = this.potStake();
      a = { id: p.id, name: p.name, avatar: p.avatar, colour: p.colour, paid: amt, balance: amt };
      this.bank.set(p.id, a);
    }
    a.name = p.name; a.avatar = p.avatar; a.colour = p.colour;
    return a;
  }
  potStake() { return this.settings.races * this.settings.stake; }
  // anyone who's turned up since the last race buys in now
  buyInNewcomers() {
    this.joinedLate = [];
    for (const p of this.humans()) if (!this.bank.has(p.id)) { if (this.account(p) && this.raceNum > 0) this.joinedLate.push(p.id); }
  }
  totals() {
    let paid = 0, held = 0;
    for (const a of this.bank.values()) { paid += a.paid; held += a.balance; }
    return { paid, held, rollover: this.rollover };
  }
  save(final) {
    const t = this.totals();
    const data = {
      at: new Date().toISOString(), finished: !!final, racesRun: this.raceNum, raceCount: this.settings.races, ...t,
      accounts: [...this.bank.values()].map(a => ({ name: a.name, avatar: a.avatar, paid: a.paid, balance: a.balance })),
    };
    try {
      fs.writeFileSync(this.file + '.tmp', JSON.stringify(data, null, 2));
      fs.renameSync(this.file + '.tmp', this.file);
    } catch (e) { console.error('Could not save racing ledger:', e.message); }
    this.last = data;
  }
  loadLast() { try { return JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { return null; } }

  // ---------- game flow ----------
  start(who, s) {
    if (!this.allowed(who) || this.phase !== 'lobby') return;
    if (!this.humans().length) return;
    const pick = (v, ok, d) => ok.includes(Number(v)) ? Number(v) : d;
    this.settings = {
      races: pick(s.races, [5, 6, 8, 10], this.settings.races),
      stake: 100, // pretend £1 a race; nothing real is staked (tonight's table is by points)
    };
    this.resetToLobby();
    this.sessionId = 'S' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); // for the night's running money total
    this.raceNames = shuffle(RACE_NAMES.slice()); // a different card of races every time
    this.buyInNewcomers();
    this.save(false);
    this.nextRace();
  }

  nextRace() {
    if (this.raceNum >= this.settings.races) return this.gameOver();
    this.raceNum++;
    this.buyInNewcomers();
    let pool = HORSE_NAMES.filter(n => !this.usedNames.includes(n));
    if (pool.length < HORSES_PER_RACE) { this.usedNames = []; pool = HORSE_NAMES.slice(); }
    const names = shuffle(pool).slice(0, HORSES_PER_RACE);
    this.usedNames.push(...names);
    try { fs.writeFileSync(this.usedFile, JSON.stringify(this.usedNames)); } catch {}
    // star ratings: always a mix, with one clear favourite and a rank outsider
    const stars = shuffle([5, 4, 3, 3, 2, 1]);
    const silks = shuffle(SILKS);
    this.race = {
      name: (this.raceNames && this.raceNames[this.raceNum - 1]) || RACE_NAMES[(this.raceNum - 1) % RACE_NAMES.length],
      horses: names.map((name, i) => ({ n: i + 1, name, stars: stars[i], silk: silks[i] })),
      bets: new Map(), // id -> { horse, stake }
      done: new Set(), // players who chose not to bet
      track: null, result: null,
    };
    this.phase = 'betting';
    this.setDeadline(T.betting);
    this.schedule(T.betting, () => this.closeBetting());
    this.changed();
  }

  bettors() { return this.humans().filter(p => p.connected && this.bank.has(p.id) && this.bank.get(p.id).balance >= this.settings.stake); }

  bet(id, horse) {
    if (this.phase !== 'betting') return;
    const p = this.player(id); if (!p || p.bot || !this.bank.has(id)) return;
    const a = this.bank.get(id);
    if (horse == null) { this.race.bets.delete(id); this.race.done.add(id); this.checkAllIn(); return this.changed(); }
    horse = Number(horse); const stake = this.settings.stake; // everyone bets the same
    if (!this.race.horses.some(h => h.n === horse)) return;
    if (stake > a.balance) return;
    this.race.bets.set(id, { horse, stake });
    this.race.done.delete(id);
    this.checkAllIn();
    this.changed();
  }
  checkAllIn() {
    const live = this.bettors();
    if (live.length && live.every(p => this.race.bets.has(p.id) || this.race.done.has(p.id))) {
      if (this.deadline - this.now() > T.lead) { this.setDeadline(T.lead); this.schedule(T.lead, () => this.closeBetting()); }
    }
  }
  pools() {
    const pools = {}; let pot = 0;
    for (const h of this.race.horses) pools[h.n] = 0;
    for (const b of this.race.bets.values()) { pools[b.horse] += b.stake; pot += b.stake; }
    return { pools, pot: pot + this.rollover, stakes: pot };
  }

  closeBetting() {
    if (this.phase !== 'betting') return;
    // take the stakes out of everyone's balance (a bet can't be more than you've got)
    for (const [id, b] of [...this.race.bets]) {
      const a = this.bank.get(id);
      if (!a || b.stake > a.balance) { this.race.bets.delete(id); continue; }
      a.balance -= b.stake;
    }
    this.race.track = this.runRace();
    this.phase = 'race';
    const tr = this.race.track;
    this.setDeadline(tr.delay + tr.duration);
    this.schedule(tr.delay + tr.duration + 2500 * SCALE, () => this.settle());
    this.changed();
  }

  // decide the finishing order (weighted by stars) and build the animation everyone sees
  runRace() {
    const left = this.race.horses.slice(), order = [];
    while (left.length) {
      const w = left.map(h => STAR_WEIGHT[h.stars]), tot = w.reduce((a, b) => a + b, 0);
      let r = Math.random() * tot, i = 0;
      while (r > w[i]) { r -= w[i]; i++; }
      order.push(left.splice(Math.min(i, left.length - 1), 1)[0].n);
    }
    const deadHeat = Math.random() < 0.04;
    const winT = rnd(27, 30); // seconds for the winner
    const finish = {}; let t = winT;
    order.forEach((n, i) => {
      if (i > 0) t += deadHeat && i === 1 ? 0 : i === 1 ? rnd(0.15, 0.8) : rnd(0.3, 1.5);
      finish[n] = t;
    });
    // The field runs as a bunch and splits up in the closing stages. Every horse follows the same pace
    // (a jump out of the stalls, a steady gallop, a kick for home); early on they all keep the winner's
    // pace and each one drifts to its own finishing time from about a third of the way. On top of that there's a little
    // jostling that fades to nothing at the line. Rarely (~1 race in 12) a horse bolts clear and gets
    // reeled in, and sometimes the winner is held up at the back and comes through late.
    // Sampled every 0.1s, so the order on screen always matches the result.
    const step = 0.1, end = Math.max(...Object.values(finish)) + 0.6, frames = Math.ceil(end / step) + 1;
    const G = 200, cum = [0];
    for (let i = 0; i < G; i++) { const f = (i + .5) / G; cum.push(cum[i] + (0.5 + 0.5 * Math.min(1, f / 0.08)) * (f > 0.8 ? 1.07 : 1)); }
    const pace = f => { if (f >= 1) return 1; const x = Math.max(0, f) * G, i = Math.floor(x); return (cum[i] + (cum[i + 1] - cum[i]) * (x - i)) / cum[G]; };
    const bolter = Math.random() < 0.08 ? order[1 + Math.floor(Math.random() * Math.min(4, order.length - 1))] : null;
    const heldUp = Math.random() < 0.25 ? order[0] : null;
    const pos = {};
    for (const h of this.race.horses) {
      const ft = finish[h.n], arr = [];
      // smooth jostling: a few slow random waves
      const waves = Array.from({ length: 3 }, () => [rnd(0.004, 0.009), rnd(1, 4), rnd(0, 6.28)]);
      const bolt = h.n === bolter ? rnd(0.05, 0.08) : 0, held = h.n === heldUp ? rnd(0.015, 0.03) : 0;
      let prev = 0;
      for (let i = 0; i < frames; i++) {
        const tt = i * step;
        if (tt >= ft) { arr.push(1); prev = 1; continue; }
        const f = tt / ft, w = Math.min(1, Math.max(0, (f - 0.3) / 0.7)) ** 1.4;
        let p = (1 - w) * pace(tt / winT) + w * pace(f);
        const fade = Math.sin(Math.PI * Math.min(1, f));
        p += fade * waves.reduce((a, [amp, fr, ph]) => a + amp * Math.sin(fr * Math.PI * f + ph), 0) * Math.min(1, f / 0.1);
        if (bolt) p += bolt * Math.sin(Math.PI * Math.min(1, f / 0.85)) ** 1.5;
        if (held) p -= held * Math.sin(Math.PI * Math.min(1, f / 0.9));
        p = Math.max(prev, Math.min(0.9999, p));
        arr.push(+p.toFixed(4)); prev = p;
      }
      pos[h.n] = arr;
    }
    const winners = deadHeat ? order.slice(0, 2) : order.slice(0, 1);
    // delay: the bugle, the stalls and the bell before the gates open
    return { step: step * 1000 * SCALE, frames, pos, order, winners, deadHeat, finish, delay: Math.round(4500 * SCALE), duration: Math.round(end * 1000 * SCALE) };
  }

  settle() {
    const r = this.race, { pools, pot } = this.pools(), last = this.raceNum >= this.settings.races;
    const order = r.track.order, winners = r.track.winners;
    let backed = winners.filter(n => pools[n] > 0);
    let rolled = 0, consolation = null;
    // last race and nobody backed the winner: the pot can't roll anywhere, so it goes to the best-placed horse that was backed
    if (!backed.length && last && pot > 0) { const n = order.find(x => pools[x] > 0); if (n) { backed = [n]; consolation = n; } }
    const pay = new Map(); // id -> amount won
    if (pot > 0 && backed.length) {
      // split the pot equally between the winning horses that were backed (only matters in a dead heat),
      // then between each horse's backers by stake (all equal). Spare pennies go to the first backers.
      const shares = splitEvenly(pot, backed.length);
      backed.forEach((n, i) => {
        const bs = [...r.bets].filter(([, b]) => b.horse === n);
        const amounts = splitByStake(shares[i], bs.map(([, b]) => b.stake));
        bs.forEach(([id], j) => pay.set(id, (pay.get(id) || 0) + amounts[j]));
      });
      this.rollover = 0;
    } else if (pot > 0) {
      // nobody backed the winner: the whole pot rolls over to the next race
      rolled = pot; this.rollover = pot;
    }
    for (const [id, amt] of pay) { const a = this.bank.get(id); if (a) a.balance += amt; }
    r.result = {
      pot, winners, rolled, consolation,
      payouts: [...r.bets].map(([id, b]) => ({ id, horse: b.horse, stake: b.stake, back: pay.get(id) || 0, net: (pay.get(id) || 0) - b.stake })),
      pays: Object.fromEntries(backed.map(n => [n, pools[n] ? +(pot / backed.length / pools[n]).toFixed(2) : 0])),
    };
    this.save(false);
    this.phase = 'result';
    this.setDeadline(T.result);
    this.schedule(T.result, () => this.nextRace());
    this.changed();
  }

  gameOver() {
    this.clock.clearTimeout(this.timer); this.timer = null;
    // a race that's mid-way through gets its stakes handed back
    if (this.race && ['race'].includes(this.phase) && !this.race.result) {
      for (const [id, b] of this.race.bets) { const a = this.bank.get(id); if (a) a.balance += b.stake; }
    }
    // a rollover nobody won gets shared out equally, so every penny goes back
    if (this.rollover > 0 && this.bank.size) {
      const accts = [...this.bank.values()], parts = splitEvenly(this.rollover, accts.length);
      accts.forEach((a, i) => { a.balance += parts[i]; });
      this.shared = this.rollover; this.rollover = 0;
    }
    this.phase = 'gameOver';
    this.setDeadline(0);
    this.save(true);
    this.changed();
  }
  endGame(who) { if (this.allowed(who) && !['lobby', 'gameOver'].includes(this.phase)) this.gameOver(); }
  playAgain(who) { if (this.allowed(who) && this.phase === 'gameOver') { this.resetToLobby(); this.changed(); } }

  // registry changes from the hub
  setConnected(id, v) { const p = this.player(id); if (p) p.connected = v; if (this.phase === 'betting') this.checkAllIn(); this.changed(); }
  // money in and money back per player, for the night's running total (stakes on a race that's running count as still yours)
  results() {
    if (!this.sessionId) return null;
    const running = this.phase === 'race' && this.race ? this.race.bets : null;
    const rows = [...this.bank.values()].map(a => ({ id: a.id, name: a.name, avatar: a.avatar, colour: a.colour,
      score: a.balance + (running && running.has(a.id) ? running.get(a.id).stake : 0) - a.paid }));
    return { sid: this.sessionId, final: this.phase === 'gameOver' && this.raceNum > 0, rows };
  }
  money() {
    const running = this.phase === 'race' && this.race ? this.race.bets : null;
    return [...this.bank.values()].map(a => ({ id: a.id, name: a.name, avatar: a.avatar, colour: a.colour, paid: a.paid,
      back: a.balance + (running && running.has(a.id) ? running.get(a.id).stake : 0) }));
  }
  onGone(id) { if (this.race && this.phase === 'betting') { this.race.bets.delete(id); this.checkAllIn(); } }

  view(forId) {
    const t = this.totals();
    const v = {
      game: 'racing', phase: this.phase, settings: this.settings,
      raceNum: this.raceNum, raceCount: this.settings.races,
      remainingMs: this.deadline ? Math.max(0, this.deadline - this.now()) : null, totalMs: this.deadlineTotal,
      players: this.players.filter(p => !p.bot).map(p => ({ id: p.id, name: p.name, colour: p.colour, avatar: p.avatar, sound: p.sound, connected: p.connected, score: 0 })),
      bank: [...this.bank.values()].map(a => ({ ...a, present: !!this.player(a.id) })),
      kitty: t.paid, held: t.held, joinedLate: this.joinedLate, rollover: this.rollover, shared: this.shared,
      last: this.phase === 'lobby' && this.last ? this.last : null,
    };
    if (this.race && this.phase !== 'lobby') {
      const r = this.race, { pools, pot } = this.pools();
      v.race = {
        name: r.name, pot,
        horses: r.horses.map(h => ({ ...h, pool: pools[h.n], pays: pools[h.n] ? +(pot / pools[h.n]).toFixed(2) : null,
          backers: [...r.bets].filter(([, b]) => b.horse === h.n).map(([id]) => id) })),
        betsIn: [...r.bets.keys()].concat([...r.done]),
      };
      if (r.track && this.phase !== 'betting') {
        const tr = r.track;
        v.race.track = { step: tr.step, frames: tr.frames, pos: tr.pos, duration: tr.duration, delay: tr.delay, deadHeat: tr.deadHeat,
          elapsedMs: this.phase === 'race' ? tr.delay + tr.duration - (this.deadline - this.now()) : tr.delay + tr.duration };
        if (this.phase !== 'race') { v.race.order = tr.order; v.race.winners = tr.winners; }
      }
      if (r.result && this.phase !== 'race') v.race.result = r.result;
      if (forId) { const b = r.bets.get(forId); v.myBet = b ? { ...b } : null; v.myPass = r.done.has(forId); }
    }
    if (forId) { const a = this.bank.get(forId); v.me = a ? { balance: a.balance, paid: a.paid } : null; }
    return v;
  }
}

// split n pence into k near-equal parts
function splitEvenly(n, k) { const base = Math.floor(n / k), out = Array(k).fill(base); for (let i = 0; i < n - base * k; i++) out[i]++; return out; }
// split n pence by stake weights (stakes sorted biggest first); leftover pennies go to the biggest stakes
function splitByStake(n, stakes) {
  const tot = stakes.reduce((a, b) => a + b, 0);
  const out = stakes.map(s => Math.floor(n * s / tot));
  let left = n - out.reduce((a, b) => a + b, 0);
  for (let i = 0; left > 0; i = (i + 1) % out.length, left--) out[i]++;
  return out;
}

module.exports = { RacingGame, splitByStake, splitEvenly };
