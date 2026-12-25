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
  // brutal UK banter for grown-ups. {name} gets swapped for the player being roasted.
  const QUIPS = {
    allRight: ['Everyone got it. Even you lot. Christ, it must have been easy.', 'Full marks all round. Who\'s been cheating on their phone under the table?', 'All correct. Don\'t get cocky, you\'re still a bunch of muppets.',
      'A clean sweep. First time tonight you\'ve looked like functioning adults.', 'Everyone knew that. Let\'s not throw a bloody parade.', 'Even the dog would have got that one, and he licks his own arse.'],
    noneRight: ['Not one of you. Not ONE. What a shower of shite.', 'Zero. Nil. Nada. I\'ve met smarter traffic cones.', 'Nobody? You\'re all allowed to vote, you know. Terrifying.', 'That went down like a fart in a lift.',
      'An absolute car crash. I\'d be embarrassed, but you clearly aren\'t.', 'I\'ve had more sense out of a Christmas cracker joke.', 'Not a single brain cell between the lot of you. Impressive, in a way.', 'Total wipeout. Your teachers would be crying into their sherry.'],
    oneRight: ['Only {name} got it. The rest of you should be ashamed. Genuinely.', '{name} stands alone. Smug little sod.', 'Just {name}. Everyone else, have a long hard look at yourselves.',
      '{name} is the only one with a working brain cell. Don\'t let it go to your head.', 'Well done {name}. Nobody likes a clever clogs, mind.', 'Look at {name}, swanning about like they\'re on University Challenge.'],
    oneWrong: ['Everyone got that except {name}. Oh dear. Oh dear, oh dear.', '{name}, love, were you dropped on your head as a baby?', 'Everyone knew that but {name}. Somebody check they\'re still breathing.', '{name} has gone rogue. Rogue and thick.',
      'How many sherries have you had, {name}? Be honest.', '{name}, that was embarrassing. For all of us.', 'The whole room got it. {name} got it wrong. Let that sink in, {name}.', '{name}, you absolute plank.'],
    someRight: ['Some of you know things. Some of you are just here for the buffet.', 'Half right, half clueless. Typical family.', 'Mixed bag, that. Like a tin of Roses after the good ones have gone.',
      'Some of you smashed it. The rest of you should be on the naughty step.', 'The clever ones are looking insufferably pleased with themselves.', 'Split down the middle: the bright ones and the ones who peaked at school.'],
    nobodyAnswered: ['Hello? Anyone? Have you all passed out?', 'Nobody answered. Too busy stuffing your faces with Quality Street?', 'Silence. Even the telly\'s embarrassed for you.', 'Did you all forget how phones work? Bloody hell.'],
    buzzWrong: ['Confident AND wrong. Stunning combo.', 'Buzzer first, brain never.', 'All buzzer, no brain, you pillock.', 'That buzz was full of hope and absolutely nothing else.', 'Put the buzzer down and step away, you liability.'],
    buzzRight: ['{name} was on that like a seagull on a chip.', 'Lightning fingers from {name}. Been practising on something, have we?', '{name} buzzed in like their life depended on it. Calm down.', 'Fast AND right, {name}. Annoying, isn\'t it, everyone?'],
    streak: ['{name} is on fire. Somebody throw a sprout at them.', '{name} can\'t stop getting them right. Check their sleeves for notes.', '{name} is on a roll. Insufferable. Absolutely insufferable.', '{name} is showing off now. Nobody asked, {name}.'],
    boom: ['BOOM! {name}, you absolute muppet.', '{name} has been blown to bits. Nobody cried.', 'KABOOM! {name} is wearing that one. Right in the face.', 'And {name} goes up in smoke. Best thing that\'s happened all night.',
      '{name} couldn\'t pass a bomb if their life depended on it. Which it did.', 'Rest in pieces, {name}.', '{name}, you had one job. ONE.'],
    scoresLeader: ['{name} is out in front. Somebody knock them down a peg, please.', 'Look at {name}, smug as a cat that\'s had the cream AND the turkey.', '{name} is leading. Don\'t worry, they\'ll bottle it.', 'All hail {name}. For now. Enjoy it while it lasts, you smug git.'],
    scoresLast: ['{name}, propping up the table. Bless your cotton socks.', 'Rock bottom: {name}. Not your night, is it? Not your year, by the look of it.', '{name}, you\'re playing like you\'re three bottles in. Are you three bottles in?',
      '{name} is in last place. Somebody has to be, and it was always going to be you.', '{name}, are you even trying, or is this some sort of protest?', 'Last: {name}. A proper turkey, and not the kind we eat.'],
    winner: ['{name} wins. God help us, they\'ll be going on about this until next Christmas.', 'Champion: {name}. Unbearable from now until Boxing Day. Possibly forever.', '{name} takes the crown. Someone get them a paper hat and a reality check.'],
    loser: ['And dead last, {name}. Wooden spoon, and you\'re on washing-up duty.', '{name} came last. Absolutely nobody is surprised.', 'Commiserations, {name}. Actually, no. That was shocking.', '{name}, last place. We still love you. Mostly. Some of us.'],
    lobby: ['Grab your phone, scan the code, try not to make a tit of yourself.', 'Winner gets bragging rights. Loser gets the washing up and our pity.', 'Pick a silly buzzer. It\'s the law.', 'Get your phones out. Yes, you at the back.'],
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
