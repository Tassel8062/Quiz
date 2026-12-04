'use strict';
// Computer players: names, faces and skill levels, shared by Quiz Showdown and The Traitors.
const BOT_PROFILES = [
  { name: 'Robo Rita', avatar: '🤖', skill: .78, label: 'brainy' },
  { name: 'Chip', avatar: '👾', skill: .62, label: 'decent' },
  { name: 'Sir Beeps', avatar: '🦾', skill: .5, label: 'average' },
  { name: 'Dot Matrix', avatar: '📟', skill: .7, label: 'sharp' },
  { name: 'Captain Byte', avatar: '🛸', skill: .42, label: 'clueless' },
  { name: 'Gizmo', avatar: '⚙️', skill: .55, label: 'average' },
];
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];

function makeBot(players, COLOURS, SOUNDS) {
  const used = new Set(players.map(p => p.name));
  const prof = BOT_PROFILES.find(b => !used.has(b.name)); if (!prof) return null;
  const takenC = new Set(players.map(p => p.colour));
  const col = (COLOURS.find(c => !takenC.has(c.id)) || COLOURS[0]).id;
  return { id: 'bot' + Math.random().toString(36).slice(2, 8), token: null, name: prof.name, avatar: prof.avatar, colour: col,
    sound: pick(SOUNDS), score: 0, connected: true, bot: true, skill: prof.skill, skillLabel: prof.label, streak: 0, joinedAt: Date.now() };
}

// answer a 4-option question: right with probability = skill
function answer(bot, correct) {
  if (Math.random() < bot.skill) return correct;
  const wrong = [0, 1, 2, 3].filter(i => i !== correct);
  return pick(wrong);
}

module.exports = { BOT_PROFILES, makeBot, answer, rand, pick };
