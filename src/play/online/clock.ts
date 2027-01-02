// The room's clock, on this phone. Both phones run the game by it, so "when" means the same moment on each. Pure. Times are in milliseconds.
const FIRST = 5; // quick round trips before it can be trusted
const KEEP = 8, OLD = 60_000;
const EASE = 0.01; // a correction is at most 1% of the time that passes, so nobody sees it
const JUMP = 200; // but this far off, the phone slept, and it's put right at once

export class Clock {
  private trips: Array<{ trip: number; off: number; at: number }> = [];
  private off = NaN;
  private last = 0;
  ready = false;

  /** A round trip: this phone's clock when it asked, the room's clock when it answered, and this phone's clock when that came. The fastest trip is closest to the truth. */
  add(asked: number, room: number, now: number) {
    this.trips = [...this.trips.filter((t) => now - t.at < OLD), { trip: now - asked, off: room - (asked + now) / 2, at: now }].slice(-KEEP);
    if (this.trips.length >= FIRST) this.ready = true;
  }

  private get best() {
    return this.trips.reduce((a, b) => (b.trip < a.trip ? b : a));
  }

  /** The fastest round trip lately. */
  get trip() {
    return this.trips.length ? this.best.trip : NaN;
  }

  /** The room's time. It never runs backward, and never skips unless it was far off. */
  at(now: number): number {
    if (!this.trips.length) return now;
    const d = this.best.off - this.off, most = Math.max(0, now - this.last) * EASE;
    this.off = Math.abs(d) < JUMP ? this.off + Math.min(most, Math.max(-most, d)) : this.best.off;
    this.last = Math.max(this.last, now);
    return now + this.off;
  }
}
