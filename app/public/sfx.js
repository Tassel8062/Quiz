// Quiz Showdown sound: real CC0 recordings (see /sfx/CREDITS.txt).
window.SFX = (function () {
  let ac = null, master = null;
  let volume = 0.9;
  let pendingList = [];
  const buffers = {}, loading = {};

  function ctx() {
    if (!ac) {
      try {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        master = ac.createGain(); master.gain.value = volume;
        const comp = ac.createDynamicsCompressor();
        comp.threshold.value = -14; comp.ratio.value = 4;
        master.connect(comp).connect(ac.destination);
        const p = pendingList; pendingList = []; preload(p);
      } catch (e) { return null; }
    }
    if (ac.state === 'suspended' && !held) ac.resume();
    return ac;
  }
  let held = false; // the game's paused: everything goes quiet until it carries on
  const mediaLoops = new Set();
  function ready() { if (held) return null; const a = ctx(); return a && a.state === 'running' ? a : null; }
  function hold(on) {
    held = !!on;
    if (ac) { try { held ? ac.suspend() : ac.resume(); } catch (e) {} }
    for (const el of mediaLoops) { try { held ? el.pause() : el.play(); } catch (e) {} }
    if (held) stopGallop();
  }
  function impulse(a, secs, decay) {
    const len = Math.floor(a.sampleRate * secs), b = a.createBuffer(2, len, a.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
    return b;
  }

  // ---------- samples ----------
  function preload(names) {
    if (!names || !names.length) return;
    if (!ac) { pendingList = pendingList.concat(names); return; }
    names.forEach(n => {
      if (buffers[n] || loading[n]) return;
      loading[n] = fetch(`/sfx/${n}.mp3`).then(r => r.arrayBuffer())
        .then(ab => new Promise((res, rej) => ac.decodeAudioData(ab, res, rej)))
        .then(buf => { buffers[n] = buf; }).catch(() => { delete loading[n]; });
    });
  }
  // fallback: play recordings through plain <audio> elements, which Android TV allows when Web Audio is blocked
  const media = {}; const diag = { mediaPlays: 0, mediaErrors: 0, webPlays: 0, lastError: '' };
  function mediaSample(name, { vol = 1, rate = 1, at = 0 } = {}) {
    if (held) return false;
    try {
      const list = media[name] || (media[name] = []);
      let el = list.find(x => x.paused || x.ended);
      if (!el) { if (list.length >= 4) el = list[0]; else { el = new Audio(`/sfx/${name}.mp3`); el.preload = 'auto'; list.push(el); } }
      const go = () => { el.currentTime = 0; el.volume = Math.max(0, Math.min(1, vol * volume)); el.playbackRate = rate;
        const p = el.play(); diag.mediaPlays++; if (p && p.catch) p.catch(e => { diag.mediaErrors++; diag.lastError = String(e && e.name || e); }); };
      at > 0 ? setTimeout(go, at * 1000) : go();
      return true;
    } catch (e) { diag.mediaErrors++; diag.lastError = String(e); return false; }
  }
  function sample(name, { vol = 1, rate = 1, at = 0 } = {}) {
    const a = ready(); if (!a) return mediaSample(name, { vol, rate, at });
    diag.webPlays++;
    const buf = buffers[name]; if (!buf) { preload([name]); return false; }
    const s = a.createBufferSource(), g = a.createGain();
    s.buffer = buf; s.playbackRate.value = rate; g.gain.value = vol;
    s.connect(g).connect(master); s.start(a.currentTime + at);
    return true;
  }

  // ---------- synth helpers (drumroll + bomb tension only) ----------
  function filter(a, type, f, q, into) { const fl = a.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q || .7; fl.connect(into); return fl; }
  let noiseBuf = null;
  function noise(a, t0, dur, into) {
    if (!noiseBuf) { noiseBuf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = a.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.connect(into); s.start(t0); s.stop(t0 + dur + .05); return s;
  }

  // ---------- buzzers: all real recordings ----------
  const BUZZERS = {
    boing: { name: 'Boing', emoji: '🪀', sample: 'buzz-boing' },
    bell: { name: 'Shop bell', emoji: '🔔', sample: 'buzz-bell' },
    gong: { name: 'Gong', emoji: '🥁', sample: 'buzz-gong' },
    doorbell: { name: 'Ding dong', emoji: '🚪', sample: 'buzz-doorbell' },
    popper: { name: 'Party popper', emoji: '🎉', sample: 'buzz-popper' },
    cannon: { name: 'Cannon', emoji: '💥', sample: 'buzz-cannon' },
    woof: { name: 'Woof', emoji: '🐶', sample: 'buzz-woof' },
    burp: { name: 'Burp', emoji: '🫢', sample: 'buzz-burp' },
    roar: { name: 'Roar', emoji: '🦖', sample: 'buzz-roar' },
    splash: { name: 'Splash', emoji: '💦', sample: 'buzz-splash' },
    smash: { name: 'Glass smash', emoji: '🍷', sample: 'buzz-smash' },
    cork: { name: 'Cork pop', emoji: '🍾', sample: 'buzz-cork' },
    airhorn: { name: 'Air horn', emoji: '📢', sample: 'buzz-airhorn' },
    sadtrombone: { name: 'Sad trombone', emoji: '🎺', sample: 'buzz-sadtrombone' },
    fart: { name: 'Guff', emoji: '💨', sample: 'buzz-fart' },
    chunder: { name: 'Chunder', emoji: '🤮', sample: 'buzz-chunder' },
    laugh: { name: 'Evil laugh', emoji: '😈', sample: 'buzz-laugh' },
    kerching: { name: 'Kerching', emoji: '🤑', sample: 'buzz-kerching' },
    seagull: { name: 'Blackpool gull', emoji: '🐦', sample: 'buzz-seagull' },
    honk: { name: 'Bike horn', emoji: '🚲', sample: 'buzz-honk' },
    squeak: { name: 'Squeaky toy', emoji: '🧸', sample: 'buzz-squeak' },
    quack: { name: 'Quack', emoji: '🦆', sample: 'buzz-quack' },
    moo: { name: 'Moo', emoji: '🐄', sample: 'buzz-moo' },
    sheep: { name: 'Baa', emoji: '🐑', sample: 'buzz-sheep' },
    goat: { name: 'Goat', emoji: '🐐', sample: 'buzz-goat' },
    pig: { name: 'Pig squeal', emoji: '🐷', sample: 'buzz-pig' },
    turkey: { name: 'Gobble', emoji: '🦃', sample: 'buzz-turkey' },
    rooster: { name: 'Cock-a-doodle', emoji: '🐓', sample: 'buzz-rooster' },
    elephant: { name: 'Elephant', emoji: '🐘', sample: 'buzz-elephant' },
    howl: { name: 'Wolf howl', emoji: '🐺', sample: 'buzz-howl' },
  };

  function buzzer(id, opts = {}) {
    const b = BUZZERS[id] || BUZZERS.boing;
    sample(b.sample, { vol: opts.quiet ? .45 : 1 });
  }

  // ---------- game show effects ----------
  function drumroll(a) {
    const t0 = a.currentTime;
    for (let i = 0; i < 26; i++) {
      const g = a.createGain(), t = t0 + i * .045; g.gain.setValueAtTime(.08 + i * .012, t); g.gain.exponentialRampToValueAtTime(.0001, t + .07);
      g.connect(master); noise(a, t, .08, filter(a, 'bandpass', 210 + Math.random() * 40, .9, g));
    }
    sample('drum-hit', { at: 1.2, vol: .9 });
  }
  const FX = {
    sting() { sample('slam', { vol: .9 }); },
    whoosh() { sample('whoosh', { vol: .7 }); },
    pop() { sample('pop', { vol: .9 }); },
    join() { sample('bubble', { vol: .8 }); },
    tock() { sample('tick', { vol: .25 }); },
    tickSoft() { sample('tick', { vol: .14 }); },
    countBeep() { sample('drum-hit', { vol: .55 }); sample('tick', { vol: .9, rate: .8 }); },
    ooh() { sample('ooh', { vol: .8 }); },
    slam() { sample('slam', { vol: .9 }); },
    tick() { sample('tick', { vol: .8, rate: 1.25 }); },
    correct() { sample('correct', { vol: .8 }); sample('applause-small', { vol: .35, at: .15 }); },
    wrong() { sample('wrong', { vol: .8 }); },
    timeup() { sample('timeup', { vol: .7 }); },
    boom() { sample('explosion', { vol: 1 }); sample('boom', { vol: .9 }); sample('thunder', { vol: .5, at: .1 }); },
    score() { sample('countup', { vol: .6 }); },
    streak() { sample('sparkle', { vol: .7 }); },
    fanfare() { sample('fanfare', { vol: .9 }); sample('fireworks', { vol: .6, at: .2 }); sample('applause-big', { vol: .7, at: .3 }); },
  };
  const FALLBACK = { sting: 'whoosh', join: 'pop', tock: 'tick', tickSoft: 'tick', countBeep: 'tick', score: 'countup', streak: 'sparkle', drumroll: 'drum-hit' };
  function play(name) {
    const a = ready();
    if (!a) { const f = ['correct', 'wrong', 'pop', 'whoosh', 'timeup', 'boom', 'fanfare', 'tick', 'ooh', 'slam'].includes(name) ? name : FALLBACK[name]; if (f) mediaSample(f); return; }
    if (name === 'drumroll') return drumroll(a); if (FX[name]) FX[name]();
  }

  // ---------- announcer ----------
  function say(...words) {
    let at = 0;
    words.forEach(w => {
      const n = 'vo-' + w; sample(n, { at, vol: 1 });
      at += buffers[n] ? buffers[n].duration * .92 : .6;
    });
  }

  // ---------- looping recordings (crowd bed, hooves) ----------
  // Uses the same path as every other recording (Web Audio, or plain <audio> on boxes that block it), so it
  // plays anywhere the quiz sounds play. Returns a handle: set(volume, secs), stop(secs).
  function loopSample(name, { vol = 1, fadeIn = 1, at = 0 } = {}) {
    const h = { vol, stopped: false, node: null, el: null, timer: null };
    const a = ready();
    if (a) {
      const go = () => {
        if (h.stopped) return;
        const buf = buffers[name]; if (!buf) { preload([name]); h.timer = setTimeout(go, 300); return; }
        const s = a.createBufferSource(), g = a.createGain(), t = a.currentTime + (h.node ? 0 : at);
        s.buffer = buf; s.loop = true; s.loopStart = Math.min(.06, buf.duration / 4); s.loopEnd = buf.duration - Math.min(.06, buf.duration / 4);
        g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(Math.max(.0001, h.vol), t + fadeIn);
        s.connect(g).connect(master); s.start(t, s.loopStart); diag.webPlays++;
        h.node = { s, g };
      };
      go();
      h.set = (v, secs = .6) => { h.vol = v; if (!h.node) return; const t = a.currentTime, g = h.node.g.gain; g.cancelScheduledValues(t); g.setValueAtTime(Math.max(.0001, g.value), t); g.linearRampToValueAtTime(Math.max(.0001, v), t + secs); };
      h.stop = (secs = 1) => { h.stopped = true; clearTimeout(h.timer); if (!h.node) return; const n = h.node; h.set(0, secs); setTimeout(() => { try { n.s.stop(); } catch (e) {} n.g.disconnect(); }, secs * 1000 + 100); };
    } else {
      // <audio> fallback: loop the element and fade the volume by hand
      if (held) { h.set = () => {}; h.stop = () => {}; return h; }
      let fadeT = null; const el = new Audio(`/sfx/${name}.mp3`); el.loop = true; el.volume = 0; h.el = el; mediaLoops.add(el);
      const ramp = (to, secs, done) => { clearInterval(fadeT); const from = el.volume, steps = Math.max(1, Math.round(secs * 20)); let i = 0;
        fadeT = setInterval(() => { i++; el.volume = Math.max(0, Math.min(1, (from + (to - from) * i / steps) * 1)); if (i >= steps) { clearInterval(fadeT); done && done(); } }, 50); };
      h.timer = setTimeout(() => { if (h.stopped) return; const p = el.play(); diag.mediaPlays++; if (p && p.catch) p.catch(e => { diag.mediaErrors++; diag.lastError = String(e && e.name || e); }); ramp(Math.min(1, h.vol * volume), fadeIn); }, at * 1000);
      h.set = (v, secs = .6) => { h.vol = v; if (!h.stopped) ramp(Math.min(1, v * volume), secs); };
      h.stop = (secs = 1) => { h.stopped = true; clearTimeout(h.timer); mediaLoops.delete(el); ramp(0, secs, () => el.pause()); };
    }
    return h;
  }

  // ---------- racecourse: recordings for the crowd, hooves, bugle, bell and stalls ----------
  // (the hooves are layered gallop recordings; the crowd is built from applause recordings - see CREDITS)
  const crowd = (function () {
    let h = null;
    const lvl = x => Math.min(1.2, x * 1.4);
    return {
      start(level) { if (h) return h.set(lvl(level), .8); h = loopSample('race-crowd', { vol: lvl(level), fadeIn: 1.5 }); },
      set(level, secs = .6) { if (h) h.set(lvl(level), secs); },
      stop(secs = 1.5) { if (h) { h.stop(secs); h = null; } },
      get on() { return !!h; },
    };
  })();
  let gal = null;
  function stopGallop() { if (!gal) return; gal.timers.forEach(clearTimeout); gal.h.stop(.2); gal = null; }
  function gallop(secs, delay = .4, from = .05) {
    stopGallop();
    const h = loopSample('race-gallop', { vol: from, fadeIn: .1, at: delay });
    gal = { h, timers: [
      setTimeout(() => h.set(.95, from > .5 ? .3 : 2.5), delay * 1000 + 100),
      setTimeout(() => h.set(.0001, 1.4), Math.max(0, (delay + secs - 1.4) * 1000)),
      setTimeout(() => { h.stop(.3); gal = null; }, (delay + secs) * 1000)] };
    return h;
  }
  function bugle() { sample('race-bugle', { vol: .85 }); return 4.4; }
  function bell() { sample('race-bell', { vol: .7 }); }
  function gates() { sample('race-gates', { vol: .9 }); setTimeout(() => sample('race-neigh', { vol: .55 }), 250); }
  function roar() { sample('race-roar', { vol: 1 }); }


  // ---------- slot machine reels: a mechanical whirr ----------


  // ---------- bomb tension: clock ticking faster, heartbeat, fuse fizz, rising drone ----------
  const tension = (function () {
    let on = false, heat = 0, nextTick = 0, beat = 0, timer = null, nodes = null, riserDone = false, quiet = false, onBeat = null;
    function startNodes(a) {
      const fizzG = a.createGain(); fizzG.gain.value = 0; fizzG.connect(master);
      const crackle = a.createGain(); crackle.gain.value = .6; crackle.connect(filter(a, 'bandpass', 4500, 1.2, fizzG));
      const lfo = a.createOscillator(), lg = a.createGain(); lfo.type = 'square'; lfo.frequency.value = 13; lg.gain.value = .4; lfo.connect(lg).connect(crackle.gain); lfo.start();
      const ns = noise(a, a.currentTime, 600, crackle);
      const droneG = a.createGain(); droneG.gain.value = 0; droneG.connect(master);
      const lp = filter(a, 'lowpass', 120, 6, droneG);
      const d1 = a.createOscillator(), d2 = a.createOscillator(); d1.type = d2.type = 'sawtooth'; d1.frequency.value = 55; d2.frequency.value = 55.6;
      d1.connect(lp); d2.connect(lp); d1.start(); d2.start();
      return { fizzG, droneG, lp, stop() { const t = a.currentTime; [fizzG, droneG].forEach(g => g.gain.setTargetAtTime(0, t, .05)); setTimeout(() => { try { ns.stop(); lfo.stop(); d1.stop(); d2.stop(); fizzG.disconnect(); droneG.disconnect(); } catch (e) {} }, 400); } };
    }
    function apply(a) {
      if (!nodes) return;
      const t = a.currentTime, k = quiet ? .5 : 1;
      nodes.fizzG.gain.setTargetAtTime((.015 + heat * .07) * k, t, .3);
      nodes.droneG.gain.setTargetAtTime((.03 + heat * .16) * k, t, .4);
      nodes.lp.frequency.setTargetAtTime(110 + heat * heat * 900, t, .5);
    }
    function loop() {
      if (!on) return;
      const a = ready();
      if (a) {
        if (!nodes) { nodes = startNodes(a); nextTick = a.currentTime + .05; apply(a); }
        const now = a.currentTime;
        if (now >= nextTick - .05) {
          const at = Math.max(0, nextTick - now);
          const gap = Math.max(.2, .9 - Math.pow(heat, 1.2) * .7);
          sample('clock', { vol: quiet ? .4 : .75, rate: 1 + heat * .25, at });
          beat++;
          if (heat > .25 && beat % 2 === 0) {
            sample('heartbeat', { vol: (quiet ? .4 : .6) + heat * .3, at });
            sample('heartbeat', { vol: (quiet ? .3 : .45) + heat * .2, at: at + .17, rate: 1.1 });
            if (onBeat) setTimeout(() => onBeat(heat), at * 1000);
          }
          nextTick = Math.max(now, nextTick) + gap;
        }
        if (heat > .82 && !riserDone) { riserDone = true; sample('riser', { vol: quiet ? .3 : .55 }); }
      }
      timer = setTimeout(loop, 40);
    }
    return {
      start(opts = {}) {
        quiet = !!opts.quiet; onBeat = opts.onBeat || null; heat = opts.heat || 0;
        if (on) return;
        on = true; riserDone = false; beat = 0;
        loop();
      },
      update(h) { heat = Math.max(0, Math.min(1, h)); const a = ready(); if (a && on) apply(a); },
      stop() { on = false; clearTimeout(timer); if (nodes) { nodes.stop(); nodes = null; } },
      get running() { return on; },
    };
  })();


  const api = {
    BUZZERS, play, buzzer, say, sample, tension, gallop, stopGallop, hold, crowd, bugle, bell, gates, roar, loopSample,
    chime(i) { if (ready()) sample('buzz-bell', { vol: .75, rate: [1, 1.12, 1.26, 1.335, 1.5, 1.68, 1.888, 2][i % 8] }); },
    preload(names) { if (ac) preload(names); else pendingList = pendingList.concat(names); },
    preloadAll() {
      api.preload(['card-deal', 'card-flip', 'chips', 'race-crowd', 'race-gallop', 'race-bugle', 'race-bell', 'race-gates', 'race-neigh', 'race-roar', 'slam', 'drum-hit', 'whoosh', 'pop', 'bubble', 'tick', 'correct', 'wrong', 'timeup', 'applause-small', 'applause-big', 'fireworks', 'fanfare', 'countup', 'sparkle',
        'clock', 'heartbeat', 'riser', 'boom', 'explosion', 'thunder', 'ooh', 'snore', ...Object.values(BUZZERS).filter(b => b.sample).map(b => b.sample),
        ...['round', 'final-round', '1', '2', '3', '4', '5', 'its-a-tie', 'game-over', 'congratulations', 'hurry-up', 'time-over', 'go', 'ready'].map(w => 'vo-' + w)]);
    },
    preloadBuzzers() { api.preload(Object.values(BUZZERS).filter(b => b.sample).map(b => b.sample).concat(['correct', 'wrong', 'pop', 'clock', 'heartbeat', 'explosion', 'boom', 'riser'])); },
    unlock() { const a = ctx(); return !!(a && a.state === 'running'); },
    test(kind) {
      const a = ctx();
      if (kind === 'beep') { if (!a) return 'no audio context'; const o = a.createOscillator(), g = a.createGain(); o.frequency.value = 660; g.gain.setValueAtTime(.4, a.currentTime); g.gain.exponentialRampToValueAtTime(.0001, a.currentTime + 1.2); o.connect(g).connect(master); o.start(); o.stop(a.currentTime + 1.3); diag.webPlays++; return 'beep sent, context ' + a.state; }
      if (kind === 'sample') return sample('fanfare') ? 'fanfare sent, context ' + (a && a.state) : 'fanfare not loaded';
      if (kind === 'media') return mediaSample('fanfare') ? 'audio element started' : 'audio element failed';
      if (kind === 'voice') { say('congratulations'); return 'voice sent'; }
      if (kind === 'caller') {
        try { if (window.ShieldTTS && window.ShieldTTS.speak('Two fat ladies, wobble wobble. Number eighty eight.')) return 'Shield voice speaking'; } catch (e) {}
        return window.ShieldTTS ? 'Shield voice not ready: check Text-to-speech in the Shield settings' : 'no Shield voice: install Shield app 1.6';
      }
      return '?';
    },
    diag() { return { webAudio: ac ? ac.state : (window.AudioContext || window.webkitAudioContext ? 'not started' : 'not supported'), sampleRate: ac ? ac.sampleRate : null, loaded: Object.keys(buffers).length, callerVoice: !!window.ShieldTTS, ...diag, ua: navigator.userAgent }; },
    get unlocked() { return !!(ac && ac.state === 'running'); },
    setVolume(v) { volume = v; if (master) master.gain.value = v; },
  };
  return api;
})();
