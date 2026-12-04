'use strict';
// Team missions for The Traitors. Each mission fills the prize pot and can win someone a shield.
// A mission gets a ctx: { players (alive), humans, bots, later(ms, fn), changed(), changedSoon(), done(), rand, rint, pick, shuffle }

const COLOURS8 = [
  { id: 'blue', hex: '#1f6bff', name: 'Blue' }, { id: 'orange', hex: '#ff8a00', name: 'Orange' }, { id: 'green', hex: '#1fc45c', name: 'Green' },
  { id: 'yellow', hex: '#ffd21f', name: 'Yellow' }, { id: 'red', hex: '#ff2433', name: 'Red' }, { id: 'purple', hex: '#b05cff', name: 'Purple' },
  { id: 'pink', hex: '#ff4fb3', name: 'Pink' }, { id: 'cyan', hex: '#1fe0e0', name: 'Cyan' },
];
const TEAMS = [{ id: 'stag', name: 'Team Stag', emoji: '🦌', hex: '#c9a24a' }, { id: 'raven', name: 'Team Raven', emoji: '🐦‍⬛', hex: '#7d8fb3' }];
const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th'];
const COLS = 'ABCDEF';

// split players into two teams, spreading the humans out first
function makeTeams(ctx) {
  const humans = ctx.shuffle(ctx.humans), bots = ctx.shuffle(ctx.bots), teams = { stag: [], raven: [] };
  let t = 0;
  for (const p of humans.concat(bots)) { teams[TEAMS[t % 2].id].push(p.id); t++; }
  return teams;
}
const teamOf = (st, id) => (st.teams.stag.includes(id) ? 'stag' : st.teams.raven.includes(id) ? 'raven' : null);
const someHuman = (ctx, ids) => { const h = ids ? ctx.humans.filter(p => ids.includes(p.id)) : ctx.humans; return h.length ? ctx.pick(h).id : null; };

