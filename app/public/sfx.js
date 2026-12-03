// Quiz Showdown sound: real CC0 recordings (see /sfx/CREDITS.txt) plus synthesised wacky buzzers.
window.SFX = (function () {
  let ac = null, master = null, verbIn = null;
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
        // small studio reverb for the synth buzzers, so they sound like a room, not a 1980s console
        const verb = ac.createConvolver(); verb.buffer = impulse(ac, 1.3, 2.6);
        verbIn = ac.createGain(); verbIn.gain.value = 0.22;
        verbIn.connect(verb).connect(master);
        const p = pendingList; pendingList = []; preload(p);
      } catch (e) { return null; }
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function ready() { const a = ctx(); return a && a.state === 'running' ? a : null; }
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
  function sample(name, { vol = 1, rate = 1, at = 0 } = {}) {
    const a = ready(); if (!a) return false;
    const buf = buffers[name]; if (!buf) { preload([name]); return false; }
    const s = a.createBufferSource(), g = a.createGain();
    s.buffer = buf; s.playbackRate.value = rate; g.gain.value = vol;
    s.connect(g).connect(master); s.start(a.currentTime + at);
    return true;
  }

  // ---------- synth building blocks ----------
  function env(a, g, t0, { attack = .01, hold = .1, release = .2, peak = .3 }) {
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + attack);
    g.gain.setValueAtTime(peak, t0 + attack + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + hold + release);
    return t0 + attack + hold + release;
  }
  function voice(a, { type = 'sawtooth', freq, detune = 0, t0, end, out }) {
    const o = a.createOscillator(); o.type = type; o.detune.value = detune;
    if (typeof freq === 'function') freq(o.frequency, t0); else o.frequency.setValueAtTime(freq, t0);
    o.connect(out); o.start(t0); o.stop(end + .05);
    return o;
  }
  function bus(a, wet = 1) {
    const g = a.createGain(); g.connect(master); if (wet) g.connect(verbIn);
    setTimeout(() => { try { g.disconnect(); } catch (e) {} }, 4000);
    return g;
  }
  function filter(a, type, f, q, into) { const fl = a.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q || .7; fl.connect(into); return fl; }
  let noiseBuf = null;
  function noise(a, t0, dur, into) {
    if (!noiseBuf) { noiseBuf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = a.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.connect(into); s.start(t0); s.stop(t0 + dur + .05); return s;
  }
  function vibrato(a, param, t0, end, rate, depth) {
    const l = a.createOscillator(), lg = a.createGain(); l.frequency.value = rate; lg.gain.value = depth;
    l.connect(lg).connect(param); l.start(t0); l.stop(end + .05);
  }

  // ---------- synthesised buzzers (no free recordings exist for these) ----------
  const SYNTH = {
    honk(a) { // rubber bulb horn: two squeezes
      const t = a.currentTime;
      [0, .24].forEach((dt, i) => {
        const t0 = t + dt, g = a.createGain(); const end = env(a, g, t0, { attack: .02, hold: i ? .16 : .1, release: .08, peak: .5 });
        const out = bus(a); g.connect(out);
        const f1 = filter(a, 'bandpass', 1100, 3, g), f2 = filter(a, 'bandpass', 2400, 5, g), lp = filter(a, 'lowpass', 3000, .7, g);
        [f1, f2, lp].forEach(f => [-8, 8].forEach(d => voice(a, { freq: (p, s) => { p.setValueAtTime(i ? 300 : 345, s); p.linearRampToValueAtTime(i ? 282 : 335, end); }, detune: d, t0, end, out: f })));
        const ng = a.createGain(); ng.gain.value = .05; ng.connect(f1); noise(a, t0, end - t0, ng);
      });
    },
    airhorn(a) {
      const t0 = a.currentTime, g = a.createGain(), end = env(a, g, t0, { attack: .03, hold: .75, release: .25, peak: .45 });
      const out = bus(a); g.connect(out);
      const lp = filter(a, 'lowpass', 3800, .9, g), pk = filter(a, 'peaking', 1600, 1.2, lp); pk.gain.value = 6;
      [440, 554, 659].forEach(f => [-14, 0, 13].forEach(d => {
        const o = voice(a, { freq: (p, s) => { p.setValueAtTime(f * .94, s); p.exponentialRampToValueAtTime(f, s + .08); }, detune: d, t0, end, out: pk });
        vibrato(a, o.frequency, t0, end, 6.5, 3);
      }));
      const ng = a.createGain(); ng.gain.value = .04; ng.connect(filter(a, 'highpass', 3000, .7, g)); noise(a, t0, end - t0, ng);
    },
    quack(a) {
      const t = a.currentTime;
      [0, .22].forEach(dt => {
        const t0 = t + dt, g = a.createGain(), end = env(a, g, t0, { attack: .008, hold: .05, release: .1, peak: .55 });
        const out = bus(a); g.connect(out);
        const f1 = filter(a, 'bandpass', 900, 5, g), f2 = filter(a, 'bandpass', 2200, 7, g), f3 = filter(a, 'bandpass', 3400, 9, g);
        [f1, f2, f3].forEach(f => voice(a, { freq: (p, s) => { p.setValueAtTime(330, s); p.exponentialRampToValueAtTime(190, end); }, t0, end, out: f }));
        const ng = a.createGain(); ng.gain.value = .12; ng.connect(f2); noise(a, t0, end - t0, ng);
      });
    },
    moo(a) {
      const t0 = a.currentTime, g = a.createGain(), end = env(a, g, t0, { attack: .18, hold: .8, release: .35, peak: .6 });
      const out = bus(a); g.connect(out);
      const f1 = a.createBiquadFilter(); f1.type = 'bandpass'; f1.Q.value = 3; f1.frequency.setValueAtTime(350, t0); f1.frequency.linearRampToValueAtTime(700, t0 + .5); f1.frequency.linearRampToValueAtTime(450, end); f1.connect(g);
      const lp = filter(a, 'lowpass', 900, .8, g);
      [f1, lp].forEach(f => [-6, 6].forEach(d => { const o = voice(a, { freq: (p, s) => { p.setValueAtTime(128, s); p.linearRampToValueAtTime(112, s + .4); p.linearRampToValueAtTime(96, end); }, detune: d, t0, end, out: f }); vibrato(a, o.frequency, t0, end, 5, 1.5); }));
      const ng = a.createGain(); ng.gain.value = .03; ng.connect(lp); noise(a, t0, end - t0, ng);
    },
    slide(a) {
      const t0 = a.currentTime, g = a.createGain(), end = env(a, g, t0, { attack: .04, hold: .55, release: .12, peak: .35 });
      const out = bus(a); g.connect(out);
      const glide = (p, s) => { p.setValueAtTime(600, s); p.exponentialRampToValueAtTime(1900, s + .32); p.exponentialRampToValueAtTime(500, s + .7); };
      const o = voice(a, { type: 'sine', freq: glide, t0, end, out: g }); vibrato(a, o.frequency, t0, end, 7, 12);
      const h = a.createGain(); h.gain.value = .15; h.connect(g); voice(a, { type: 'triangle', freq: (p, s) => { p.setValueAtTime(1200, s); p.exponentialRampToValueAtTime(3800, s + .32); p.exponentialRampToValueAtTime(1000, s + .7); }, t0, end, out: h });
      const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 6; glide(bp.frequency, t0); const ng = a.createGain(); ng.gain.value = .25; bp.connect(ng).connect(g); noise(a, t0, end - t0, bp);
    },
    raspberry(a) {
      const t0 = a.currentTime, g = a.createGain(), end = env(a, g, t0, { attack: .02, hold: .45, release: .15, peak: .55 });
      const out = bus(a, 0); g.connect(out);
      const am = a.createGain(); am.gain.value = .5; am.connect(filter(a, 'lowpass', 1400, 1.5, g));
      const lfo = a.createOscillator(), lg = a.createGain(); lfo.frequency.value = 34; lg.gain.value = .5; lfo.connect(lg).connect(am.gain); lfo.start(t0); lfo.stop(end + .05);
      [-20, 0, 20].forEach(d => voice(a, { freq: (p, s) => { p.setValueAtTime(92, s); p.linearRampToValueAtTime(70, end); }, detune: d, t0, end, out: am }));
      const ng = a.createGain(); ng.gain.value = .2; noise(a, t0, end - t0, filter(a, 'lowpass', 700, .7, ng)); ng.connect(am);
    },
  };

  const BUZZERS = {
    boing: { name: 'Boing', emoji: '🪀', sample: 'buzz-boing' },
    bell: { name: 'Shop bell', emoji: '🔔', sample: 'buzz-bell' },
    gong: { name: 'Gong', emoji: '🥁', sample: 'buzz-gong' },
    doorbell: { name: 'Ding dong', emoji: '🚪', sample: 'buzz-doorbell' },
    popper: { name: 'Party popper', emoji: '🎉', sample: 'buzz-popper' },
    cannon: { name: 'Cannon', emoji: '💥', sample: 'buzz-cannon' },
    honk: { name: 'Clown honk', emoji: '🤡' },
    airhorn: { name: 'Air horn', emoji: '📯' },
    quack: { name: 'Duck', emoji: '🦆' },
    moo: { name: 'Cow', emoji: '🐮' },
    slide: { name: 'Slide whistle', emoji: '🎺' },
    raspberry: { name: 'Raspberry', emoji: '😝' },
  };

  let restoreTimer = null;
  function buzzer(id, opts = {}) {
    const a = ready(); if (!a) return;
    const b = BUZZERS[id] || BUZZERS.honk;
    const vol = opts.quiet ? .45 : 1;
    if (b.sample) { sample(b.sample, { vol }); return; }
    clearTimeout(restoreTimer);
    master.gain.value = volume * vol;
    (SYNTH[id] || SYNTH.honk)(a);
    restoreTimer = setTimeout(() => { master.gain.value = volume; }, 1300);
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
    tick() { sample('tick', { vol: .8, rate: 1.25 }); },
    correct() { sample('correct', { vol: .8 }); sample('applause-small', { vol: .35, at: .15 }); },
    wrong() { sample('wrong', { vol: .8 }); },
    timeup() { sample('timeup', { vol: .7 }); },
    boom() { sample('explosion', { vol: 1 }); sample('boom', { vol: .9 }); sample('thunder', { vol: .5, at: .1 }); },
    score() { sample('countup', { vol: .6 }); },
    streak() { sample('sparkle', { vol: .7 }); },
    fanfare() { sample('fanfare', { vol: .9 }); sample('fireworks', { vol: .6, at: .2 }); sample('applause-big', { vol: .7, at: .3 }); },
  };
  function play(name) { const a = ready(); if (!a) return; if (name === 'drumroll') return drumroll(a); if (FX[name]) FX[name](); }

  // ---------- announcer ----------
  function say(...words) {
    let at = 0;
    words.forEach(w => {
      const n = 'vo-' + w; sample(n, { at, vol: 1 });
      at += buffers[n] ? buffers[n].duration * .92 : .6;
    });
  }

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
    BUZZERS, play, buzzer, say, sample, tension,
    preload(names) { if (ac) preload(names); else pendingList = pendingList.concat(names); },
    preloadAll() {
      api.preload(['slam', 'drum-hit', 'whoosh', 'pop', 'bubble', 'tick', 'correct', 'wrong', 'timeup', 'applause-small', 'applause-big', 'fireworks', 'fanfare', 'countup', 'sparkle',
        'clock', 'heartbeat', 'riser', 'boom', 'explosion', 'thunder', ...Object.values(BUZZERS).filter(b => b.sample).map(b => b.sample),
        ...['round', 'final-round', '1', '2', '3', '4', '5', 'its-a-tie', 'game-over', 'congratulations', 'hurry-up', 'time-over'].map(w => 'vo-' + w)]);
    },
    preloadBuzzers() { api.preload(Object.values(BUZZERS).filter(b => b.sample).map(b => b.sample).concat(['correct', 'wrong', 'pop', 'clock', 'heartbeat', 'explosion', 'boom', 'riser'])); },
    unlock() { const a = ctx(); return !!(a && a.state === 'running'); },
    get unlocked() { return !!(ac && ac.state === 'running'); },
    setVolume(v) { volume = v; if (master) master.gain.value = v; },
  };
  return api;
})();
