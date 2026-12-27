'use strict';
// Chippy Link: the maths. A 5x3 machine that pays "243 ways" (matching symbols on adjacent reels from the
// left), plus a hold & spin feature: land 6+ golden scallops and they lock with cash values; 3 respins,
// reset every time a new one lands; fill all 15 for the Grand.
// All amounts here are in "bets" (multiples of one spin's value). The game turns them into pence.

const SYMBOLS = {
  fish: { emoji: '🐟', name: 'Fish', pay: [0, 0, 0, 10, 25, 60] },
  pie: { emoji: '🥧', name: 'Pie', pay: [0, 0, 0, 8, 20, 45] },
  sausage: { emoji: '🌭', name: 'Battered sausage', pay: [0, 0, 0, 6, 15, 35] },
  chips: { emoji: '🍟', name: 'Chips', pay: [0, 0, 0, 4, 10, 22] },
  pint: { emoji: '🍺', name: 'Pint', pay: [0, 0, 0, 3, 8, 16] },
  egg: { emoji: '🥚', name: 'Pickled egg', pay: [0, 0, 0, 2, 5, 10] },
  salt: { emoji: '🧂', name: 'Salt', pay: [0, 0, 0, 2, 4, 8] },
  sauce: { emoji: '🥫', name: 'Curry sauce', pay: [0, 0, 0, 2, 4, 8] },
  wild: { emoji: '🔥', name: 'Fryer wild', wild: true },
  scallop: { emoji: '🥔', name: 'Golden scallop', bonus: true },
};
// how often each symbol lands in any one spot (reels 1 and 5 have no wilds)
const WEIGHTS = { fish: 5, pie: 6, sausage: 7, chips: 9, pint: 10, egg: 12, salt: 12, sauce: 12, wild: 3, scallop: 13.2 };
const WAYS_DIVISOR = 7.6; // ways pay = pay x number of ways / this

// golden scallop values in bets, and the jackpot labels
const SCALLOP_VALUES = [[1, 34], [2, 26], [3, 15], [5, 10], [8, 5], [10, 3], [15, 1.5], ['MINI', 1.6], ['MINOR', 0.35], ['MAJOR', 0.08]];
const RESPIN_CHANCE = 0.045; // each empty spot during hold & spin

function pickWeighted(list) {
  const tot = list.reduce((a, [, w]) => a + w, 0); let r = Math.random() * tot;
  for (const [v, w] of list) { if ((r -= w) < 0) return v; }
  return list[list.length - 1][0];
}
function scallopValue() { return pickWeighted(SCALLOP_VALUES); }
function randomCell(reel) {
  const list = Object.entries(WEIGHTS).filter(([s]) => !(s === 'wild' && (reel === 0 || reel === 4)));
  const s = pickWeighted(list);
  return s === 'scallop' ? { s, v: scallopValue() } : { s };
}
// grid[reel][row]
function spinGrid() { return Array.from({ length: 5 }, (_, r) => Array.from({ length: 3 }, () => randomCell(r))); }

// 243-ways wins: for each paying symbol, count matches (or wilds) on adjacent reels from the left
function waysWins(grid) {
  const wins = []; let total = 0;
  for (const [s, def] of Object.entries(SYMBOLS)) {
    if (!def.pay) continue;
    let ways = 1, len = 0; const cells = [];
    for (let r = 0; r < 5; r++) {
      const hits = grid[r].map((c, row) => (c.s === s || c.s === 'wild') ? row : -1).filter(x => x >= 0);
      if (!hits.length) break;
      ways *= hits.length; len++; hits.forEach(row => cells.push([r, row]));
    }
    if (len >= 3) { const amt = def.pay[len] * ways / WAYS_DIVISOR; wins.push({ s, len, ways, amt, cells }); total += amt; }
  }
  return { wins, total };
}
const countScallops = grid => grid.flat().filter(c => c.s === 'scallop').length;

module.exports = { SYMBOLS, WEIGHTS, SCALLOP_VALUES, RESPIN_CHANCE, spinGrid, waysWins, countScallops, scallopValue, pickWeighted };
