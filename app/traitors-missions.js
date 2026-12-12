'use strict';
// Team missions for The Traitors. They fill the prize pot, but traitors can secretly sabotage them.
// Rules that keep it fair: faithfuls can cause the same evidence (fumbles, shield claims, stealing),
// sabotage is optional, and the TV only ever shows a team or a pair, never one name.
// ctx: { players (alive), humans, bots, role(id), later(ms, fn), changed(), changedSoon(), done(), rand, rint, pick, shuffle }

const TEAMS = [{ id: 'stag', name: 'Team Stag', emoji: '🦌', hex: '#c9a24a' }, { id: 'raven', name: 'Team Raven', emoji: '🐦‍⬛', hex: '#7d8fb3' }];
const teamInfo = id => TEAMS.find(t => t.id === id);

// two teams, humans spread out first, so the two of you are on different sides
function makeTeams(ctx) {
  const humans = ctx.shuffle(ctx.players.filter(p => !p.bot)), bots = ctx.shuffle(ctx.players.filter(p => p.bot)), teams = { stag: [], raven: [] };
  humans.concat(bots).forEach((p, i) => teams[TEAMS[i % 2].id].push(p.id));
  return teams;
}
const teamOf = (st, id) => (st.teams.stag.includes(id) ? 'stag' : st.teams.raven.includes(id) ? 'raven' : null);
const teamRoles = st => { const r = {}; for (const t of TEAMS) for (const id of st.teams[t.id]) r[id] = t.name; return r; };
const isTraitor = (ctx, id) => ctx.role(id) === 'traitor';
const money = n => '£' + Number(n || 0).toLocaleString('en-GB');
const nameOf = (ctx, id) => (ctx.players.find(p => p.id === id) || {}).name || '?';

