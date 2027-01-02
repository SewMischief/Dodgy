// Every update goes to the other phone by two roads at once: straight there, which is faster but can lose some, and by the relay, which never does, but can get stuck for a moment.
// Out decides what goes on each, and In lets each one count once. Pure, so it can be tested without a network.
import { pack, unpack, type Update } from './wire.ts';

const join = (l: Uint8Array[]) => {
  const all = new Uint8Array(l.reduce((n, b) => n + b.length, 0));
  l.reduce((at, b) => (all.set(b, at), at + b.length), 0);
  return all;
};

export class Out {
  private last: Uint8Array[] = [];
  /** What the relay hasn't had yet. */
  private held: Array<{ b: Uint8Array; keep: boolean }> = [];

  /** clear: the other phone gets nearly everything by the direct road. free: the relay's link can take more now. */
  add(u: Update, clear: boolean, free: boolean): { direct: Uint8Array; relay: Uint8Array | null } {
    const b = pack(u), keep = u.shots.length + u.calls.length > 0;
    this.last = [...this.last, b].slice(-3);
    this.held.push({ b, keep });
    const direct = join(this.last);
    // A move that waited is no use to anyone. A shot is.
    if (!free) this.held = this.held.filter((h, i) => h.keep || i === this.held.length - 1).slice(-60);
    if (!free || (clear && this.held.length < 3 && !this.held.some((h) => h.keep))) return { direct, relay: null };
    const relay = join([...this.held.map((h) => h.b).filter((x) => !this.last.includes(x)), ...this.last]);
    this.held = [];
    return { direct, relay };
  }
}

const LATELY = 1000, MOST = 400;

export class In {
  /** The newest updates: when each one first came, by which road, and whether the direct road brought it too. */
  private seen = new Map<number, { at: number; direct: boolean; first: 'direct' | 'relay' }>();

  /** What's new in a packet, for the page that's open on the other phone now. */
  take(b: Uint8Array, direct: boolean, gen: number, now: number): Update[] {
    return unpack(b).filter((u) => {
      if (u.gen !== gen) return false;
      const id = gen * 65536 + u.seq, was = this.seen.get(id); // a page that loads again counts from 1 again
      if (was) {
        was.direct ||= direct;
        return false;
      }
      this.seen.set(id, { at: now, direct, first: direct ? 'direct' : 'relay' });
      if (this.seen.size > MOST) this.seen.delete(this.seen.keys().next().value!);
      return true;
    });
  }

  private lately(now: number) {
    return [...this.seen.values()].filter((s) => now - s.at < LATELY);
  }

  /** The direct road brings nearly everything. */
  clear(now: number): boolean {
    const l = this.lately(now);
    return l.length >= 5 && l.filter((s) => s.direct).length >= l.length * 0.8;
  }

  /** Which road brings most of it first, or null when nothing comes. */
  road(now: number): 'direct' | 'relay' | null {
    const l = this.lately(now);
    return !l.length ? null : l.filter((s) => s.first === 'direct').length * 2 > l.length ? 'direct' : 'relay';
  }
}
