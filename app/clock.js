'use strict';
// A pausable game clock shared by every game. Games use clock.now() and clock.setTimeout() instead of the
// real ones: pausing freezes now() and holds every pending timer, and resuming carries on exactly where it
// left off, so countdowns, races, bingo calls and slot spins all pick up from the same moment.
class Clock {
  constructor() { this.paused = false; this.pausedAt = 0; this.pausedTotal = 0; this.timers = new Map(); this.seq = 0; }
  now() { return (this.paused ? this.pausedAt : Date.now()) - this.pausedTotal; }
  setTimeout(fn, ms) {
    const id = ++this.seq, t = { fn, due: this.now() + Math.max(0, ms || 0), h: null };
    this.timers.set(id, t);
    if (!this.paused) this.arm(id, t);
    return id;
  }
  clearTimeout(id) { const t = id && this.timers.get(id); if (t) { clearTimeout(t.h); this.timers.delete(id); } }
  arm(id, t) { t.h = setTimeout(() => { this.timers.delete(id); t.fn(); }, Math.max(0, t.due - this.now())); }
  pause() { if (this.paused) return; this.paused = true; this.pausedAt = Date.now(); for (const t of this.timers.values()) clearTimeout(t.h); }
  resume() { if (!this.paused) return; this.pausedTotal += Date.now() - this.pausedAt; this.paused = false; for (const [id, t] of this.timers) this.arm(id, t); }
  get pausedFor() { return this.paused ? Date.now() - this.pausedAt : 0; }
}
module.exports = { Clock };
