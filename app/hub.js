'use strict';
// The hub: one set of players, shared by Quiz Showdown and Derby Day (horse racing).
const path = require('path');
const { Game, COLOURS, AVATARS, SOUNDS } = require('./game');
const { RacingGame } = require('./racing');
const { BingoGame } = require('./bingo');
const { ChippyGame } = require('./chippy');

const GAMES = [
  { id: 'quiz', name: 'Quiz Showdown', emoji: '🎤', tagline: 'Buzz in, beat the bomb, win the crown' },
  { id: 'racing', name: 'Derby Day', emoji: '🏇', tagline: 'Back a horse, share the pot, settle up at the end' },
  { id: 'bingo', name: 'Eyes Down Bingo', emoji: '🎱', tagline: 'Balls on the telly, dab your card, shout house' },
  { id: 'chippy', name: 'Chippy Link', emoji: '🍟', tagline: 'Hold & spin slots, taking turns on the big screen' },
];

class Hub {
  constructor({ getQuestions, onChange, dataDir }) {
    this.registry = { list: [] };
    this.onChange = onChange;
    this.quiz = new Game({ getQuestions, onChange, registry: this.registry });
    this.racing = new RacingGame({ registry: this.registry, onChange, dataDir: dataDir || path.join(__dirname, 'data') });
    this.chippy = new ChippyGame({ registry: this.registry, onChange, dataDir: dataDir || path.join(__dirname, 'data') });
    this.bingo = new BingoGame({ registry: this.registry, onChange, dataDir: dataDir || path.join(__dirname, 'data') });
    this.mode = 'quiz';
    this.quiz.resetToLobby();
  }
  get players() { return this.registry.list; }
  get active() { return { racing: this.racing, bingo: this.bingo, chippy: this.chippy }[this.mode] || this.quiz; }
  host() { return this.players.find(p => p.connected && !p.bot) || this.players.find(p => !p.bot) || null; }
  isHost(id) { const h = this.host(); return !!h && h.id === id; }
  allowed(who) { return who === 'tv' || this.isHost(who); }
  idle() { const a = this.active; return a.phase === 'lobby' || a.phase === 'gameOver'; }

  join(m) { return this.quiz.join(m); }
  setConnected(id, v) { this.quiz.setConnected(id, v); if (this.mode !== 'quiz') this.active.setConnected(id, v); }
  kick(by, id) { const p = this.quiz.kick(by, id); if (p) this.racing.onGone(p.id); return p; }
  leave(id) { this.quiz.leave(id); this.racing.onGone(id); }
  updateProfile(id, m) { this.quiz.updateProfile(id, m); }
  addBot(who) { if (this.mode === 'quiz') this.quiz.addBot(who); }
  start(who, settings) { this.active.start(who, settings || {}); }

  pickGame(who, id) {
    if (!this.allowed(who) || !GAMES.some(g => g.id === id) || id === this.mode || !this.idle()) return;
    this.active.resetToLobby();
    for (const p of this.players) p.score = 0;
    this.mode = id;
    this.active.resetToLobby();
    this.onChange();
  }

  // from the end-of-game screen back to the lobby (the remote's Back button)
  toLobby(who) {
    if (!this.allowed(who) || !['gameOver', 'settle'].includes(this.active.phase)) return;
    for (const p of this.players) p.score = 0;
    if (this.active.toLobby) return this.active.toLobby();
    this.active.resetToLobby();
    this.onChange();
  }

  view(forId, joinInfo) {
    const common = { colours: COLOURS, avatars: AVATARS, sounds: SOUNDS, games: GAMES, minPlayers: 1, hostId: this.host() ? this.host().id : null };
    const v = this.mode !== 'quiz'
      ? { ...common, ...this.active.view(forId), mode: this.mode, ...(joinInfo || {}) }
      : { ...common, game: 'quiz', ...this.quiz.view(forId, null), mode: 'quiz', ...(joinInfo || {}) };
    if (forId) {
      v.youId = forId;
      v.isHost = this.isHost(forId);
      if (!this.players.some(p => p.id === forId)) v.kicked = true;
    }
    return v;
  }
}

module.exports = { Hub, GAMES };
