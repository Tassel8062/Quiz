// Shared helpers for TV and phone pages
window.QS = (function () {
  // Answer tiles: Buzz! controller colours, Kahoot-style flat tiles with a shape each
  const SHAPES = {
    triangle: '<svg viewBox="0 0 32 32"><path d="M16 3 30 28H2z" fill="#fff"/></svg>',
    diamond: '<svg viewBox="0 0 32 32"><path d="M16 1 31 16 16 31 1 16z" fill="#fff"/></svg>',
    circle: '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="14" fill="#fff"/></svg>',
    square: '<svg viewBox="0 0 32 32"><rect x="3" y="3" width="26" height="26" rx="3" fill="#fff"/></svg>',
  };
  const ANSWER_COLOURS = [
    { id: 'blue', hex: '#1368ce', dark: '#0c4a96', name: 'Blue', shape: 'triangle' },
    { id: 'orange', hex: '#f0700f', dark: '#b04f05', name: 'Orange', shape: 'diamond' },
    { id: 'green', hex: '#26890c', dark: '#1a6106', name: 'Green', shape: 'circle' },
    { id: 'yellow', hex: '#d89e00', dark: '#9c7200', name: 'Yellow', shape: 'square' },
  ];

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

  return { ANSWER_COLOURS, SHAPES, esc, colourHex, connect, fmt };
})();
