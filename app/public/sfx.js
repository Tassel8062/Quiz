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
  function play(name) { const a = ready(); if (!a) return; if (name === 'drumroll') return drumroll(a); if (FX[name]) FX[name](); }

  // ---------- announcer ----------
  function say(...words) {
    let at = 0;
    words.forEach(w => {
      const n = 'vo-' + w; sample(n, { at, vol: 1 });
      at += buffers[n] ? buffers[n].duration * .92 : .6;
    });
  }

  // ---------- galloping hooves for the horse race ----------
  function gallop(secs) {
    const a = ready(); if (!a) return;
    const t0 = a.currentTime + .4, end = t0 + secs;
    const out = a.createGain(); out.gain.value = .55; out.connect(master);
    // a herd: several horses, each a three-beat canter, slightly out of step, building up then fading at the line
    for (let h = 0; h < 4; h++) {
      const cycle = .36 + h * .013, off = Math.random() * cycle;
      for (let t = t0 + off; t < end; t += cycle) {
        const ramp = Math.min(1, (t - t0) / 2.5) * (t > end - 1.2 ? Math.max(0, (end - t) / 1.2) : 1);
        [0, .07, .15].forEach((d, i) => {
          const g = a.createGain(), tt = t + d + Math.random() * .01;
          g.gain.setValueAtTime(.0001, tt); g.gain.exponentialRampToValueAtTime((.22 + i * .05) * ramp + .0002, tt + .006); g.gain.exponentialRampToValueAtTime(.0001, tt + .09);
          g.connect(out); noise(a, tt, .1, filter(a, 'lowpass', 300 + h * 60, 1.2, g));
        });
      }
    }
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
    BUZZERS, play, buzzer, say, sample, tension, gallop,
    chime(i) { if (ready()) sample('buzz-bell', { vol: .75, rate: [1, 1.12, 1.26, 1.335, 1.5, 1.68, 1.888, 2][i % 8] }); },
    preload(names) { if (ac) preload(names); else pendingList = pendingList.concat(names); },
    preloadAll() {
      api.preload(['slam', 'drum-hit', 'whoosh', 'pop', 'bubble', 'tick', 'correct', 'wrong', 'timeup', 'applause-small', 'applause-big', 'fireworks', 'fanfare', 'countup', 'sparkle',
        'clock', 'heartbeat', 'riser', 'boom', 'explosion', 'thunder', 'ooh', 'snore', ...Object.values(BUZZERS).filter(b => b.sample).map(b => b.sample),
        ...['round', 'final-round', '1', '2', '3', '4', '5', 'its-a-tie', 'game-over', 'congratulations', 'hurry-up', 'time-over', 'go', 'ready'].map(w => 'vo-' + w)]);
    },
    preloadBuzzers() { api.preload(Object.values(BUZZERS).filter(b => b.sample).map(b => b.sample).concat(['correct', 'wrong', 'pop', 'clock', 'heartbeat', 'explosion', 'boom', 'riser'])); },
    unlock() { const a = ctx(); return !!(a && a.state === 'running'); },
    get unlocked() { return !!(ac && ac.state === 'running'); },
    setVolume(v) { volume = v; if (master) master.gain.value = v; },
  };
  return api;
})();
