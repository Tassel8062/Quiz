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
  // fallback: play recordings through plain <audio> elements, which Android TV allows when Web Audio is blocked
  const media = {}; const diag = { mediaPlays: 0, mediaErrors: 0, webPlays: 0, lastError: '' };
  function mediaSample(name, { vol = 1, rate = 1, at = 0 } = {}) {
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

  // ---------- galloping hooves for the horse race ----------
  function gallop(secs, delay = .4) {
    const a = ready(); if (!a) return;
    const t0 = a.currentTime + delay, end = t0 + secs;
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

  // ---------- racecourse: crowd bed, bugle, bell and the stalls ----------
  // A crowd built from layered, slowly wobbling bands of noise: a low murmur that can swell into a roar.
  const crowd = (function () {
    let nodes = null;
    function start(level) {
      const a = ready(); if (!a) return;
      if (nodes) return set(level, .8);
      const out = a.createGain(); out.gain.value = 0.0001; out.connect(master);
      const bands = [[260, .9, .55], [620, 1.1, .5], [1250, 1.4, .32], [2600, 2, .14]].map(([f, q, v], i) => {
        const g = a.createGain(); g.gain.value = v; g.connect(out);
        const fl = filter(a, 'bandpass', f, q, g);
        const src = a.createBufferSource();
        if (!noiseBuf) noise(a, a.currentTime, .01, a.createGain());
        src.buffer = noiseBuf; src.loop = true; src.loopStart = Math.random(); src.connect(fl); src.start(a.currentTime, Math.random() * 1.5);
        // slow random wobble so it sounds like people, not a fan heater
        const lfo = a.createOscillator(), lg = a.createGain(); lfo.frequency.value = .3 + i * .17 + Math.random() * .2; lg.gain.value = v * .35;
        lfo.connect(lg).connect(g.gain); lfo.start();
        return { src, lfo };
      });
      nodes = { out, bands };
      set(level, 1.2);
    }
    function set(level, secs = .6) {
      if (!nodes || !ac) return;
      const t = ac.currentTime, g = nodes.out.gain;
      g.cancelScheduledValues(t); g.setValueAtTime(Math.max(.0001, g.value), t); g.linearRampToValueAtTime(Math.max(.0001, level * .9), t + secs);
    }
    function stop(secs = 1.5) {
      if (!nodes || !ac) return;
      const n = nodes; nodes = null; const t = ac.currentTime;
      n.out.gain.cancelScheduledValues(t); n.out.gain.setValueAtTime(Math.max(.0001, n.out.gain.value), t); n.out.gain.linearRampToValueAtTime(.0001, t + secs);
      setTimeout(() => { n.bands.forEach(b => { try { b.src.stop(); b.lfo.stop(); } catch (e) {} }); n.out.disconnect(); }, secs * 1000 + 200);
    }
    return { start, set, stop, get on() { return !!nodes; } };
  })();
  // "Call to the post" style bugle fanfare
  function bugle() {
    const a = ready(); if (!a) return;
    const notes = [[392, .14], [523, .14], [659, .14], [784, .32], [659, .14], [784, .14], [659, .14], [523, .14], [659, .14], [784, .55], [0, .12], [523, .14], [523, .14], [784, .7]];
    const rev = a.createConvolver(); rev.buffer = impulse(a, 1.6, 3); const wet = a.createGain(); wet.gain.value = .25; rev.connect(wet).connect(master);
    let t = a.currentTime + .05;
    notes.forEach(([f, d]) => {
      if (f) {
        const o = a.createOscillator(), o2 = a.createOscillator(), g = a.createGain(), lp = a.createBiquadFilter();
        o.type = 'sawtooth'; o2.type = 'square'; o.frequency.value = f; o2.frequency.value = f * 1.003;
        const vib = a.createOscillator(), vg = a.createGain(); vib.frequency.value = 5.5; vg.gain.value = f * .006; vib.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency);
        lp.type = 'lowpass'; lp.frequency.setValueAtTime(900, t); lp.frequency.linearRampToValueAtTime(2600, t + .04); lp.Q.value = 2;
        g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.16, t + .025); g.gain.setValueAtTime(.16, t + d * .8); g.gain.exponentialRampToValueAtTime(.0001, t + d + .02);
        o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(master); g.connect(rev);
        [o, o2, vib].forEach(x => { x.start(t); x.stop(t + d + .05); });
      }
      t += d;
    });
    return t - a.currentTime;
  }
  // the starting bell: a fast-ringing electric bell
  function bell(secs = 1.1) {
    const a = ready(); if (!a) return;
    const t0 = a.currentTime;
    for (let t = 0; t < secs; t += 1 / 22) {
      [1180, 2730, 4130].forEach((f, i) => {
        const o = a.createOscillator(), g = a.createGain(); o.frequency.value = f * (1 + (Math.random() - .5) * .004);
        g.gain.setValueAtTime(.0001, t0 + t); g.gain.exponentialRampToValueAtTime([.07, .035, .02][i], t0 + t + .003); g.gain.exponentialRampToValueAtTime(.0001, t0 + t + .09);
        o.connect(g).connect(master); o.start(t0 + t); o.stop(t0 + t + .1);
      });
    }
  }
  // the stalls crashing open: a metal clang over a thump
  function gates() {
    const a = ready(); if (!a) return;
    const t = a.currentTime;
    const g = a.createGain(); g.gain.setValueAtTime(.9, t); g.gain.exponentialRampToValueAtTime(.0001, t + .35); g.connect(master);
    noise(a, t, .35, filter(a, 'bandpass', 1800, .8, g));
    const th = a.createOscillator(), tg = a.createGain(); th.frequency.setValueAtTime(120, t); th.frequency.exponentialRampToValueAtTime(40, t + .25);
    tg.gain.setValueAtTime(.8, t); tg.gain.exponentialRampToValueAtTime(.0001, t + .3); th.connect(tg).connect(master); th.start(t); th.stop(t + .32);
    [523, 1307, 2211, 3570].forEach((f, i) => {
      const o = a.createOscillator(), og = a.createGain(); o.type = 'triangle'; o.frequency.value = f;
      og.gain.setValueAtTime(.12 / (i + 1), t); og.gain.exponentialRampToValueAtTime(.0001, t + .9 - i * .15); o.connect(og).connect(master); o.start(t); o.stop(t + 1);
    });
  }

  // ---------- slot machine reels: a mechanical whirr ----------
  function reelWhirr(secs) {
    const a = ready(); if (!a) return;
    const t = a.currentTime, g = a.createGain();
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.12, t + .1); g.gain.setValueAtTime(.12, t + secs * .6); g.gain.exponentialRampToValueAtTime(.0001, t + secs);
    g.connect(master);
    const lfo = a.createOscillator(), lg = a.createGain(); lfo.frequency.value = 18; lg.gain.value = .06; lfo.connect(lg).connect(g.gain); lfo.start(t); lfo.stop(t + secs);
    noise(a, t, secs, filter(a, 'bandpass', 900, 1.5, g));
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


  // ---------- music: little synth band, three moods (lounge, bonus, suspense) ----------
  const music = (function () {
    const mf = m => 440 * Math.pow(2, (m - 69) / 12);
    let theme = null, bus = null, timer = null, step = 0, nextT = 0, intensity = 0, level = 1, duckUntil = 0, pad = null, melody = null;
    const VOL = { lounge: .5, bonus: .62, suspense: .6 };
    function out(a) {
      if (!bus) { bus = a.createGain(); bus.gain.value = 0; bus.connect(master); }
      return bus;
    }
    function env(a, t, peak, att, dec, into) { const g = a.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + att); g.gain.exponentialRampToValueAtTime(.0001, t + att + dec); g.connect(into); return g; }
    function tone(a, t, type, f, peak, att, dec, cutoff) {
      const g = env(a, t, peak, att, dec, out(a)); let dest = g;
      if (cutoff) dest = filter(a, 'lowpass', cutoff, 1, g);
      const o = a.createOscillator(); o.type = type; o.frequency.value = f; o.connect(dest); o.start(t); o.stop(t + att + dec + .05); return o;
    }
    function keys(a, t, m, v, len) { tone(a, t, 'triangle', mf(m), .09 * v, .006, len, 2600); tone(a, t, 'sine', mf(m + 12), .03 * v, .004, len * .6); }
    function bass(a, t, m, v, len, bright) { tone(a, t, 'sawtooth', mf(m), .16 * v, .008, len, bright || 420); tone(a, t, 'sine', mf(m), .14 * v, .005, len); }
    function kick(a, t, v) { const g = env(a, t, .55 * v, .003, .28, out(a)); const o = a.createOscillator(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + .2); o.connect(g); o.start(t); o.stop(t + .32); }
    function hat(a, t, v, open) { noise(a, t, open ? .18 : .05, filter(a, 'highpass', 7500, .7, env(a, t, .07 * v, .002, open ? .16 : .04, out(a)))); }
    function snare(a, t, v) { noise(a, t, .2, filter(a, 'bandpass', 1900, .8, env(a, t, .2 * v, .002, .16, out(a)))); tone(a, t, 'triangle', 190, .08 * v, .002, .08); }
    function lead(a, t, m, v, len) { const o = tone(a, t, 'square', mf(m), .045 * v, .01, len, 1800 + intensity * 2500); const l = a.createOscillator(), lg = a.createGain(); l.frequency.value = 5.5; lg.gain.value = 4; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + len + .05); }

    // lounge: easy swing in C, Cmaj7 Am7 Dm7 G7 | Em7 A7 Dm7 G7
    const LCH = [[48, [52, 55, 59, 62]], [45, [52, 55, 57, 60]], [50, [53, 57, 60, 64]], [43, [53, 55, 59, 62]], [52, [55, 59, 62, 64]], [45, [55, 57, 61, 64]], [50, [53, 57, 60, 64]], [43, [53, 55, 59, 65]]];
    const PENT = [72, 74, 76, 79, 81, 84];
    function lounge(a, t, s, beat) {
      const bar = Math.floor(s / 8) % 8, e = s % 8, [root, ch] = LCH[bar], q = beat * 2;
      if (e % 2 === 0) { const walk = [root, root + 4, root + 7, (LCH[(bar + 1) % 8][0]) - 1][e / 2]; bass(a, t, walk, .8, q * .9); }
      if (e === 0 || e === 4) hat(a, t, .8); if (e === 3 || e === 7) hat(a, t, .55);
      if (e === 3 || e === 6) ch.forEach(m => keys(a, t, m, .7, q * .8));
      const n = melody[Math.floor(s) % 64]; if (n) keys(a, t, n, 1, q * 1.2);
    }
    // bonus: driving Am F C G, four on the floor, arps
    const BCH = [[45, [69, 72, 76]], [41, [69, 72, 77]], [48, [67, 72, 76]], [43, [67, 71, 74]]];
    const HOOK = [81, 0, 81, 84, 0, 83, 81, 0, 79, 0, 76, 0, 77, 79, 0, 0];
    function bonus(a, t, s, beat) {
      const bar = Math.floor(s / 16) % 4, e = s % 16, [root, ch] = BCH[bar], six = beat / 4;
      if (e % 4 === 0) kick(a, t, 1); if (e === 4 || e === 12) snare(a, t, .9);
      if (e % 4 === 2) { hat(a, t, 1, true); bass(a, t, root + 12, .9, six * 1.6, 600 + intensity * 900); } else if (e % 2) hat(a, t, .5);
      if (e % 4 === 0) bass(a, t, root, .7, six * 1.6, 500);
      keys(a, t, ch[[0, 1, 2, 1][e % 4]] + (e >= 8 ? 12 : 0), .55 + intensity * .4, six * 1.4);
      if (intensity > .35 || Math.floor(s / 32) % 2) { const n = HOOK[e]; if (n) lead(a, t, n - (bar === 1 ? 0 : bar === 3 ? 2 : 0), .8 + intensity * .4, six * 1.8); }
    }
    // suspense: low pulse pedal, ticking, ostinato climbing a semitone every bar, heartbeat
    function suspense(a, t, s, beat) {
      const bar = Math.floor(s / 16), e = s % 16, up = Math.min(bar, 6), six = beat / 4;
      if (e % 2 === 0) bass(a, t, 33 + (up >= 4 ? 1 : 0), .7 + intensity * .3, six * 1.5, 300 + intensity * 600);
      hat(a, t, e % 4 === 0 ? .9 : .45);
      if (e === 0 || e === 3) kick(a, t, e ? .6 : .9);
      if (e % 2 === 0) keys(a, t, [57, 60, 64, 65][(e / 2) % 4] + up, .5 + intensity * .5, six * 1.8);
      if (e === 0 && bar % 2 === 1) tone(a, t, 'sawtooth', mf(81 + up), .03 + intensity * .03, .5, beat * 3, 1500);
    }
    const THEMES = { lounge: { bpm: 96, sub: 2, fn: lounge, swing: true }, bonus: { bpm: 132, sub: 4, fn: bonus }, suspense: { bpm: 118, sub: 4, fn: suspense } };

    function loop() {
      timer = setTimeout(loop, 30);
      const a = ready(); if (!a || !theme) return;
      out(a); if (!melody) melody = Array.from({ length: 64 }, (_, i) => (i % 8 === 0 || Math.random() < .28) && i % 16 < 12 ? PENT[Math.floor(Math.random() * PENT.length)] : 0);
      const th = THEMES[theme], bpm = th.bpm * (theme === 'suspense' ? 1 + intensity * .25 : 1), beat = 60 / bpm, dur = beat / th.sub;
      if (nextT < a.currentTime) nextT = a.currentTime + .05;
      const target = (VOL[theme] * level) * (a.currentTime < duckUntil ? .35 : 1);
      if (Math.abs(bus.gain.value - target) > .01) bus.gain.setTargetAtTime(target, a.currentTime, .25);
      while (nextT < a.currentTime + .15) {
        let t = nextT; if (th.swing && step % 2 === 1) t += dur * .32;
        try { th.fn(a, t, step, beat); } catch (e) { if (!music.err) { music.err = 1; console.error("music", e); } }
        step++; nextT += dur;
      }
    }
    return {
      play(name, opts = {}) {
        if (opts.intensity != null) intensity = opts.intensity;
        if (name === theme) return;
        const a = ready(); if (!a) { theme = name; step = 0; if (!timer) loop(); return; }
        out(a);
        bus.gain.cancelScheduledValues(a.currentTime); bus.gain.setTargetAtTime(0, a.currentTime, .08);
        const go = () => { theme = name; step = 0; nextT = a.currentTime + .05; if (!timer) loop(); };
        theme ? setTimeout(go, 250) : go();
      },
      set intensity(v) { intensity = Math.max(0, Math.min(1, v)); },
      stop(fade = .6) { theme = null; clearTimeout(timer); timer = null; const a = ready(); if (a && bus) { bus.gain.cancelScheduledValues(a.currentTime); bus.gain.setTargetAtTime(0, a.currentTime, fade / 3); } },
      duck(secs = 2) { const a = ready(); if (a) duckUntil = a.currentTime + secs; },
      volume(v) { level = v; },
      get theme() { return theme; },
    };
  })();

  const api = {
    BUZZERS, play, buzzer, say, sample, tension, music, gallop, crowd, bugle, bell, gates, reelWhirr,
    chime(i) { if (ready()) sample('buzz-bell', { vol: .75, rate: [1, 1.12, 1.26, 1.335, 1.5, 1.68, 1.888, 2][i % 8] }); },
    preload(names) { if (ac) preload(names); else pendingList = pendingList.concat(names); },
    preloadAll() {
      api.preload(['slam', 'drum-hit', 'whoosh', 'pop', 'bubble', 'tick', 'correct', 'wrong', 'timeup', 'applause-small', 'applause-big', 'fireworks', 'fanfare', 'countup', 'sparkle',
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
