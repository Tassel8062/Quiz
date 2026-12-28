'use strict';
const { Clock } = require('./clock');
// Blackjack ("Pontoon Palace"): everyone against a computer dealer, casino style. The host is the bank: everyone
// buys in for chips, and at the end the host pays each player back whatever chips they've got left (so the
// bank wins or loses the difference, with the usual small house edge).
// Rules: 6-deck shoe, dealer stands on all 17s, blackjack pays 3:2, double on any first two cards, one split
// (split aces get one card each), dealer peeks for blackjack. Everyone plays their hand at the same time on
// their phone, then the dealer plays. Money is whole pence and always balances: chips + bets = buy-ins + bank net.
const fs = require('fs');
const path = require('path');

const SCALE = Number(process.env.TIME_SCALE || 1);
const T = { bet: 25000, lead: 2500, deal: 420, peek: 1400, turn: 30000, dealerCard: 1000, dealerStart: 1200, result: 5500, shuffle: 2200 };
if (SCALE !== 1) for (const k of Object.keys(T)) T[k] = Math.round(T[k] * SCALE);

const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUITS = ['♠', '♥', '♦', '♣'];
const DECKS = 6;
const val = r => r === 'A' ? 11 : ['K', 'Q', 'J', '10'].includes(r) ? 10 : Number(r);

function score(cards) {
  let t = 0, aces = 0;
  for (const c of cards) { if (c.back) continue; t += val(c.r); if (c.r === 'A') aces++; }
  while (t > 21 && aces) { t -= 10; aces--; }
  return { total: t, soft: aces > 0 && t <= 21 };
}
const isBJ = cards => cards.length === 2 && score(cards).total === 21;