const MISSIONS = {
  // ---------------------------------------------------------------- The Pledge (from the card game)
  pledge: {
    name: 'The Pledge', emoji: '🃏', team: true, duration: 110000,
    intro: 'Each team fills a treasure chest with cards. Gold cards fill the prize pot.',
    steps: [
      { icon: '🃏', big: 'You get 3 cards', small: 'They are on your phone. Nobody else can see them.' },
      { icon: '👆', big: 'Pick ONE card', small: 'It goes face down into your team\'s chest.' },
      { icon: '💰', big: 'Gold fills the pot', small: 'A Shield card adds no gold, but you might win the shield.' },
    ],
    twist: { icon: '☠️', text: 'Traitors also hold a POISON card. It steals the biggest coin from the chest.' },
    setup(ctx) {
      const teams = makeTeams(ctx), hands = {};
      for (const p of ctx.players) {
        const g = () => ({ type: 'gold', amount: ctx.pick([250, 500, 500, 750, 1000]) });
        hands[p.id] = isTraitor(ctx, p.id) ? ctx.shuffle([{ type: 'poison' }, g(), { type: 'shield' }]) : ctx.shuffle([g(), g(), { type: 'shield' }]);
      }
      return { teams, hands, plays: {}, phase: 'pick', flipped: { stag: [], raven: [] }, order: null };
    },
    roles: teamRoles,
    start(st, ctx) {
      for (const b of ctx.bots) ctx.later(ctx.rand(4000, 15000), () => {
        const h = st.hands[b.id], idx = t => h.findIndex(c => c.type === t);
        let i;
        if (isTraitor(ctx, b.id)) { const r = Math.random(); i = r < .4 ? idx('poison') : r < .55 ? idx('shield') : idx('gold'); }
        else i = Math.random() < .15 ? idx('shield') : h.reduce((best, c, j) => (c.type === 'gold' && (best < 0 || c.amount > h[best].amount) ? j : best), -1);
        this.input(st, ctx, b.id, { card: i });
      });
      ctx.later(55000, () => this.reveal(st, ctx));
    },
    input(st, ctx, id, m) {
      if (st.phase !== 'pick' || st.plays[id] != null) return;
      const i = Number(m.card); if (!(i >= 0 && i < 3)) return;
      st.plays[id] = i; ctx.changed();
      if (ctx.players.every(p => st.plays[p.id] != null)) ctx.later(1500, () => this.reveal(st, ctx));
    },
    reveal(st, ctx) {
      if (st.phase !== 'pick') return;
      for (const p of ctx.players) if (st.plays[p.id] == null) st.plays[p.id] = st.hands[p.id].findIndex(c => c.type === 'gold');
      st.phase = 'reveal';
      st.order = {};
      for (const t of TEAMS) st.order[t.id] = ctx.shuffle(st.teams[t.id].map(id => st.hands[id][st.plays[id]]));
      const seq = []; for (const t of TEAMS) st.order[t.id].forEach((c, i) => seq.push([t.id, i]));
      let k = 0;
      const step = () => {
        if (k >= seq.length) { st.phase = 'done'; ctx.changed(); return ctx.later(3000, () => ctx.done()); }
        const [t, i] = seq[k++]; st.flipped[t].push(i); ctx.changed(); ctx.later(2400, step);
      };
      ctx.changed(); ctx.later(2500, step);
    },
    chestResult(st, t) {
      const cards = (st.order || {})[t] || [];
      const golds = cards.filter(c => c.type === 'gold').map(c => c.amount).sort((a, b) => b - a);
      const poisons = cards.filter(c => c.type === 'poison').length, shields = cards.filter(c => c.type === 'shield').length;
      const stolen = golds.slice(0, poisons).reduce((a, b) => a + b, 0), kept = golds.slice(poisons).reduce((a, b) => a + b, 0);
      return { golds: golds.length, poisons, shields, stolen, kept };
    },
    resolve(st, ctx) {
      let earned = 0, stash = 0;
      const lines = [];
      for (const t of TEAMS) {
        const r = this.chestResult(st, t.id); earned += r.kept; stash += r.stolen;
        const bits = [`${r.golds} gold`]; if (r.shields) bits.push(`${r.shields} shield claim${r.shields > 1 ? 's' : ''}`); if (r.poisons) bits.push(`${r.poisons} POISON ☠️`);
        lines.push(`${t.emoji} ${t.name}'s chest: ${bits.join(', ')}.`);
      }
      const claimers = ctx.players.filter(p => st.hands[p.id][st.plays[p.id]].type === 'shield').map(p => p.id);
      return { earned, stash, shieldTo: claimers.length ? ctx.pick(claimers) : null, evidence: lines,
        summary: stash ? `Poison! ${money(stash)} was stolen from the chests.` : 'No poison in either chest!' };
    },
    pub(st) {
      const chests = {};
      for (const t of TEAMS) chests[t.id] = { size: st.teams[t.id].length, cards: st.order ? st.order[t.id].map((c, i) => (st.flipped[t.id].includes(i) ? c : null)) : null };
      return { teams: st.teams, phase: st.phase, played: Object.keys(st.plays), chests };
    },
    me(st, ctx, id) { return { team: teamOf(st, id), hand: st.hands[id], played: st.plays[id] != null ? st.plays[id] : null, phase: st.phase, traitor: isTraitor(ctx, id) }; },
  },

  // ---------------------------------------------------------------- Split the Gold (the traitors' dilemma)
  split: {
    name: 'Split the Gold', emoji: '🤝', team: false, pairs: true, duration: 90000,
    intro: 'You are put into pairs. Each pair is offered a bag of gold.',
    steps: [
      { icon: '👫', big: 'You are in a pair', small: 'Your partner is shown on the TV and on your phone.' },
      { icon: '🤫', big: 'Choose SHARE or STEAL', small: 'In secret, on your phone.' },
      { icon: '💰', big: 'Both share: gold to the pot', small: 'One steals: no gold for the pot. A Faithful who steals might win the shield!' },
    ],
    twist: { icon: '🗡️', text: 'A Traitor who steals puts the gold in the traitors\' secret stash.' },
    setup(ctx) {
      const humans = ctx.shuffle(ctx.players.filter(p => !p.bot).map(p => p.id)), bots = ctx.shuffle(ctx.players.filter(p => p.bot).map(p => p.id));
      const list = [];
      while (humans.length || bots.length) { if (humans.length) list.push(humans.shift()); if (bots.length) list.push(bots.shift()); }
      const pairs = [];
      for (let i = 0; i < list.length; i += 2) pairs.push(list.slice(i, i + 2));
      if (pairs.length > 1 && pairs[pairs.length - 1].length === 1) pairs[pairs.length - 2].push(pairs.pop()[0]);
      return { pairs: pairs.map(ids => ({ ids, amount: ids.length * 500, result: null })), choices: {}, phase: 'choose', shown: 0 };
    },
    roles(st, ctx) { const r = {}; st.pairs.forEach(pr => pr.ids.forEach(id => { r[id] = 'Partner: ' + pr.ids.filter(x => x !== id).map(x => nameOf(ctx, x)).join(' & '); })); return r; },
    start(st, ctx) {
      for (const b of ctx.bots) ctx.later(ctx.rand(4000, 14000), () => this.input(st, ctx, b.id, { choice: Math.random() < (isTraitor(ctx, b.id) ? .55 : .12) ? 'steal' : 'share' }));
      ctx.later(45000, () => this.reveal(st, ctx));
    },
    input(st, ctx, id, m) {
      if (st.phase !== 'choose' || st.choices[id] || !['share', 'steal'].includes(m.choice)) return;
      st.choices[id] = m.choice; ctx.changed();
      if (ctx.players.every(p => st.choices[p.id])) ctx.later(1500, () => this.reveal(st, ctx));
    },
    reveal(st, ctx) {
      if (st.phase !== 'choose') return;
      for (const p of ctx.players) if (!st.choices[p.id]) st.choices[p.id] = 'share';
      for (const pr of st.pairs) pr.result = pr.ids.some(id => st.choices[id] === 'steal') ? 'stolen' : 'shared';
      st.phase = 'reveal'; ctx.changed();
      const step = () => {
        if (st.shown >= st.pairs.length) { st.phase = 'done'; ctx.changed(); return ctx.later(3000, () => ctx.done()); }
        st.shown++; ctx.changed(); ctx.later(3200, step);
      };
      ctx.later(2000, step);
    },
    resolve(st, ctx) {
      let earned = 0, stash = 0; const shieldCands = [], lines = [];
      for (const pr of st.pairs) {
        const stealers = pr.ids.filter(id => st.choices[id] === 'steal');
        if (!stealers.length) earned += pr.amount;
        else if (stealers.length === 1) { if (isTraitor(ctx, stealers[0])) stash += pr.amount; else shieldCands.push(stealers[0]); }
        if (stealers.length) lines.push(`Someone in the pair ${pr.ids.map(id => nameOf(ctx, id)).join(' & ')} stole.`);
      }
      if (!lines.length) lines.push('Every pair shared. Nobody stole!');
      const n = st.pairs.filter(p => p.result === 'stolen').length;
      return { earned, stash, shieldTo: shieldCands.length ? ctx.pick(shieldCands) : null, evidence: lines,
        summary: n ? `${n} pair${n > 1 ? 's' : ''} lost their gold to a thief.` : 'Everyone shared!' };
    },
    pub(st) { return { phase: st.phase, pairs: st.pairs.map((p, i) => ({ ids: p.ids, amount: p.amount, result: i < st.shown ? p.result : null })), chosen: Object.keys(st.choices) }; },
    me(st, ctx, id) { const pr = st.pairs.find(p => p.ids.includes(id)); return { partners: pr ? pr.ids.filter(x => x !== id) : [], amount: pr ? pr.amount : 0, choice: st.choices[id] || null, phase: st.phase, traitor: isTraitor(ctx, id) }; },
  },

  // ---------------------------------------------------------------- Seal the Gates
  gates: {
    name: 'Seal the Gates', emoji: '🚪', team: true, duration: 120000,
    intro: 'Each team must push its castle gate shut, three times.',
    steps: [
      { icon: '⏳', big: 'Wait for PUSH', small: 'The TV will say PUSH! in big letters.' },
      { icon: '👆', big: 'Tap the big button', small: 'Everyone on your team taps once, within 10 seconds.' },
      { icon: '💰', big: 'Gate holds: gold!', small: 'Careful: anyone\'s hand can slip, and that jams the gate.' },
    ],
    twist: { icon: '🔒', text: 'Traitors have a secret JAM button. Nobody can tell a jam from a slip.' },
    setup(ctx) { return { teams: makeTeams(ctx), round: 0, phase: 'ready', pushes: {}, results: [], slipped: {} }; },
    roles: teamRoles,
    start(st, ctx) { ctx.later(4000, () => this.nextRound(st, ctx)); },
    nextRound(st, ctx) {
      st.round++;
      if (st.round > 3) { st.phase = 'done'; ctx.changed(); return ctx.later(2500, () => ctx.done()); }
      st.phase = 'push'; st.pushes = {}; ctx.changed();
      for (const b of ctx.bots) ctx.later(ctx.rand(1200, 6000), () => this.input(st, ctx, b.id, { push: isTraitor(ctx, b.id) && Math.random() < .3 ? 'jam' : 'push' }));
      const r = st.round;
      ctx.later(10000, () => { if (st.round === r && st.phase === 'push') this.endRound(st, ctx); });
    },
    input(st, ctx, id, m) {
      if (st.phase !== 'push' || st.pushes[id] || !teamOf(st, id)) return;
      let kind = m.push === 'jam' && isTraitor(ctx, id) ? 'jam' : 'push';
      if (kind === 'push' && !isTraitor(ctx, id) && Math.random() < .12) { kind = 'slip'; st.slipped[id] = st.round; }
      st.pushes[id] = kind; ctx.changed();
      if (ctx.players.every(p => st.pushes[p.id])) ctx.later(1200, () => this.endRound(st, ctx));
    },
    endRound(st, ctx) {
      if (st.phase !== 'push') return;
      const res = {};
      for (const t of TEAMS) res[t.id] = st.teams[t.id].every(id => st.pushes[id] === 'push') ? 'held' : 'jammed';
      st.results.push({ res, jams: Object.entries(st.pushes).filter(([, k]) => k === 'jam').map(([id]) => id) });
      st.phase = 'result'; ctx.changed();
      ctx.later(4500, () => this.nextRound(st, ctx));
    },
    resolve(st) {
      let earned = 0, stash = 0; const lines = [];
      for (const t of TEAMS) {
        const held = st.results.filter(r => r.res[t.id] === 'held').length, jam = st.results.length - held;
        earned += held * 500;
        lines.push(`${t.emoji} ${t.name}'s gate ${jam ? `jammed ${jam} time${jam > 1 ? 's' : ''} out of ${st.results.length}` : 'held every time'}.`);
      }
      for (const r of st.results) stash += r.jams.length * 250;
      return { earned, stash, shieldTo: null, evidence: lines, summary: (h => `The gates held ${h} time${h === 1 ? '' : 's'} out of ${st.results.length * 2}.`)(st.results.reduce((a, r) => a + TEAMS.filter(t => r.res[t.id] === 'held').length, 0)) };
    },
    pub(st) {
      const pushedCount = {}; for (const t of TEAMS) pushedCount[t.id] = st.teams[t.id].filter(id => st.pushes[id]).length;
      return { teams: st.teams, round: st.round, phase: st.phase, pushed: Object.keys(st.pushes), pushedCount, results: st.results.map(r => r.res) };
    },
    me(st, ctx, id) { return { team: teamOf(st, id), round: st.round, phase: st.phase, pushed: st.pushes[id] || null, slipped: st.slipped[id] === st.round, traitor: isTraitor(ctx, id) }; },
  },

  // ---------------------------------------------------------------- Guard Duty
  guard: {
    name: 'Guard Duty', emoji: '💂', team: true, duration: 100000,
    intro: 'Tonight the castle needs guards. Each team guards the other team\'s rooms.',
    steps: [
      { icon: '👆', big: 'Pick ONE person to guard', small: 'Choose someone from the OTHER team, on your phone.' },
      { icon: '💰', big: 'Guarded rooms earn gold', small: `Every person with at least one guard adds ${money(250)} to the pot.` },
      { icon: '📜', big: 'The guard report', small: 'The TV shows how many guards each person had.' },
    ],
    twist: { icon: '🗡️', text: 'Traitors may also RAID one room. If nobody guards it, gold goes to their secret stash.' },
    setup(ctx) { return { teams: makeTeams(ctx), guards: {}, raids: {}, phase: 'pick' }; },
    roles: teamRoles,
    others(st, id) { const t = teamOf(st, id); return t ? st.teams[t === 'stag' ? 'raven' : 'stag'] : []; },
    start(st, ctx) {
      for (const b of ctx.bots) ctx.later(ctx.rand(4000, 15000), () => {
        const opts = this.others(st, b.id); if (!opts.length) return;
        if (isTraitor(ctx, b.id)) this.input(st, ctx, b.id, { raid: Math.random() < .6 ? ctx.pick(opts) : 'none' });
        this.input(st, ctx, b.id, { guard: ctx.pick(opts) });
      });
      ctx.later(50000, () => this.reveal(st, ctx));
    },
    complete(st, ctx, id) { return !!(st.guards[id] && (!isTraitor(ctx, id) || st.raids[id])); },
    input(st, ctx, id, m) {
      if (st.phase !== 'pick') return;
      const opts = this.others(st, id);
      if (m.guard && opts.includes(m.guard) && !st.guards[id]) st.guards[id] = m.guard;
      if (m.raid && isTraitor(ctx, id) && !st.raids[id] && (m.raid === 'none' || opts.includes(m.raid))) st.raids[id] = m.raid;
      ctx.changed();
      if (ctx.players.every(p => this.complete(st, ctx, p.id))) ctx.later(1500, () => this.reveal(st, ctx));
    },
    reveal(st, ctx) {
      if (st.phase !== 'pick') return;
      for (const p of ctx.players) if (!st.guards[p.id]) { const o = this.others(st, p.id); if (o.length) st.guards[p.id] = ctx.pick(o); }
      st.phase = 'reveal'; ctx.changed();
      ctx.later(9000, () => { st.phase = 'raids'; ctx.changed(); ctx.later(7000, () => ctx.done()); });
    },
    counts(st, ctx) { const c = {}; for (const p of ctx.players) c[p.id] = 0; for (const t of Object.values(st.guards)) c[t] = (c[t] || 0) + 1; return c; },
    raidList(st, ctx) {
      const c = this.counts(st, ctx);
      return Object.entries(st.raids).filter(([, t]) => t !== 'none').map(([by, t]) => ({ target: t, stopped: c[t] > 0, fromTeam: teamOf(st, by) }));
    },
    resolve(st, ctx) {
      const c = this.counts(st, ctx);
      const guarded = Object.values(c).filter(n => n > 0).length;
      let stash = 0; const lines = [];
      const unguarded = ctx.players.filter(p => !c[p.id]).map(p => p.name);
      const most = ctx.players.filter(p => c[p.id] >= 2).map(p => `${p.name} (${c[p.id]})`);
      if (most.length) lines.push(`Guarded the most: ${most.join(', ')}.`);
      lines.push(unguarded.length ? `Nobody guarded: ${unguarded.join(', ')}.` : 'Everyone had at least one guard.');
      for (const r of this.raidList(st, ctx)) {
        const ti = teamInfo(r.fromTeam);
        if (r.stopped) lines.push(`A raid on ${nameOf(ctx, r.target)}'s room was STOPPED. The raider was on ${ti.emoji} ${ti.name}.`);
        else { stash += 1000; lines.push(`${nameOf(ctx, r.target)}'s room was RAIDED! The raider was on ${ti.emoji} ${ti.name}.`); }
      }
      return { earned: guarded * 250, stash, shieldTo: null, evidence: lines, summary: `${guarded} ${guarded === 1 ? 'person was' : 'people were'} guarded.` };
    },
    pub(st, ctx) {
      const out = { teams: st.teams, phase: st.phase, picked: ctx.players.filter(p => this.complete(st, ctx, p.id)).map(p => p.id) };
      if (st.phase !== 'pick') out.counts = this.counts(st, ctx);
      if (st.phase === 'raids') out.raids = this.raidList(st, ctx);
      return out;
    },
    me(st, ctx, id) { return { team: teamOf(st, id), options: this.others(st, id), guard: st.guards[id] || null, raid: st.raids[id] || null, phase: st.phase, traitor: isTraitor(ctx, id) }; },
  },
};

// ---------------------------------------------------------------- secret tasks, like the board game's assignment cards
// everyone gets one each day, so reading your phone gives nothing away
const TASKS = {
  faithful: [
    { id: 'voteOut', text: () => 'Vote for whoever ends up banished today.', reward: 500 },
    { id: 'noVotes', text: () => 'Get through the Round Table with NO votes against you.', reward: 500 },
    { id: 'oneVote', text: n => `Make sure ${n} gets at least one vote.`, reward: 500, needs: 'any' },
  ],
  traitor: [
    { id: 'twoVotes', text: n => `Get ${n} at least 2 votes at the Round Table.`, reward: 1000, needs: 'faithful' },
    { id: 'sameAs', text: n => `Vote for the same person as ${n}.`, reward: 1000, needs: 'any' },
    { id: 'faithfulOut', text: () => 'Get a Faithful banished today.', reward: 1500 },
    { id: 'noVotes', text: () => 'Get through the Round Table with NO votes against you.', reward: 1000 },
  ],
};

module.exports = { MISSIONS, TEAMS, TASKS };
