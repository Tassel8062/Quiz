'use strict';
// The hub: one set of players and the Quiz Showdown game.
const { Game, COLOURS, AVATARS, SOUNDS } = require('./game');

const GAMES = [
  { id: 'quiz', name: 'Quiz Showdown', emoji: '🎤', tagline: 'Buzz in, beat the bomb, win the crown', players: '1–8 players', bots: true },
];

class Hub {
  constructor({ getQuestions, onChange }) {
    this.registry = { list: [] };
    this.onChange = onChange;
    this.quiz = new Game({ getQuestions, onChange, registry: this.registry });
    this.mode = 'quiz';
    this.quiz.resetToLobby();
  }
  get players() { return this.registry.list; }
  get active() { return this.quiz; }
  host() { return this.players.find(p => p.connected && !p.bot) || this.players.find(p => !p.bot) || null; }
  isHost(id) { const h = this.host(); return !!h && h.id === id; }

  join(m) { return this.quiz.join(m); }
  setConnected(id, v) { this.quiz.setConnected(id, v); }
  kick(by, id) { return this.quiz.kick(by, id); }
  leave(id) { this.quiz.leave(id); }
  updateProfile(id, m) { this.quiz.updateProfile(id, m); }
  addBot(who) { this.quiz.addBot(who); }
  start(who, settings) { this.quiz.start(who, settings || {}); }

  view(forId, joinInfo) {
    let v = { colours: COLOURS, avatars: AVATARS, sounds: SOUNDS, games: GAMES, minPlayers: 1,
      hostId: this.host() ? this.host().id : null, game: 'quiz', ...this.quiz.view(forId, null), mode: 'quiz', ...(joinInfo || {}) };
    if (forId) {
      v.youId = forId;
      v.isHost = this.isHost(forId);
      if (!this.players.some(p => p.id === forId)) v.kicked = true;
    }
    return v;
  }
}

module.exports = { Hub, GAMES };
