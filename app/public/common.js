// Shared helpers for TV and phone pages
window.QS = (function () {
  // Answer buttons: the four Buzz! controller colours, top to bottom
  const ANSWER_COLOURS = [
    { id: 'blue', hex: '#1f6bff', dark: '#0c3aa8', light: '#8db4ff', name: 'Blue' },
    { id: 'orange', hex: '#ff8a00', dark: '#b35400', light: '#ffc27a', name: 'Orange' },
    { id: 'green', hex: '#1fc45c', dark: '#0b7a33', light: '#8cf0b0', name: 'Green' },
    { id: 'yellow', hex: '#ffd21f', dark: '#b08a00', light: '#fff09a', name: 'Yellow' },
  ];

  // Cheeky host lines (Jackbox-style commentary)
  // cheeky UK banter for grown-ups. {name} gets swapped for the player being mocked.
  const QUIPS = {
    allRight: ['Everyone got it! Too easy. I\'ll be having words with the question writer.', 'A clean sweep! Who\'s been on Google under the table?', 'All correct. Suspicious. Very suspicious. Phones in the middle, please.',
      'Look at you lot. Absolute brainboxes. Mastermind, eat your heart out.', 'Full marks all round. Don\'t get used to it.', 'Even the dog would\'ve got that one.'],
    noneRight: ['Not ONE of you. I\'m genuinely impressed.', 'Nobody? Not a single person? Bloody hell.', 'Zero correct answers. Let\'s pretend that didn\'t happen.', 'A total wipeout. Beautiful.',
      'Not one of you knew that. And you\'re all allowed to vote.', 'Shambles. Absolute shambles. I\'ve seen sharper spoons.', 'I\'ve had more sense out of a Christmas cracker joke.', 'That went down like a fart in a lift.'],
    oneRight: ['Only {name} got it! Take a bow, you swot.', '{name} stands alone. Smug face activated.', 'Just {name}. Everyone else, have a long hard think about your life choices.',
      '{name} is the only one with a working brain cell tonight.', 'Well done {name}. Nobody likes a show-off, mind.', 'Look at {name}, walking round like they\'re on University Challenge.'],
    oneWrong: ['Everyone got that apart from {name}. Awkward.', 'Oh {name}. Oh no. Oh {name}, love.', '{name}, the rest of the room is judging you right now.', 'Everyone knew that except {name}. Somebody check on them.',
      '{name} has gone rogue. And wrong.', 'Has someone had one too many sherries, {name}?', '{name}, were you even listening?'],
    someRight: ['Some of you know things. Some of you… don\'t.', 'A split decision! Tension!', 'Half right, half wrong, fully entertaining.', 'Mixed bag, that. Like a tin of Roses with all the good ones gone.',
      'Some of you smashed it. Some of you need a sit down.', 'The clever ones are looking very pleased with themselves.'],
    nobodyAnswered: ['Hello? Is this thing on?', 'Did everyone fall asleep? It\'s the turkey, isn\'t it.', 'Nobody answered. Too busy with the Quality Street?', 'Silence. Even the telly\'s embarrassed for you.'],
    buzzWrong: ['Ooh, confident AND wrong. The best combo.', 'Buzzer first, brain second. Classic.', 'That buzz was full of hope. And nothing else.', 'All buzzer, no brain.', 'Put the buzzer down and step away, you pillock.'],
    buzzRight: ['Lightning fingers from {name}!', '{name} was on that like a shot!', 'Nobody buzzes faster than {name}. Apparently.', '{name} was on it quicker than a seagull on a chip.', 'Speedy {name}! Been practising on the remote, have we?'],
    streak: ['{name} is on fire! Someone throw a sprout at them.', '{name} is on a roll. Insufferable, isn\'t it?', '{name} can\'t stop getting them right. Check their sleeves.'],
    boom: ['KABOOM! {name} is wearing that one.', '{name} held on just a bit too long…', 'Bomb disposal is not {name}\'s calling.', 'BOOM! {name}, you absolute muppet.', '{name} has been blown to smithereens. Nobody cried.',
      'And {name} goes up in smoke. Lovely stuff.', '{name} couldn\'t pass a bomb if their life depended on it. Which it did.'],
    scoresLeader: ['{name} is out in front. Somebody knock them down a peg.', 'Look at {name}, smug as a cat with the cream.', '{name} is leading. Don\'t worry, it won\'t last.', 'All hail {name}. For now.'],
    scoresLast: ['{name}, propping up the table there. Bless.', 'At the bottom we have {name}. Not your night, is it?', '{name}, you\'re playing like you\'ve had a few. Have you had a few?',
      '{name} is in last place. Still, someone has to be.', 'Rock bottom: {name}. It can only get better. Probably.', '{name}, are you even trying, or is this a protest?'],
    winner: ['{name} wins! Brace yourselves, they\'ll be bringing this up until next Christmas.', 'Champion: {name}. Unbearable from now until Boxing Day.', '{name} takes the crown! Someone get them a paper hat.'],
    loser: ['And in last place, {name}. Wooden spoon for you, love.', '{name} came last. You\'re on washing up.', 'Commiserations {name}. There\'s always next year. Probably.', '{name}, last. We still love you. Mostly.'],
    lobby: ['Grab your phone, scan the code, try not to embarrass yourself.', 'Warm up those thumbs. Winner gets bragging rights until next Christmas.', 'Pick a silly buzzer. It\'s the law.', 'Loser does the washing up. Them\'s the rules.'],
  };
  function quip(kind, name) {
    const list = QUIPS[kind] || [''];
    return list[Math.floor(Math.random() * list.length)].replace('{name}', name || 'someone');
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function colourHex(state, id) {
    const c = (state.colours || []).find(c => c.id === id);
    return c ? c.hex : '#888';
  }

  function connect(role, onMessage, onStatus) {
    let ws, retry = 0;
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    function open() {
      ws = new WebSocket(`${proto}://${location.host}/ws?role=${role}`);
      ws.onopen = () => { retry = 0; onStatus && onStatus(true); };
      ws.onmessage = e => { try { onMessage(JSON.parse(e.data)); } catch (err) { console.error(err); } };
      ws.onclose = () => {
        onStatus && onStatus(false);
        setTimeout(open, Math.min(4000, 400 + retry++ * 600));
      };
      ws.onerror = () => { try { ws.close(); } catch (e) {} };
    }
    open();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && ws.readyState > 1) open();
    });
    return {
      send(obj) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); },
    };
  }

  function fmt(n) { return (n < 0 ? '−' : '') + Math.abs(n).toLocaleString('en-GB'); }

  return { ANSWER_COLOURS, QUIPS, quip, esc, colourHex, connect, fmt };
})();
