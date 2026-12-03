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
  const QUIPS = {
    allRight: ['Everyone got it! Too easy. I\'ll have a word with the question writer.', 'A clean sweep! Who\'s been revising?', 'All correct. Suspicious. Very suspicious.'],
    noneRight: ['Not ONE of you. I\'m genuinely impressed.', 'Nobody? Not a single person? Wow.', 'Zero correct answers. Let\'s pretend that didn\'t happen.', 'A total wipeout. Beautiful.'],
    oneRight: ['Only {name} got it! Take a bow.', '{name} stands alone. Smug face activated.', 'Just {name}. Everyone else, have a long hard think.'],
    someRight: ['Some of you know things. Some of you… don\'t.', 'A split decision! Tension!', 'Half right, half wrong, fully entertaining.'],
    nobodyAnswered: ['Hello? Is this thing on?', 'Did everyone fall asleep? It\'s the turkey, isn\'t it.'],
    buzzWrong: ['Ooh, confident AND wrong. The best combo.', 'Buzzer first, brain second. Classic.', 'That buzz was full of hope. And nothing else.'],
    buzzRight: ['Lightning fingers from {name}!', '{name} was on that like a shot!', 'Nobody buzzes faster than {name}. Apparently.'],
    boom: ['KABOOM! {name} is wearing that one.', '{name} held on just a bit too long…', 'Bomb disposal is not {name}\'s calling.'],
    lobby: ['Grab your phone, scan the code, try not to embarrass yourself.', 'Warm up those thumbs. Winner gets bragging rights until next Christmas.', 'Pick a silly buzzer. It\'s the law.'],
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
