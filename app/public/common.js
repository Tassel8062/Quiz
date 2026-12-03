// Shared helpers for TV and phone pages
window.QS = (function () {
  const ANSWER_COLOURS = [
    { id: 'blue', hex: '#2f7bff', dark: '#163f8f', name: 'Blue' },
    { id: 'orange', hex: '#ff8a00', dark: '#8f4a00', name: 'Orange' },
    { id: 'green', hex: '#22c55e', dark: '#106b31', name: 'Green' },
    { id: 'yellow', hex: '#facc15', dark: '#8a6e05', name: 'Yellow' },
  ];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function colourHex(state, id) {
    const c = (state.colours || []).find(c => c.id === id);
    return c ? c.hex : '#888';
  }

  function connect(role, onMessage, onStatus) {
    let ws, retry = 0, closedByUs = false;
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    function open() {
      ws = new WebSocket(`${proto}://${location.host}/ws?role=${role}`);
      ws.onopen = () => { retry = 0; onStatus && onStatus(true); };
      ws.onmessage = e => { try { onMessage(JSON.parse(e.data)); } catch (err) { console.error(err); } };
      ws.onclose = () => {
        onStatus && onStatus(false);
        if (closedByUs) return;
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
      get socket() { return ws; },
    };
  }

  function fmt(n) { return (n < 0 ? '−' : '') + Math.abs(n).toLocaleString('en-GB'); }

  return { ANSWER_COLOURS, esc, colourHex, connect, fmt };
})();
