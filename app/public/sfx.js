// Quiz Showdown sound effects: all synthesised with Web Audio, no files needed.
window.SFX = (function () {
  let ac = null, master = null;
  let volume = 0.9;

  function ctx() {
    if (!ac) {
      try {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        master = ac.createGain();
        master.gain.value = volume;
        const comp = ac.createDynamicsCompressor();
        master.connect(comp).connect(ac.destination);
      } catch (e) { return null; }
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function ready() { const a = ctx(); return a && a.state === 'running' ? a : null; }

  // ---------- building blocks ----------
  function osc(a, { type = 'sine', f = 440, t = 0, d = .3, v = .3, to = null, curve = 'exp', vib = 0, vibRate = 6, attack = .005, out = master }) {
    const t0 = a.currentTime + t;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t0);
    if (to != null) {
      if (curve === 'exp') o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + d);
      else o.frequency.linearRampToValueAtTime(to, t0 + d);
    }
    if (vib) {
      const l = a.createOscillator(), lg = a.createGain();
      l.frequency.value = vibRate; lg.gain.value = vib;
      l.connect(lg).connect(o.frequency); l.start(t0); l.stop(t0 + d + .05);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(v, t0 + attack);
    g.gain.setValueAtTime(v, t0 + Math.max(attack, d * .6));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    o.connect(g).connect(out);
    o.start(t0); o.stop(t0 + d + .05);
    return { o, g };
  }
  function noise(a, { t = 0, d = .3, v = .3, type = 'bandpass', f = 1000, q = 1, to = null }) {
    const t0 = a.currentTime + t;
    const len = Math.ceil(a.sampleRate * d), buf = a.createBuffer(1, len, a.sampleRate), ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    const s = a.createBufferSource(), fl = a.createBiquadFilter(), g = a.createGain();
    fl.type = type; fl.frequency.setValueAtTime(f, t0); fl.Q.value = q;
    if (to) fl.frequency.exponentialRampToValueAtTime(to, t0 + d);
    g.gain.setValueAtTime(v, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    s.buffer = buf; s.connect(fl).connect(g).connect(master); s.start(t0);
  }
  function filtered(a, type, f, q) { const fl = a.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q || 1; fl.connect(master); setTimeout(() => { try { fl.disconnect(); } catch (e) {} }, 3000); return fl; }

  // ---------- wacky buzzers (one per player, Buzz! style) ----------
  const BUZZERS = {
    honk: { name: 'Clown honk', emoji: '🤡', play(a) {
      const lp = filtered(a, 'lowpass', 1800, 4);
      osc(a, { type: 'sawtooth', f: 330, d: .16, v: .35, out: lp });
      osc(a, { type: 'sawtooth', f: 415, d: .16, v: .3, out: lp });
      osc(a, { type: 'sawtooth', f: 330, t: .2, d: .28, v: .35, out: lp, to: 300 });
      osc(a, { type: 'sawtooth', f: 415, t: .2, d: .28, v: .3, out: lp, to: 380 });
    } },
    quack: { name: 'Duck', emoji: '🦆', play(a) {
      for (let i = 0; i < 2; i++) {
        const bp = filtered(a, 'bandpass', 1200, 6);
        osc(a, { type: 'sawtooth', f: 520, t: i * .2, d: .15, v: .6, to: 380, out: bp });
        const bp2 = filtered(a, 'bandpass', 2600, 8);
        osc(a, { type: 'square', f: 520, t: i * .2, d: .12, v: .15, to: 400, out: bp2 });
      }
    } },
    boing: { name: 'Boing', emoji: '🪀', play(a) {
      osc(a, { type: 'sine', f: 150, d: .6, v: .5, to: 520, curve: 'exp', vib: 60, vibRate: 18 });
      osc(a, { type: 'triangle', f: 300, d: .5, v: .15, to: 900, vib: 80, vibRate: 18 });
    } },
    airhorn: { name: 'Air horn', emoji: '📯', play(a) {
      const lp = filtered(a, 'lowpass', 3000, 1);
      [466, 470, 587, 698].forEach(f => osc(a, { type: 'sawtooth', f, d: .7, v: .14, vib: 4, vibRate: 7, attack: .02, out: lp }));
    } },
    slide: { name: 'Slide whistle', emoji: '🎺', play(a) {
      osc(a, { type: 'sine', f: 500, d: .25, v: .3, to: 1600, curve: 'lin', vib: 10 });
      osc(a, { type: 'sine', f: 1600, t: .25, d: .35, v: .3, to: 400, curve: 'lin', vib: 10 });
    } },
    bell: { name: 'Bike bell', emoji: '🔔', play(a) {
      for (const t of [0, .14]) {
        osc(a, { type: 'sine', f: 2100, t, d: .5, v: .25 });
        osc(a, { type: 'sine', f: 2650, t, d: .4, v: .12 });
        osc(a, { type: 'sine', f: 4300, t, d: .2, v: .05 });
      }
    } },
    laser: { name: 'Laser', emoji: '🔫', play(a) {
      for (let i = 0; i < 3; i++) osc(a, { type: 'square', f: 1800, t: i * .11, d: .1, v: .15, to: 200 });
    } },
    moo: { name: 'Cow', emoji: '🐮', play(a) {
      const lp = filtered(a, 'lowpass', 700, 6);
      osc(a, { type: 'sawtooth', f: 110, d: .9, v: .6, to: 90, vib: 3, vibRate: 5, attack: .1, out: lp });
      osc(a, { type: 'sawtooth', f: 111, d: .9, v: .4, to: 92, attack: .1, out: lp });
    } },
    jingle: { name: 'Sleigh bells', emoji: '🛷', play(a) {
      for (let i = 0; i < 7; i++) {
        noise(a, { t: i * .07, d: .12, v: .35, type: 'highpass', f: 6000 });
        osc(a, { type: 'sine', f: 3800 + (i % 3) * 400, t: i * .07, d: .12, v: .05 });
      }
    } },
    raspberry: { name: 'Raspberry', emoji: '😝', play(a) {
      const lp = filtered(a, 'lowpass', 900, 2);
      osc(a, { type: 'sawtooth', f: 95, d: .55, v: .5, vib: 25, vibRate: 32, to: 70, out: lp });
      noise(a, { d: .5, v: .12, type: 'lowpass', f: 500 });
    } },
    cuckoo: { name: 'Cuckoo', emoji: '🐦', play(a) {
      osc(a, { type: 'sine', f: 784, d: .2, v: .4 });
      osc(a, { type: 'sine', f: 622, t: .25, d: .3, v: .4 });
    } },
    doot: { name: 'Doot doot', emoji: '🎷', play(a) {
      const lp = filtered(a, 'lowpass', 2200, 2);
      [0, .18].forEach((t, i) => {
        osc(a, { type: 'sawtooth', f: i ? 349 : 262, t, d: .16, v: .3, out: lp, attack: .01 });
        osc(a, { type: 'square', f: i ? 698 : 523, t, d: .16, v: .08, out: lp });
      });
    } },
  };

  function buzzer(id, opts = {}) {
    const a = ready(); if (!a) return;
    const b = BUZZERS[id] || BUZZERS.honk;
    if (opts.quiet) {
      const prev = master.gain.value; master.gain.value = volume * .45;
      b.play(a);
      setTimeout(() => { master.gain.value = prev; }, 900);
    } else b.play(a);
  }

  // ---------- game show effects ----------
  const FX = {
    pop(a) { osc(a, { type: 'sine', f: 600, d: .12, v: .35, to: 1200 }); },
    join(a) { osc(a, { type: 'triangle', f: 523, d: .12, v: .3 }); osc(a, { type: 'triangle', f: 784, t: .09, d: .2, v: .3 }); osc(a, { type: 'triangle', f: 1046, t: .18, d: .25, v: .2 }); },
    whoosh(a) { noise(a, { d: .45, v: .4, type: 'bandpass', f: 300, to: 4000, q: 2 }); },
    sting(a) {
      [392, 523, 659, 784].forEach((f, i) => osc(a, { type: 'square', f, t: i * .08, d: .22, v: .1 }));
      [1046, 1318].forEach(f => osc(a, { type: 'triangle', f, t: .34, d: .8, v: .16, vib: 6 }));
      noise(a, { t: .34, d: .6, v: .12, type: 'highpass', f: 7000 });
    },
    question(a) { osc(a, { type: 'sine', f: 400, d: .18, v: .25, to: 800 }); osc(a, { type: 'sine', f: 800, t: .15, d: .2, v: .2 }); },
    tick(a) { osc(a, { type: 'square', f: 1400, d: .04, v: .08 }); },
    tock(a) { osc(a, { type: 'square', f: 900, d: .05, v: .1 }); },
    correct(a) { [523, 659, 784, 1046].forEach((f, i) => osc(a, { type: 'triangle', f, t: i * .07, d: .25, v: .25 })); osc(a, { type: 'sine', f: 2093, t: .28, d: .4, v: .08 }); },
    wrong(a) { osc(a, { type: 'sawtooth', f: 196, d: .3, v: .2, to: 185 }); osc(a, { type: 'sawtooth', f: 147, t: .28, d: .55, v: .22, to: 110 }); },
    timeup(a) { [0, .12, .24].forEach(t => osc(a, { type: 'square', f: 880, t, d: .08, v: .12 })); osc(a, { type: 'square', f: 440, t: .4, d: .4, v: .15 }); },
    drumroll(a) { for (let i = 0; i < 22; i++) noise(a, { t: i * .045, d: .06, v: .12 + i * .012, type: 'bandpass', f: 220, q: .8 }); noise(a, { t: 1.0, d: .5, v: .5, type: 'lowpass', f: 300 }); },
    bombTick(a) { osc(a, { type: 'square', f: 1000, d: .035, v: .09 }); },
    boom(a) {
      noise(a, { d: 1.8, v: 1, type: 'lowpass', f: 900, to: 80 });
      osc(a, { type: 'sine', f: 90, d: 1.2, v: .8, to: 30 });
      osc(a, { type: 'sawtooth', f: 60, d: .6, v: .3, to: 25 });
    },
    fanfare(a) {
      const n = [[523, 0, .14], [523, .15, .14], [523, .3, .14], [659, .45, .3], [784, .78, .14], [659, .93, .14], [784, 1.08, .14], [1046, 1.23, .9]];
      n.forEach(([f, t, d]) => { osc(a, { type: 'sawtooth', f, t, d, v: .1 }); osc(a, { type: 'square', f: f / 2, t, d, v: .05 }); });
      noise(a, { t: 1.23, d: 1, v: .15, type: 'highpass', f: 6000 });
    },
    score(a) { for (let i = 0; i < 6; i++) osc(a, { type: 'square', f: 900 + i * 120, t: i * .04, d: .05, v: .06 }); },
    streak(a) { [659, 784, 988, 1318].forEach((f, i) => osc(a, { type: 'square', f, t: i * .05, d: .1, v: .08 })); },
  };

  function play(name) { const a = ready(); if (a && FX[name]) FX[name](a); }

  return {
    BUZZERS, play, buzzer,
    unlock() { const a = ctx(); return !!(a && a.state === 'running'); },
    get unlocked() { return !!(ac && ac.state === 'running'); },
    setVolume(v) { volume = v; if (master) master.gain.value = v; },
  };
})();