class BlackjackGame {
  constructor({ registry, onChange, dataDir, clock, funds, rollover }) {
    this.clock = clock || new Clock();
    // the dealer's rollover: whatever the dealer wins on a hand goes in, and the next hand's winners scoop it
    // (kept by the hub for the whole night, so it carries over to the next game of blackjack)
    let mem = 0;
    this.roll = rollover || { get: () => mem, set: v => { mem = v; } };
    this.funds = funds || (() => null); // tonight's pit: what a player can still stake (null = no pit)
    this.registry = registry;
    this.onChange = onChange;
    this.file = path.join(dataDir || path.join(__dirname, 'data'), 'blackjack-ledger.json');
    this.settings = { buyIn: 1000, minBet: 50, hands: 10 }; // pretend chips: tonight's table is by points
    this.timer = null;
    this.last = this.loadLast();
    this.shoe = []; this.shoeSize = DECKS * 52;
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
  clearTimers() { this.clock.clearTimeout(this.timer); this.timer = null; }
  schedule(ms, fn) { this.clock.clearTimeout(this.timer); this.timer = this.clock.setTimeout(() => { this.timer = null; fn(); }, ms); }
  setDeadline(ms) { this.deadline = ms ? this.now() + ms : null; this.deadlineTotal = ms || null; }

  resetToLobby() {
    this.clearTimers();
    this.phase = 'lobby';
    this.bank = new Map(); // id -> { id, name, avatar, colour, paid, stack, bet, hands: [], ready, sitOut, won, lost, bjs, best }
    this.dealer = [];
    this.handNum = 0; this.dealId = 0; this.reveal = false; this.msg = null; this.endReason = null;
    this.setDeadline(null);
  }

  // ---------- the shoe ----------
  newShoe() {
    const s = [];
    for (let d = 0; d < DECKS; d++) for (const r of RANKS) for (const su of SUITS) s.push({ r, s: su });
    for (let i = s.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [s[i], s[j]] = [s[j], s[i]]; }
    this.shoe = s; this.shoeSize = s.length; this.shuffled = true;
  }
  draw() { if (!this.shoe.length) this.newShoe(); return this.shoe.pop(); }

  // ---------- accounts ----------
  account(p) {
    let a = this.bank.get(p.id);
    if (!a) {
      const amt = this.settings.buyIn;
      if (amt < this.settings.minBet) return null; // not enough left in the pit for the smallest bet
      a = { id: p.id, name: p.name, avatar: p.avatar, colour: p.colour, paid: amt, stack: amt, bet: 0, hands: [], ready: false, sitOut: false, won: 0, lost: 0, bjs: 0, best: 0, last: null };
      this.bank.set(p.id, a);
    }
    a.name = p.name; a.avatar = p.avatar; a.colour = p.colour;
    return a;
  }
  buyInNewcomers() { for (const p of this.humans()) if (!this.bank.has(p.id)) this.account(p); }
  results() {
    if (!this.sessionId) return null;
    const rows = [...this.bank.values()].map(a => ({ id: a.id, name: a.name, avatar: a.avatar, colour: a.colour,
      score: a.stack + a.hands.reduce((s, h) => s + (h.settled ? 0 : h.bet), 0) - a.paid }));
    return { sid: this.sessionId, final: this.phase === 'gameOver' && this.handNum > 0, rows };
  }
  money() {
    // chips in front of you plus anything on the table count as yours until the hand's settled
    return [...this.bank.values()].map(a => ({ id: a.id, name: a.name, avatar: a.avatar, colour: a.colour, paid: a.paid,
      back: a.stack + a.hands.reduce((s, h) => s + (h.settled ? 0 : h.bet), 0) }));
  }
  save(final) {
    const data = { at: new Date().toISOString(), finished: !!final, accounts: [...this.bank.values()].map(a => ({ name: a.name, avatar: a.avatar, paid: a.paid, stack: a.stack })) };
    try { fs.writeFileSync(this.file + '.tmp', JSON.stringify(data, null, 2)); fs.renameSync(this.file + '.tmp', this.file); } catch (e) { console.error('Could not save blackjack ledger:', e.message); }
    this.last = data;
  }
  loadLast() { try { return JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { return null; } }

  // ---------- the game ----------
  start(who, s) {
    if (!this.allowed(who) || this.phase !== 'lobby' || !this.humans().length) return;
    const pick = (v, ok, d) => ok.includes(Number(v)) ? Number(v) : d;
    this.settings = { buyIn: 1000, minBet: 50, hands: pick(s.hands, [10, 12, 15, 20], this.settings.hands) };
    this.resetToLobby();
    this.sessionId = 'S' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); // for the night's running money total
    this.buyInNewcomers();
    this.newShoe();
    this.save(false);
    this.openBetting();
  }

  canPlay(a) { return a.stack >= this.settings.minBet && !!this.player(a.id); }

  openBetting() {
    this.clearTimers();
    this.buyInNewcomers();
    const live = [...this.bank.values()].filter(a => this.canPlay(a));
    if (!live.length) return this.gameOver('broke');
    if (this.handNum >= this.settings.hands) return this.gameOver('hands');
    // reshuffle at the cut card (about three-quarters of the way through)
    if (this.shoe.length < this.shoeSize * 0.25) { this.newShoe(); this.phase = 'shuffle'; this.msg = 'Shuffling the shoe…'; this.changed(); return this.schedule(T.shuffle, () => this.openBetting()); }
    this.shuffled = false;
    this.handNum++;
    this.phase = 'betting';
    this.dealer = []; this.reveal = false; this.msg = null;
    for (const a of this.bank.values()) {
      a.hands = []; a.ready = false; a.last = null; a.rollo = 0;
      // same bet as last time by default (if you can still afford it)
      a.bet = a.sitOut || !this.canPlay(a) ? 0 : Math.min(a.stack, Math.max(this.settings.minBet, a.lastBet || this.settings.minBet));
      if (a.bet > a.stack) a.bet = 0;
    }
    this.setDeadline(T.bet);
    this.schedule(T.bet, () => this.deal());
    this.changed();
  }

  // a bet comes in from a phone: amount in pence (0 = sit this hand out); ready = "deal me in"
  placeBet(id, amount, ready) {
    if (this.phase !== 'betting') return;
    const p = this.player(id); if (!p || p.bot) return;
    const a = this.account(p); if (!a) return;
    amount = Math.max(0, Math.round(Number(amount) || 0));
    if (amount && (amount < this.settings.minBet || amount > a.stack)) return;
    a.bet = amount; a.sitOut = !amount; a.ready = !!ready || !amount;
    this.checkAllIn();
    this.changed();
  }
  checkAllIn() {
    const live = [...this.bank.values()].filter(a => this.player(a.id) && this.player(a.id).connected && this.canPlay(a));
    if (live.length && live.every(a => a.ready) && this.deadline - this.now() > T.lead) { this.setDeadline(T.lead); this.schedule(T.lead, () => this.deal()); }
  }
  dealNow(who) { if (this.allowed(who) && this.phase === 'betting') this.deal(); }

  seated() { return [...this.bank.values()].filter(a => a.hands.length); }

  deal() {
    this.clearTimers();
    const players = [...this.bank.values()].filter(a => a.bet > 0 && a.bet <= a.stack && this.player(a.id));
    if (!players.length) { this.msg = 'Nobody bet. Next hand…'; this.phase = 'result'; this.setDeadline(null); this.changed(); return this.schedule(T.result / 2, () => this.openBetting()); }
    for (const a of players) { a.stack -= a.bet; a.lastBet = a.bet; a.hands = [{ cards: [], bet: a.bet, done: false, doubled: false, split: false, settled: false }]; }
    this.dealer = [];
    // two rounds: a card each, the dealer's up card, a card each, the dealer's hole card
    for (let r = 0; r < 2; r++) { for (const a of players) a.hands[0].cards.push(this.draw()); this.dealer.push(this.draw()); }
    this.dealId++;
    this.phase = 'dealing'; this.reveal = false; this.msg = null; this.setDeadline(null);
    for (const a of players) { const h = a.hands[0]; if (isBJ(h.cards)) { h.done = true; h.bj = true; } }
    this.changed();
    const dealMs = (players.length + 1) * 2 * T.deal + 600;
    // the dealer peeks when showing an ace or a ten
    const up = this.dealer[0];
    if (val(up.r) >= 10) {
      this.schedule(dealMs, () => {
        this.msg = 'The dealer checks for blackjack…'; this.changed();
        this.schedule(T.peek, () => { if (isBJ(this.dealer)) { this.reveal = true; this.msg = 'Dealer has blackjack!'; this.settle(); } else { this.msg = 'No blackjack. Play on!'; this.playersTurn(); } });
      });
    } else this.schedule(dealMs, () => this.playersTurn());
  }

  playersTurn() {
    this.clearTimers();
    if (this.seated().every(a => a.hands.every(h => h.done))) return this.dealerTurn();
    this.phase = 'playing';
    this.setDeadline(T.turn);
    this.schedule(T.turn, () => { for (const a of this.seated()) for (const h of a.hands) h.done = true; this.dealerTurn(); });
    this.changed();
  }
  curHand(a) { return a.hands.find(h => !h.done); }

  // hit / stand / double / split from a phone
  act(id, what) {
    if (this.phase !== 'playing') return;
    const a = this.bank.get(id); if (!a) return;
    const h = this.curHand(a); if (!h) return;
    const s = () => score(h.cards).total;
    if (what === 'hit') {
      h.cards.push(this.draw());
      if (s() >= 21) h.done = true;
      if (s() > 21) h.bust = true;
    } else if (what === 'stand') h.done = true;
    else if (what === 'double') {
      if (h.cards.length !== 2 || a.stack < h.bet) return;
      a.stack -= h.bet; h.bet *= 2; h.doubled = true;
      h.cards.push(this.draw()); h.done = true; if (s() > 21) h.bust = true;
    } else if (what === 'split') {
      if (!this.canSplit(a, h)) return;
      a.stack -= h.bet;
      const c2 = h.cards.pop(), aces = h.cards[0].r === 'A';
      const h2 = { cards: [c2], bet: h.bet, done: false, doubled: false, split: true, settled: false };
      h.split = true;
      h.cards.push(this.draw()); h2.cards.push(this.draw());
      a.hands.splice(a.hands.indexOf(h) + 1, 0, h2);
      for (const x of [h, h2]) { if (aces || score(x.cards).total === 21) x.done = true; }
    } else return;
    this.changed();
    if (this.seated().every(x => x.hands.every(y => y.done))) { this.clearTimers(); this.schedule(700, () => this.dealerTurn()); }
  }
  canSplit(a, h) { return a.hands.length === 1 && h.cards.length === 2 && val(h.cards[0].r) === val(h.cards[1].r) && a.stack >= h.bet; }

  dealerTurn() {
    this.clearTimers();
    this.phase = 'dealer'; this.reveal = true; this.setDeadline(null);
    // no need to draw if everyone's bust (or had blackjack)
    const live = this.seated().some(a => a.hands.some(h => !h.bust && !h.bj));
    this.msg = null;
    this.changed();
    const step = () => {
      const sc = score(this.dealer);
      if (live && sc.total < 17) { this.dealer.push(this.draw()); this.changed(); return this.schedule(T.dealerCard, step); }
      this.schedule(T.dealerCard * .6, () => this.settle());
    };
    this.schedule(T.dealerStart, step);
  }

  settle() {
    this.clearTimers();
    const d = score(this.dealer).total, dBJ = isBJ(this.dealer), dBust = d > 21;
    for (const a of this.seated()) {
      let net = 0;
      for (const h of a.hands) {
        if (h.settled) continue;
        const t = score(h.cards).total, bj = h.bj && !h.split;
        let pay = 0;
        if (h.bust) { h.result = 'bust'; }
        else if (bj && !dBJ) { pay = h.bet + Math.floor(h.bet * 1.5); h.result = 'blackjack'; a.bjs++; }
        else if (dBJ && !bj) { h.result = 'lose'; }
        else if (bj && dBJ) { pay = h.bet; h.result = 'push'; }
        else if (dBust || t > d) { pay = h.bet * 2; h.result = 'win'; }
        else if (t === d) { pay = h.bet; h.result = 'push'; }
        else h.result = 'lose';
        a.stack += pay; net += pay - h.bet; h.settled = true; h.net = pay - h.bet;
      }
      a.last = net;
      if (net > 0) { a.won += net; a.best = Math.max(a.best, net); } else a.lost -= net;
    }
    this.payRollover();
    this.phase = 'result';
    this.msg = dBJ ? 'Dealer blackjack' : dBust ? `Dealer bust with ${d}!` : `Dealer stands on ${d}`;
    this.save(false);
    this.changed();
    this.schedule(T.result, () => this.openBetting());
  }

  // the dealer never keeps a penny: what was in the rollover goes to this hand's winners (shared, any odd pence to
  // the biggest winner), then the dealer's take on this hand goes in for the next winner
  payRollover() {
    const seats = this.seated(), take = -seats.reduce((s, a) => s + (a.last || 0), 0);
    const pot = this.roll.get() || 0, winners = seats.filter(a => a.last > 0).sort((x, y) => y.last - x.last);
    this.rollWin = null; this.rollAdded = 0;
    for (const a of seats) a.rollo = 0;
    if (pot > 0 && winners.length) {
      const each = Math.floor(pot / winners.length);
      winners.forEach((a, i) => { const share = each + (i === 0 ? pot - each * winners.length : 0); a.stack += share; a.rollo = share; a.won += share; });
      this.rollWin = { amount: pot, ids: winners.map(a => a.id) };
      this.roll.set(0);
    }
    if (take > 0) { this.roll.set((this.roll.get() || 0) + take); this.rollAdded = take; }
  }

  gameOver(reason) {
    this.clearTimers();
    // a hand in play when the game's ended: everyone gets their bets back
    for (const a of this.bank.values()) {
      for (const h of a.hands) if (!h.settled) { a.stack += h.bet; h.settled = true; }
      if (this.phase === 'betting') a.bet = 0;
    }
    this.phase = 'gameOver'; this.endReason = reason; this.setDeadline(null);
    this.save(true);
    this.changed();
  }
  endGame(who) { if (this.allowed(who) && !['lobby', 'gameOver'].includes(this.phase)) this.gameOver('host'); }
  playAgain(who) { if (this.allowed(who) && this.phase === 'gameOver') { this.resetToLobby(); this.changed(); } }
  setConnected(id, v) { const p = this.player(id); if (p) p.connected = v; if (v === false && this.phase === 'betting') this.checkAllIn(); this.changed(); }
  onGone() {}

  view(forId) {
    const hide = !this.reveal && this.dealer.length >= 2;
    const dealer = this.dealer.map((c, i) => (hide && i === 1 ? { back: true } : c));
    const ds = score(dealer);
    const seat = a => ({
      id: a.id, name: a.name, avatar: a.avatar, colour: a.colour, stack: a.stack, paid: a.paid, bet: a.bet, ready: a.ready, sitOut: a.sitOut, last: a.last,
      won: a.won, lost: a.lost, bjs: a.bjs, best: a.best, rollo: a.rollo || 0, present: !!this.player(a.id), broke: a.stack < this.settings.minBet && !a.hands.some(h => !h.settled),
      hands: a.hands.map(h => { const s = score(h.cards); return { cards: h.cards, bet: h.bet, done: h.done, doubled: h.doubled, split: h.split, bust: !!h.bust, bj: !!h.bj && !h.split, total: s.total, soft: s.soft, result: h.result || null, net: h.net == null ? null : h.net }; }),
    });
    const v = {
      game: 'blackjack', phase: this.phase, settings: this.settings, handNum: this.handNum, dealId: this.dealId, msg: this.msg, endReason: this.endReason,
      dealer: { cards: dealer, total: ds.total, soft: ds.soft, full: this.reveal ? score(this.dealer).total : null, bj: this.reveal && isBJ(this.dealer) },
      seats: [...this.bank.values()].map(seat), shoeLeft: this.shoe.length, shoeSize: this.shoeSize, shuffled: !!this.shuffled,
      remainingMs: this.deadline ? Math.max(0, this.deadline - this.now()) : null, totalMs: this.deadlineTotal,
      kitty: [...this.bank.values()].reduce((s, a) => s + a.paid, 0),
      rollover: this.roll.get() || 0, rollWin: this.phase === 'result' ? this.rollWin : null, rollAdded: this.phase === 'result' ? this.rollAdded : 0,
      last: this.phase === 'lobby' && this.last && !this.last.finished ? this.last : null,
      players: this.players.filter(p => !p.bot).map(p => ({ id: p.id, name: p.name, colour: p.colour, avatar: p.avatar, sound: p.sound, connected: p.connected, score: 0 })),
    };
    if (forId) {
      const a = this.bank.get(forId);
      if (a) {
        const h = this.phase === 'playing' ? this.curHand(a) : null;
        v.me = { ...seat(a), canAct: !!h, handIndex: h ? a.hands.indexOf(h) : -1,
          canDouble: !!h && h.cards.length === 2 && a.stack >= h.bet, canSplit: !!h && this.canSplit(a, h) };
      } else v.me = null;
    }
    return v;
  }
}

module.exports = { BlackjackGame, score, isBJ };
