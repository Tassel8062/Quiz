'use strict';
// The hub: one set of players, a games menu, and the two games (Quiz Showdown + Who's Faking?).
const { Game, COLOURS, AVATARS, SOUNDS } = require('./game');
const { FakerGame, MIN_PLAYERS } = require('./faker');
const { TraitorsGame, MIN_PLAYERS: TRAITOR_MIN } = require('./traitors');

const GAMES = [
  { id: 'quiz', name: 'Quiz Showdown', emoji: '🎤', tagline: 'Buzz in, beat the bomb, win the crown', players: '1–8 players', bots: true },
  { id: 'traitors', name: 'The Traitors', emoji: '🗡️', tagline: 'Faithful or traitor? Trust no one at the round table', players: `${TRAITOR_MIN}–8 players`, bots: true },
  { id: 'faker', name: "Who's Faking?", emoji: '🕵️', tagline: 'One of you is faking it. Can you spot who?', players: `${MIN_PLAYERS}–8 players` },
];

class Hub {
  constructor({ getQuestions, prompts, onChange }) {
    this.registry = { list: [] };
    this.onChange = onChange;
    this.quiz = new Game({ getQuestions, onChange, registry: this.registry });
    this.faker = new FakerGame({ registry: this.registry, onChange, prompts });
    this.traitors = new TraitorsGame({ registry: this.registry, onChange, getQuestions });
    this.mode = 'menu';
    this.menuIndex = 0;
  }
  get players() { return this.registry.list; }
  get active() { return { quiz: this.quiz, faker: this.faker, traitors: this.traitors }[this.mode] || null; }
  get any() { return this.active || this.quiz; }
  host() { return this.players.find(p => p.connected && !p.bot) || this.players.find(p => !p.bot) || null; }
  removeBots() { if (this.players.some(p => p.bot)) this.registry.list = this.players.filter(p => !p.bot); }
  isHost(id) { const h = this.host(); return !!h && h.id === id; }
  allowed(who) { return who === 'tv' || this.isHost(who); }
  idle() { const a = this.active; return !a || a.phase === 'lobby' || a.phase === 'gameOver'; }

  join(m) { return this.quiz.join(m); }
  setConnected(id, v) { this.any.setConnected(id, v); }
  kick(by, id) { return this.any.kick(by, id); }
  leave(id) { this.any.leave(id); }
  updateProfile(id, m) { this.quiz.updateProfile(id, m); }

  pickGame(who, id) {
    if (!this.allowed(who) || !GAMES.some(g => g.id === id) || !this.idle()) return;
    if (!GAMES.find(g => g.id === id).bots) this.removeBots(); // Who's Faking? is humans only
    for (const p of this.players) p.score = 0;
    this.mode = id;
    this.menuIndex = GAMES.findIndex(g => g.id === id);
    this.active.resetToLobby();
    this.onChange();
  }
  toMenu(who) {
    if (!this.allowed(who)) return;
    if (this.active) { for (const p of this.players) p.score = 0; this.active.resetToLobby(); }
    this.mode = 'menu';
    this.onChange();
  }
  addBot(who) { if (this.active && this.active.addBot) this.active.addBot(who); }
  menuMove(who, dir) {
    if (who !== 'tv' || this.mode !== 'menu') return;
    this.menuIndex = (this.menuIndex + (dir > 0 ? 1 : -1) + GAMES.length) % GAMES.length;
    this.onChange();
  }

  // route a game message to whichever game is running
  start(who, settings) {
    if (this.mode === 'menu') { if (who === 'tv') this.pickGame('tv', GAMES[this.menuIndex].id); return; }
    this.active.start(who, settings || {});
  }

  view(forId, joinInfo) {
    const common = {
      colours: COLOURS, avatars: AVATARS, sounds: SOUNDS, games: GAMES, minPlayers: MIN_PLAYERS,
      hostId: this.host() ? this.host().id : null,
    };
    let v;
    if (this.mode === 'menu') {
      v = {
        game: 'menu', phase: 'menu', menuIndex: this.menuIndex,
        players: this.players.map(p => ({ bot: !!p.bot, id: p.id, name: p.name, colour: p.colour, avatar: p.avatar, sound: p.sound, score: p.score, connected: p.connected })),
      };
    } else if (this.mode === 'quiz') {
      v = { game: 'quiz', ...this.quiz.view(forId, null) };
    } else if (this.mode === 'traitors') {
      v = this.traitors.view(forId);
    } else {
      v = this.faker.view(forId);
    }
    v = { ...common, ...v, mode: this.mode, ...(joinInfo || {}) };
    if (forId) {
      v.youId = forId;
      v.isHost = this.isHost(forId);
      if (!this.players.some(p => p.id === forId)) v.kicked = true;
    }
    return v;
  }
}

module.exports = { Hub, GAMES };