const MISSIONS = {
  // ---------------------------------------------------------------- The Vault
  vault: {
    name: 'The Vault', emoji: '🔐', duration: 120000, team: false,
    howTo: ['Everyone gets a secret clue about a 4-digit code on their phone.', 'Read your clue OUT LOUD. Computer players\' clues appear on the TV.',
      'The keyholder types the code. 3 tries, and each try shows how many digits are in the right place.'],
    setup(ctx) {
      const d = [ctx.rint(1, 9), ctx.rint(0, 9), ctx.rint(0, 9), ctx.rint(0, 9)];
      const rel = (i, j) => { const diff = d[i] - d[j]; return `The ${ORD[i]} digit is ${diff === 0 ? `the same as the ${ORD[j]}` : `${Math.abs(diff)} ${diff > 0 ? 'more' : 'less'} than the ${ORD[j]}`}.`; };
      const clues = ctx.shuffle([`The ${ORD[0]} digit is ${d[0]}.`, rel(1, 0), rel(2, 1), rel(3, 0)]);
      const extras = ctx.shuffle([`All four digits add up to ${d.reduce((a, b) => a + b, 0)}.`, `The ${ORD[2]} digit is ${d[2] % 2 ? 'odd' : 'even'}.`,
        `The biggest digit in the code is ${Math.max(...d)}.`, `The ${ORD[3]} digit is ${d[3] % 2 ? 'odd' : 'even'}.`]);
      while (clues.length < ctx.players.length && extras.length) clues.push(extras.shift());
      const owners = ctx.shuffle(ctx.players.map(p => p.id)), byPlayer = {};
      clues.forEach((c, i) => { const id = owners[i % owners.length]; (byPlayer[id] = byPlayer[id] || []).push(c); });
      return { code: d.join(''), byPlayer, keyholder: someHuman(ctx) || ctx.pick(ctx.players).id, tries: [], outcome: null };
    },
    roles(st) { return { [st.keyholder]: 'Keyholder' }; },
    start(st, ctx) {
      const kh = ctx.players.find(p => p.id === st.keyholder);
      if (kh && kh.bot) { // no humans left to type: the bot works it out (usually)
        ctx.later(ctx.rand(15000, 30000), () => this.input(st, ctx, kh.id, { code: Math.random() < kh.skill ? st.code : String(ctx.rint(1000, 9999)) }));
      }
    },
    input(st, ctx, id, m) {
      if (st.outcome || id !== st.keyholder || !/^\d{4}$/.test(String(m.code || ''))) return;
      const code = String(m.code), right = [...code].filter((c, i) => c === st.code[i]).length;
      st.tries.push({ code, right });
      if (code === st.code) { st.outcome = 'open'; ctx.done(); }
      else if (st.tries.length >= 3) { st.outcome = 'locked'; ctx.done(); }
      ctx.changed();
    },
    resolve(st) {
      const ok = st.outcome === 'open';
      return { success: ok, earned: ok ? [3000, 2000, 1000][st.tries.length - 1] : 0, shieldTo: ok ? st.keyholder : null,
        summary: ok ? `The vault is open! Code ${st.code}, cracked in ${st.tries.length} ${st.tries.length > 1 ? 'tries' : 'try'}.` : `The vault stayed shut. The code was ${st.code}.` };
    },
    pub(st, ctx) {
      return { keyholder: st.keyholder, tries: st.tries, botClues: ctx.bots.filter(b => st.byPlayer[b.id]).map(b => ({ id: b.id, clues: st.byPlayer[b.id] })), code: st.outcome ? st.code : null };
    },
    me(st, ctx, id) { return { clues: st.byPlayer[id] || [], keyholder: id === st.keyholder, triesLeft: 3 - st.tries.length }; },
  },

  // ---------------------------------------------------------------- Tug of War
  tug: {
    name: 'Tug of War', emoji: '🪢', duration: 25000, team: true,
    howTo: ['Two teams, one rope. Your team is on your phone.', 'When the TV says PULL, hammer the button on your phone as fast as you can!',
      'Drag the flag over your line to win. The winning team adds gold to the pot.'],
    setup(ctx) { const teams = makeTeams(ctx); return { teams, pos: 0, taps: {}, winner: null, pulling: false }; },
    roles(st) { const r = {}; for (const t of TEAMS) for (const id of st.teams[t.id]) r[id] = t.name; return r; },
    start(st, ctx) {
      ctx.later(3000, () => { st.pulling = true; ctx.changed(); });
      const tick = () => {
        if (st.winner) return;
        if (st.pulling) for (const b of ctx.bots) this.input(st, ctx, b.id, { tap: Math.round((4 + b.skill * 5 + ctx.rand(-1.5, 1.5)) * .25) });
        ctx.later(250, tick);
      };
      ctx.later(3000, tick);
    },
    input(st, ctx, id, m) {
      if (!st.pulling || st.winner) return;
      const n = Math.max(0, Math.min(15, Number(m.tap) || 0)); if (!n) return;
      const t = teamOf(st, id); if (!t) return;
      st.taps[id] = (st.taps[id] || 0) + n;
      st.pos += (t === 'stag' ? -1 : 1) * n * (5 / Math.max(1, st.teams[t].length));
      if (Math.abs(st.pos) >= 100) { st.pos = Math.sign(st.pos) * 100; st.winner = st.pos < 0 ? 'stag' : 'raven'; ctx.done(); }
      ctx.changedSoon();
    },
    resolve(st) {
      const w = st.winner || (st.pos < 0 ? 'stag' : st.pos > 0 ? 'raven' : null);
      if (!w) return { success: false, earned: 0, shieldTo: null, summary: 'A dead heat! Nobody wins the gold.' };
      const top = st.teams[w].slice().sort((a, b) => (st.taps[b] || 0) - (st.taps[a] || 0))[0];
      const t = TEAMS.find(x => x.id === w);
      return { success: true, winnerTeam: w, earned: st.winner ? 2500 : 1500, shieldTo: top, summary: `${t.emoji} ${t.name} win${st.winner ? ' by a mile' : ' on the buzzer'}!` };
    },
    pub(st) { return { teams: st.teams, pos: st.pos, pulling: st.pulling, winner: st.winner, taps: st.taps }; },
    me(st, ctx, id) { return { team: teamOf(st, id), pulling: st.pulling }; },
  },

  // ---------------------------------------------------------------- Castle Chimes
  chimes: {
    name: 'Castle Chimes', emoji: '🔔', duration: 150000, team: false,
    howTo: ['Everyone owns one colour: it\'s on your phone.', 'Watch the TV: the chimes flash a sequence of colours. It gets longer every round.',
      'Then repeat it together: tap your button exactly when your colour comes up. One mistake ends it!'],
    setup(ctx) {
      const owners = ctx.shuffle(ctx.players.map(p => p.id)), palette = COLOURS8.slice(0, Math.min(8, owners.length));
      const own = palette.map((c, i) => ({ ...c, owner: owners[i] }));
      return { own, round: 0, seq: [], step: 0, phase: 'ready', outcome: null, stepTimer: 0, lastTap: null, failBy: null };
    },
    roles(st) { const r = {}; for (const c of st.own) r[c.owner] = c.name; return r; },
    start(st, ctx) { ctx.later(2500, () => this.nextRound(st, ctx)); },
    nextRound(st, ctx) {
      if (st.outcome) return;
      st.round++;
      if (st.round > 7) { st.outcome = 'complete'; ctx.done(); return ctx.changed(); }
      if (!st.seq.length) for (let i = 0; i < 2; i++) st.seq.push(ctx.rint(0, st.own.length - 1));
      st.seq.push(ctx.rint(0, st.own.length - 1));
      st.step = 0; st.phase = 'show'; st.showAt = Date.now();
      ctx.changed();
      ctx.later(st.seq.length * 800 + 700, () => { st.phase = 'input'; st.lastTap = null; ctx.changed(); this.armStep(st, ctx); });
    },
    armStep(st, ctx) {
      const step = st.step, round = st.round;
      ctx.later(7000, () => { if (!st.outcome && st.phase === 'input' && st.step === step && st.round === round) { st.outcome = 'timeout'; st.failBy = st.own[st.seq[step]].owner; ctx.done(); ctx.changed(); } });
      const owner = ctx.players.find(p => p.id === st.own[st.seq[step]].owner);
      if (owner && owner.bot) {
        const ok = Math.random() < .93 + owner.skill * .06;
        if (ok) ctx.later(ctx.rand(600, 1400), () => this.input(st, ctx, owner.id, { tap: true, step, round }));
      }
    },
    input(st, ctx, id, m) {
      if (st.outcome || st.phase !== 'input' || !m.tap) return;
      if (m.round != null && (m.round !== st.round || m.step !== st.step)) return;
      const mine = st.own.findIndex(c => c.owner === id); if (mine < 0) return;
      st.lastTap = { colour: mine, at: Date.now() };
      if (st.seq[st.step] !== mine) { st.outcome = 'wrong'; st.failBy = id; ctx.done(); return ctx.changed(); }
      st.step++;
      if (st.step >= st.seq.length) { st.phase = 'cleared'; ctx.changed(); ctx.later(1400, () => this.nextRound(st, ctx)); }
      else { ctx.changed(); this.armStep(st, ctx); }
    },
    resolve(st, ctx) {
      const done = st.outcome === 'complete' ? 7 : Math.max(0, st.round - 1);
      const fb = ctx.players.find(p => p.id === st.failBy);
      return { success: done > 0, earned: done * 500, shieldTo: null, rounds: done,
        summary: `${done} round${done === 1 ? '' : 's'} completed.${st.outcome === 'wrong' && fb ? ` ${fb.name} chimed at the wrong moment!` : st.outcome === 'timeout' && fb ? ` ${fb.name} missed their chime!` : ''}` };
    },
    pub(st) { return { own: st.own, round: st.round, phase: st.phase, seq: st.phase === 'show' ? st.seq : null, seqLen: st.seq.length, step: st.step, lastTap: st.lastTap, outcome: st.outcome, failBy: st.failBy }; },
    me(st, ctx, id) { const c = st.own.find(x => x.owner === id); return { colour: c || null, canTap: st.phase === 'input' && !st.outcome }; },
  },

  // ---------------------------------------------------------------- The Chest Room
  chests: {
    name: 'The Chest Room', emoji: '💰', duration: 80000, team: false,
    howTo: ['A room full of chests. Each of you secretly picks ONE on your phone.', 'Most hold gold. One holds the SHIELD… and one holds a CURSE.',
      'If anyone opens the curse, half of this room\'s gold vanishes. Talk it over, then choose!'],
    setup(ctx) {
      const n = Math.min(10, ctx.players.length + 2);
      const contents = [{ type: 'curse' }, { type: 'shield' }];
      while (contents.length < n) contents.push({ type: 'gold', amount: ctx.pick([500, 750, 1000, 1000, 1500]) });
      return { chests: ctx.shuffle(contents).map((c, i) => ({ n: i + 1, ...c, takenBy: null, open: false })), phase: 'pick', order: [], revealed: 0 };
    },
    roles() { return {}; },
    start(st, ctx) {
      for (const b of ctx.bots) ctx.later(ctx.rand(4000, 20000), () => { const free = st.chests.filter(c => !c.takenBy); if (free.length) this.input(st, ctx, b.id, { chest: ctx.pick(free).n }); });
      ctx.later(35000, () => this.beginReveal(st, ctx));
    },
    input(st, ctx, id, m) {
      if (st.phase !== 'pick' || st.chests.some(c => c.takenBy === id)) return;
      const c = st.chests.find(x => x.n === Number(m.chest)); if (!c || c.takenBy) return;
      c.takenBy = id; ctx.changed();
      if (ctx.players.every(p => st.chests.some(x => x.takenBy === p.id))) ctx.later(1200, () => this.beginReveal(st, ctx));
    },
    beginReveal(st, ctx) {
      if (st.phase !== 'pick') return;
      for (const p of ctx.players) if (!st.chests.some(x => x.takenBy === p.id)) { const free = st.chests.filter(c => !c.takenBy); if (free.length) ctx.pick(free).takenBy = p.id; }
      st.phase = 'reveal'; st.order = ctx.shuffle(st.chests.filter(c => c.takenBy).map(c => c.n));
      // save the curse for last-ish to build tension
      ctx.changed();
      const step = () => {
        if (st.revealed >= st.order.length) { st.phase = 'done'; ctx.changed(); return ctx.later(2500, () => ctx.done()); }
        st.chests.find(c => c.n === st.order[st.revealed]).open = true; st.revealed++; ctx.changed(); ctx.later(2600, step);
      };
      ctx.later(1500, step);
    },
    resolve(st) {
      const open = st.chests.filter(c => c.open), gold = open.filter(c => c.type === 'gold').reduce((a, c) => a + c.amount, 0);
      const cursed = open.some(c => c.type === 'curse'), sh = open.find(c => c.type === 'shield');
      return { success: gold > 0, earned: cursed ? Math.floor(gold / 2) : gold, shieldTo: sh ? sh.takenBy : null, cursed,
        summary: cursed ? `The curse was opened! Half the gold vanished, leaving £${Math.floor(gold / 2).toLocaleString('en-GB')}.` : `No curse! £${gold.toLocaleString('en-GB')} in gold.` };
    },
    pub(st) { return { phase: st.phase, chests: st.chests.map(c => ({ n: c.n, takenBy: c.takenBy, open: c.open, type: c.open ? c.type : null, amount: c.open ? c.amount : null })) }; },
    me(st, ctx, id) { const c = st.chests.find(x => x.takenBy === id); return { mine: c ? c.n : null, phase: st.phase }; },
  },

  // ---------------------------------------------------------------- Map Pieces
  map: {
    name: 'Map Pieces', emoji: '🗺️', duration: 120000, team: false,
    howTo: ['The castle cellar is full of trapdoors. The steerer moves the lantern on the TV with their phone.', 'Everyone else has part of the map: which squares in their rows are trapdoors. Shout them out!',
      'Reach the exit (⭐) before time runs out. Every trapdoor you fall into costs a life and some gold.'],
    setup(ctx) {
      const W = 6, H = 6, start = ctx.rint(0, W - 1), path = new Set([`${start},0`]);
      let x = start;
      for (let y = 0; y < H; y++) {
        const target = ctx.rint(0, W - 1); // wander sideways in this row, then go up
        while (x !== target) { x += Math.sign(target - x); path.add(`${x},${y}`); }
        if (y < H - 1) path.add(`${x},${y + 1}`);
      }
      const exit = x, traps = new Set();
      for (let yy = 1; yy < H; yy++) for (let xx = 0; xx < W; xx++) if (!path.has(`${xx},${yy}`) && Math.random() < .5) traps.add(`${xx},${yy}`);
      const steerer = someHuman(ctx) || ctx.pick(ctx.players).id;
      const others = ctx.shuffle(ctx.players.filter(p => p.id !== steerer).map(p => p.id)), rows = {};
      for (let yy = 1; yy < H; yy++) { const id = others[(yy - 1) % Math.max(1, others.length)]; if (id) (rows[id] = rows[id] || []).push(yy); }
      return { W, H, start, exit, traps: [...traps], pos: [start, 0], visited: [`${start},0`], fell: [], lives: 3, steerer, rows, outcome: null };
    },
    roles(st) { return { [st.steerer]: 'Steerer' }; },
    rowClue(st, y) {
      const t = []; for (let x = 0; x < st.W; x++) if (st.traps.includes(`${x},${y}`)) t.push(COLS[x]);
      return `Row ${y + 1}: ${t.length ? `trapdoors at ${t.join(', ')}` : 'no trapdoors'}`;
    },
    start(st, ctx) {
      const s = ctx.players.find(p => p.id === st.steerer);
      if (s && s.bot) { // fallback: bot steerer walks carefully
        const walk = () => {
          if (st.outcome) return;
          const [x, y] = st.pos;
          const opts = [[0, 1], [-1, 0], [1, 0]].map(([dx, dy]) => [x + dx, y + dy]).filter(([a, b]) => a >= 0 && a < st.W && b < st.H && !st.visited.includes(`${a},${b}`));
          const safe = opts.filter(([a, b]) => !st.traps.includes(`${a},${b}`) || Math.random() > s.skill);
          const mv = (safe.find(([, b]) => b > y) || safe[0] || opts[0]);
          if (mv) this.input(st, ctx, s.id, { dir: mv[1] > y ? 'up' : mv[0] < x ? 'left' : 'right' });
          ctx.later(1500, walk);
        };
        ctx.later(5000, walk);
      }
    },
    input(st, ctx, id, m) {
      if (st.outcome || id !== st.steerer) return;
      const d = { up: [0, 1], down: [0, -1], left: [-1, 0], right: [1, 0] }[m.dir]; if (!d) return;
      const nx = st.pos[0] + d[0], ny = st.pos[1] + d[1];
      if (nx < 0 || nx >= st.W || ny < 0 || ny >= st.H) return;
      const key = `${nx},${ny}`;
      if (st.traps.includes(key)) {
        if (!st.fell.includes(key)) st.fell.push(key);
        st.lives--; st.lastFall = Date.now();
        if (st.lives <= 0) { st.outcome = 'lost'; ctx.done(); }
      } else {
        st.pos = [nx, ny]; if (!st.visited.includes(key)) st.visited.push(key);
        if (ny === st.H - 1 && nx === st.exit) { st.outcome = 'escaped'; ctx.done(); }
      }
      ctx.changed();
    },
    resolve(st) {
      const ok = st.outcome === 'escaped', lost = 3 - st.lives;
      return { success: ok, earned: ok ? Math.max(750, 3000 - lost * 750) : 0, shieldTo: ok ? st.steerer : null,
        summary: ok ? `Out of the cellar${lost ? ` after ${lost} trapdoor${lost > 1 ? 's' : ''}` : ' without a scratch'}!` : st.outcome === 'lost' ? 'Out of lives! Lost in the cellar.' : 'Time ran out in the cellar.' };
    },
    pub(st, ctx) {
      return { W: st.W, H: st.H, pos: st.pos, exit: st.exit, start: st.start, visited: st.visited, fell: st.fell, lives: st.lives, steerer: st.steerer, lastFall: st.lastFall,
        botRows: ctx.bots.filter(b => st.rows[b.id]).map(b => ({ id: b.id, clues: st.rows[b.id].map(y => this.rowClue(st, y)) })), traps: st.outcome ? st.traps : null };
    },
    me(st, ctx, id) { return { steerer: id === st.steerer, clues: (st.rows[id] || []).map(y => this.rowClue(st, y)), lives: st.lives }; },
  },

  // ---------------------------------------------------------------- Guess the Jar
  jar: {
    name: 'Guess the Jar', emoji: '🫙', duration: 50000, team: true,
    howTo: ['Two teams. A jar of gold coins appears on the TV for a few seconds. Look closely!', 'Talk with your team. Computer teammates shout out their guesses on the TV.',
      'Each team\'s captain types ONE guess. The closest team wins: the closer you are, the more gold.'],
    setup(ctx) {
      const teams = makeTeams(ctx), n = ctx.rint(90, 260);
      const captains = { stag: someHuman(ctx, teams.stag) || teams.stag[0], raven: someHuman(ctx, teams.raven) || teams.raven[0] };
      return { teams, n, captains, guesses: {}, phase: 'look', suggestions: [] };
    },
    roles(st) { const r = {}; for (const t of TEAMS) for (const id of st.teams[t.id]) r[id] = t.name + (st.captains[t.id] === id ? ' (captain)' : ''); return r; },
    start(st, ctx) {
      ctx.later(14000, () => {
        st.phase = 'guess'; ctx.changed();
        for (const b of ctx.bots) {
          const err = (1 - b.skill) * .6, g = Math.max(10, Math.round(st.n * (1 + ctx.rand(-err, err))));
          ctx.later(ctx.rand(1500, 8000), () => { st.suggestions.push({ id: b.id, team: teamOf(st, b.id), guess: g }); ctx.changed();
            const cap = ctx.players.find(p => p.id === st.captains[teamOf(st, b.id)]);
            if (cap && cap.bot && cap.id === b.id) ctx.later(4000, () => this.input(st, ctx, b.id, { guess: g }));
          });
        }
      });
    },
    input(st, ctx, id, m) {
      if (st.phase !== 'guess') return;
      const t = teamOf(st, id); if (!t || st.captains[t] !== id || st.guesses[t] != null) return;
      const g = Math.round(Number(m.guess)); if (!(g > 0 && g < 100000)) return;
      st.guesses[t] = g; ctx.changed();
      if (st.guesses.stag != null && st.guesses.raven != null) { st.phase = 'reveal'; ctx.changed(); ctx.later(5000, () => ctx.done()); }
    },
    resolve(st) {
      const err = t => (st.guesses[t] == null ? Infinity : Math.abs(st.guesses[t] - st.n));
      const es = err('stag'), er = err('raven');
      if (es === Infinity && er === Infinity) return { success: false, earned: 0, shieldTo: null, summary: `Nobody guessed! There were ${st.n} coins.` };
      const w = es === er ? null : es < er ? 'stag' : 'raven';
      if (!w) return { success: true, earned: 1000, shieldTo: null, summary: `A tie! Both teams were equally close. There were ${st.n} coins.` };
      const t = TEAMS.find(x => x.id === w), e = Math.min(es, er);
      return { success: true, winnerTeam: w, earned: Math.round(Math.max(500, 3000 * (1 - e / st.n)) / 50) * 50, shieldTo: st.captains[w],
        summary: `${t.emoji} ${t.name} win, ${e === 0 ? 'with the EXACT number' : `just ${e} coin${e === 1 ? '' : 's'} out`}! There were ${st.n}.` };
    },
    pub(st) { return { teams: st.teams, captains: st.captains, phase: st.phase, n: st.phase === 'look' || st.phase === 'reveal' ? st.n : null, guessed: Object.keys(st.guesses), guesses: st.phase === 'reveal' ? st.guesses : null, suggestions: st.suggestions }; },
    me(st, ctx, id) { const t = teamOf(st, id); return { team: t, captain: t && st.captains[t] === id, phase: st.phase, submitted: t ? st.guesses[t] != null : false }; },
  },

  // ---------------------------------------------------------------- Defuse the Cannon
  cannon: {
    name: 'Defuse the Cannon', emoji: '💣', duration: 100000, team: false,
    howTo: ['The defuser sees the cannon\'s wires on their phone. Only they can cut one, and only they can see them.', 'Everyone else has a page of the rulebook. Rules are checked in order, and the first rule that fits decides.',
      'Defuser: describe the wires. Everyone: read your rules. Cut the right wire. Two chances!'],
    rules: [
      { text: 'If there are NO red wires, cut the 2nd wire.', test: w => !w.includes('red') && 1 },
      { text: 'Otherwise, if the LAST wire is white, cut the last wire.', test: w => w[w.length - 1] === 'white' && w.length - 1 },
      { text: 'Otherwise, if there is MORE THAN ONE blue wire, cut the last blue wire.', test: w => w.filter(c => c === 'blue').length > 1 && w.lastIndexOf('blue') },
      { text: 'Otherwise, if there are 2 or more yellow wires, cut the 1st wire.', test: w => w.filter(c => c === 'yellow').length >= 2 && 0 },
      { text: 'Otherwise, if there are 5 or more wires, cut the 4th wire.', test: w => w.length >= 5 && 3 },
      { text: 'Otherwise, cut the 3rd wire.', test: () => 2 },
    ],
    setup(ctx) {
      const wires = Array.from({ length: ctx.rint(4, 6) }, () => ctx.pick(['red', 'blue', 'yellow', 'white', 'black']));
      let answer = 2;
      for (const r of this.rules) { const v = r.test(wires); if (v !== false && v !== undefined) { answer = v; break; } }
      const defuser = someHuman(ctx) || ctx.pick(ctx.players).id;
      const others = ctx.shuffle(ctx.players.filter(p => p.id !== defuser).map(p => p.id)), pages = {};
      // split the six rules into consecutive pages, one per player
      const n = Math.max(1, Math.min(others.length, 6)), per = Math.ceil(6 / n);
      for (let i = 0; i < 6; i++) { const id = others[Math.floor(i / per)] || others[0]; if (id) (pages[id] = pages[id] || []).push(i); }
      return { wires, answer, defuser, pages, cuts: [], outcome: null };
    },
    roles(st) { return { [st.defuser]: 'Defuser' }; },
    start(st, ctx) {
      const d = ctx.players.find(p => p.id === st.defuser);
      if (d && d.bot) ctx.later(ctx.rand(15000, 30000), () => this.input(st, ctx, d.id, { cut: Math.random() < d.skill ? st.answer : ctx.rint(0, st.wires.length - 1) }));
    },
    input(st, ctx, id, m) {
      if (st.outcome || id !== st.defuser) return;
      const i = Number(m.cut); if (!(i >= 0 && i < st.wires.length) || st.cuts.includes(i)) return;
      st.cuts.push(i);
      if (i === st.answer) { st.outcome = 'defused'; ctx.done(); }
      else if (st.cuts.length >= 2) { st.outcome = 'boom'; ctx.done(); }
      else st.misfire = Date.now();
      ctx.changed();
    },
    resolve(st) {
      const ok = st.outcome === 'defused';
      return { success: ok, earned: ok ? (st.cuts.length === 1 ? 3000 : 1500) : 0, shieldTo: ok ? st.defuser : null,
        summary: ok ? `Defused${st.cuts.length > 1 ? ' at the second attempt' : ' first time'}! It was the ${ORD[st.answer]} wire.` : `BOOM! The right wire was the ${ORD[st.answer]} one.` };
    },
    pub(st, ctx) {
      return { defuser: st.defuser, cuts: st.cuts, misfire: st.misfire, wireCount: st.wires.length, outcome: st.outcome, wires: st.outcome ? st.wires : null, answer: st.outcome ? st.answer : null,
        botPages: ctx.bots.filter(b => st.pages[b.id]).map(b => ({ id: b.id, rules: st.pages[b.id].map(i => `Rule ${i + 1}: ${this.rules[i].text}`) })) };
    },
    me(st, ctx, id) {
      return { defuser: id === st.defuser, wires: id === st.defuser ? st.wires : null, cuts: st.cuts,
        rules: (st.pages[id] || []).map(i => `Rule ${i + 1}: ${this.rules[i].text}`) };
    },
  },
};

module.exports = { MISSIONS, TEAMS, COLOURS8 };
