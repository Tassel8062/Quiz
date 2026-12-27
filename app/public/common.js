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
  // ---- extra, nastier banter ----
  const MORE = {
    allRight: ['Everyone got it. Must have been a question for toddlers.', 'All correct. Don\'t worry, normal service of being useless resumes shortly.',
      'Full house. Even the one who still thinks the Earth is flat.', 'Everyone right. Quick, someone take a photo, it\'ll never happen again.',
      'All of you got that. I\'m genuinely shocked, and I\'ve seen your Facebook posts.', 'A clean sweep. Even the ones who left school with a swimming certificate.'],
    noneRight: ['Not a single one of you. Your teachers would be weeping into their pensions.', 'Nobody. I\'ve had more sense out of a bag of spuds.',
      'Wrong, wrong, wrong and wrong. Like your fashion choices.', 'Zero. I\'d call you all thick, but that\'s an insult to planks.',
      'Not one. Is there a gas leak in here? Somebody check the oven.', 'All wrong. Your combined brain cells are fighting for third place.',
      'Nobody got it. This family\'s gene pool needs a lifeguard.'],
    oneRight: ['Only {name}. Everyone else, put your phones down and go and read a book. Any book.', '{name} got it. The rest of you got nowt. Disgusting.',
      'Just {name}. The only one here whose brain isn\'t 90% gravy.', '{name} is the only one with a functioning brain cell. Pass it round, {name}.',
      '{name} alone. Teacher\'s pet. Nobody likes you, {name}.'],
    oneWrong: ['Everyone got that except {name}. You\'re the reason shampoo has instructions, {name}.', '{name}, that was a gimme. Were you licking the windows on the way here?',
      '{name} got it wrong. Somebody call the Guinness Book of Records.', 'All of you except {name}. {name}, love, is it the sherry or is it just you?',
      'Bless {name}. Thick as a Christmas pudding, and twice as stodgy.', '{name}, even the cat would have known that. And the cat licks itself in public.'],
    someRight: ['Some of you are bright. Some of you are why we can\'t have nice things.', 'A split decision. Half geniuses, half absolute weapons.',
      'Mixed results. Like Dad\'s barbecue: half cooked, half cremated.', 'A few right, a few clueless. Who let the clueless ones vote?',
      'Some got it. The rest are thinking really hard about crisps.'],
    nobodyAnswered: ['Nobody answered. Are you all asleep, or just hiding your ignorance?', 'No answers. I\'ve seen more action at a bowls club funeral.',
      'Silence. Somebody nudge Grandad, he\'s holding everyone up.'],
    buzzWrong: ['You buzzed in for THAT? Brave. Stupid, but brave.', 'Wrong. Speed is no use if your brain\'s still in the car park.',
      'Buzzed in, face-planted. Textbook.', 'That was so wrong it\'s gone round the other side and become art.', 'Confidently incorrect, like a drunk uncle at a wedding.'],
    buzzRight: ['{name} smashed it. Nobody likes a show-off, {name}.', '{name} got there first. Fastest fingers in the family. We won\'t ask why.',
      '{name} with the buzz! Someone check their phone for cheating.', '{name} nailed it. Insufferable for the rest of the night, then.'],
    streak: ['{name} is on a streak. Somebody hide their phone.', '{name} keeps getting them right. Probably the only thing they\'re good at.',
      '{name} again! Have you got Google up your sleeve?', '{name} is flying. Pride comes before a fall, {name}. And it\'s a long way down.'],
    boom: ['BOOM! {name} has been splattered all over the living room.', 'KABOOM! {name} is now part of the wallpaper.', 'That\'s {name} gone. Somebody fetch a mop.',
      '{name} held on like it was the last pig in blanket. Idiot.', 'BANG! {name}, that\'s what you get for being thick AND slow.',
      '{name} blew up. Honestly, an improvement.'],
    scoresLeader: ['{name} is winning. Somebody spike their eggnog.', '{name} at the top. Enjoy the view, it won\'t last.',
      '{name} is leading, and boy, are they going to be unbearable.', '{name} out in front. Cheating, almost certainly. We\'re watching you.'],
    scoresLast: ['{name} is bottom. A tragic tale of no talent whatsoever.', '{name}, dead last. Have you tried being cleverer?',
      '{name} is last. You\'re making the dog look like a genius.', '{name}, propping up the table like a soggy sprout.',
      '{name} at the bottom. Somebody get them a bib and a colouring book.'],
    winner: ['{name} wins! Expect to hear about this at every family do until you all die.', '{name} is the champion. The rest of you, hang your heads in shame.',
      '{name} wins. We\'ll be checking for hidden earpieces.', 'All hail {name}, the smuggest person in the room.'],
    loser: ['{name} came last. They\'ll say they let you win. They didn\'t. They\'re just thick.', '{name}, dead last. Hand in your Christmas cracker hat in shame.',
      '{name} came last. Somewhere, a village is missing its idiot.', '{name}, last place. Stick to the washing up, love.'],
    lobby: ['Scan the code. Even you can manage that. Probably.', 'Phones out. Whoever comes last is doing the dishes AND the bins.',
      'Pick a buzzer sound that annoys everyone. That\'s the spirit of Christmas.', 'Ready to humiliate your loved ones? Join the game.'],
    jokePick: ['{name} picked the joke answer. THE JOKE ANSWER. I\'ve got nothing more to say.', '{name}, that was the joke answer, you absolute plum.',
      '{name} went for the silly one. We put it there as a joke, {name}, not a lifeline.', 'Oh {name}. Oh no. You picked the comedy answer. The whole room saw that.',
      '{name} chose the joke answer. Somebody take their phone off them. And their shoelaces.', 'Of course {name} picked the daft one. Of course they did.'],
    jokePicks: ['More than one of you picked the joke answer. Genuinely worrying. Call a doctor.', 'Several of you went for the joke answer. This family is doomed.',
      'Multiple people chose the joke one. I\'m not angry, I\'m just disappointed.'],
    knockedOut: ['{name} has hit the floor! Off you pop, nobody will miss you.', 'Down goes {name}! Splat. Like a pudding off the table.',
      '{name} is OUT. Go and put the kettle on while the grown-ups finish.', '{name} has sunk without a trace. Like the Titanic, but less dignified.',
      'Bye bye, {name}! Don\'t let the door hit you on the way out.'],
    fcFirst: ['{name} got there first and shoots up! Look at them, smug on a stick.', '{name} rockets up. Showing off again.',
      'Fastest right answer from {name}. Up you go, you clever little sod.'],
  };
  Object.assign(MORE, {
    raceLobby: ['Get your money out. The bookies of this family are open for business.', 'Ten quid in. Whether you get any back depends on your horse sense. And you have none.',
      'Welcome to Derby Day. Dress code: whatever you fell asleep in.', 'Remember: when the fun stops, stop. It won\'t stop. It\'s Christmas.'],
    raceBetting: ['Place your bets! Pick with your head, not your heart. Or with your nan\'s birthday. Whatever.', 'The more people back a horse, the less it pays. Think about it. Or don\'t, it\'s you.',
      'Get your money down! The horses won\'t lose themselves.', 'Five stars means it\'s good. One star means it\'s basically a donkey in a wig.',
      'Who\'s going to back the outsider? Go on. Live a little. Lose a little.'],
    raceWinner: ['{name} is quids in! Somebody check their sleeves for a racing paper.', '{name} picked a winner. First time for everything.',
      'Look at {name}, swaggering about like they own a stable.', '{name} wins! Put the drinks on {name}\'s tab.'],
    raceOutsider: ['An outsider wins and {name} cashes in! Absolute scenes!', 'Nobody saw that coming. Except {name}, the jammy so-and-so.',
      '{name} backed the donkey and the donkey delivered. Unbelievable.'],
    raceLoser: ['{name} has just watched their money gallop off into the sunset.', 'Unlucky, {name}. Actually no, that was just a terrible pick.',
      '{name}, your horse is currently being turned into glue.', 'The money\'s gone, {name}. Wave it goodbye.'],
    raceRollover: ['Nobody backed {name}! {pot} rolls over. Next race just got juicy.', '{name} won and not one of you had a penny on it. {pot} in the rollover, you clowns.',
      'Rollover! {pot} up for grabs next race. Pick properly this time, for God\'s sake.', 'Not one of you fancied {name}. Northern intuition, everybody. {pot} rolls on.'],
    raceRefund: ['Nobody backed {name}, so everyone gets their stake back. Useless, the lot of you.', '{name} won and not one of you had a penny on it. Money back, you clowns.'],
    raceNoBets: ['Not one bet. Are you all skint, or just scared?', 'No bets on that race. Tighter than a turkey\'s backside, this family.'],
    raceSettle: ['{name} cleans up! {loser}, you might want to sit down.', '{name} is the big winner. {loser} is paying for the taxi home.',
      'Champagne for {name}. Tap water for {loser}.', '{name} takes the bookies to the cleaners. {loser}, there\'s always next Christmas.'],
  });
  Object.assign(MORE, {
    bingoLobby: ['Eyes down! Phones out, glasses on, teeth in.', 'Proper bingo, like the Mecca, but with less chain smoking.', 'Get your dabbing finger warmed up. No, not like that.',
      'Remember: shout too early and we will all laugh at you.'],
    bingoLine: ['{name} gets the line! Don\'t spend it all at once.', 'A line for {name}. Smug face activated.', 'Line! {name} is now unbearable. Thanks for that.',
      '{name} with the line. Somebody check their card, I don\'t trust them.'],
    bingoHouse: ['HOUSE! {name} cleans up! Drinks are on {name}.', 'Full house for {name}! The rest of you were close. Not really.', '{name} takes the house! Your nan would be proud. Jealous, but proud.',
      'House! {name} has peaked. It\'s all downhill from here.'],
  });
  Object.assign(MORE, { bjLobby: ['Welcome to Blackpool Blackjack. The house always wins. The house is your dad.', 'Twenty-one. Not your age, love, the cards.',
    'Hit me, they said. Not you, Gary. Put the fork down.', 'Card counting is banned. So is counting on Uncle Gary to pay you back.',
    'Stick or twist? Story of this family.', 'The dealer never gets drunk, never gets tired and never lends you a fiver.',
    'Remember: split aces and eights, never split up with the dealer.', 'Las Vegas has nothing on a Tuesday night in Lancashire.'] });
  Object.assign(MORE, { chippyLobby: ['Welcome to Chippy Link. Salt, vinegar and financial ruin.', 'Every spin\'s a gamble. Like the chippy\'s fish of the day.',
    'Six golden scallops and you\'re laughing. Five and you\'re crying into your curry sauce.', 'Remember: the house always wins. Except there is no house. Just your nan.'] });
  for (const k of Object.keys(MORE)) QUIPS[k] = (QUIPS[k] || []).concat(MORE[k]);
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
