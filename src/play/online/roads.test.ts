import assert from 'node:assert/strict';
import { test } from 'node:test';
import { In, Out } from './roads.ts';
import { unpack, type Move, type Update } from './wire.ts';

const move = { x: 10, y: 20, a: 0, pi: 0, lx: 0, ly: 0, vx: 0, vy: 0, lift: 0, sunk: 0, step: 0, tk: 0, tw: 0, cr: 0, sw: 0, dive: 0, slide: 0, glide: 0, sT: 0, rise: 0, l0: 0, air: 0, arc: 0, rl: 0, st: 1, out: false, left: false, gun: false, full: false, hk: 0 } satisfies Move;
const update = (seq: number, more: Partial<Update> = {}): Update => ({ gen: 3, seq, k: 1000 + seq * 2, point: 1, clear: false, move, shots: [], calls: [], ...more });
const shot = { id: 1, k: 1000, x: 1, y: 2, z: 3, vx: 1, vy: 0, vz: 0, paint: 1 };
const seqs = (b: Uint8Array | null) => (b ? unpack(b).map((u) => u.seq) : null);

test('the direct road gets each update with the two before it, so one lost packet loses nothing', () => {
  const o = new Out();
  assert.deepEqual([1, 2, 3, 4].map((n) => seqs(o.add(update(n), false, true).direct)), [[1], [1, 2], [1, 2, 3], [2, 3, 4]]);
});

test('the relay gets every update at once, with the two before it, for when one of its sockets is stuck. While the direct road is clear, it gets three at a time', () => {
  const o = new Out();
  assert.deepEqual([1, 2, 3, 4].map((n) => seqs(o.add(update(n), false, true).relay)), [[1], [1, 2], [1, 2, 3], [2, 3, 4]]);
  assert.deepEqual([5, 6, 7, 8, 9].map((n) => seqs(o.add(update(n), true, true).relay)), [null, null, [5, 6, 7], null, null]);
});

test('a shot never waits for the next two', () => {
  const o = new Out();
  assert.equal(o.add(update(1), true, true).relay, null);
  assert.deepEqual(seqs(o.add(update(2, { shots: [shot] }), true, true).relay), [1, 2]);
});

test('while the relay is stuck, all but the newest move are dropped, and shots are kept until it’s back', () => {
  const o = new Out();
  for (let n = 1; n <= 50; n++) assert.equal(o.add(update(n, n === 10 ? { shots: [shot] } : {}), false, false).relay, null);
  assert.deepEqual(seqs(o.add(update(51), false, true).relay), [10, 49, 50, 51]);
  assert.deepEqual(seqs(o.add(update(52), false, true).relay), [50, 51, 52]);
});

/** Both roads bring the same updates, and the packets look as Out makes them. */
const packets = (from: number, to: number) => {
  const o = new Out(), l: Uint8Array[] = [];
  for (let n = from; n <= to; n++) l.push(o.add(update(n), false, true).direct);
  return l;
};

test('an update counts once, whichever road brings it first', () => {
  const i = new In(), l = packets(1, 5);
  assert.deepEqual(i.take(l[1], true, 3, 0).map((u) => u.seq), [1, 2]);
  assert.deepEqual(i.take(l[0], false, 3, 1).map((u) => u.seq), []);
  assert.deepEqual(i.take(l[4], true, 3, 2).map((u) => u.seq), [3, 4, 5]);
  assert.deepEqual(i.take(l[4], false, 3, 2).map((u) => u.seq), []);
});

test('updates from before they reloaded don’t count', () => {
  const i = new In();
  assert.equal(i.take(packets(1, 1)[0], true, 4, 0).length, 0);
  assert.equal(i.take(packets(1, 1)[0], true, 3, 0).length, 1);
});

test('a page that loads again counts from 1 again, and nothing it says is taken for a repeat', () => {
  const i = new In(), again = new Out();
  for (const b of packets(1, 30)) i.take(b, false, 3, 0);
  const l = [1, 2, 3].map((n) => i.take(again.add(update(n, { gen: 4 }), false, true).relay!, false, 4, 1000).map((u) => u.seq));
  assert.deepEqual(l, [[1], [2], [3]]);
});

test('the count wraps around after 65,535 without losing one', () => {
  const i = new In();
  let n = 0;
  for (let s = 65_400; s < 65_700; s++) n += i.take(packets(s % 65_536, s % 65_536)[0], true, 3, s * 33).length;
  assert.equal(n, 300);
  for (let s = 0; s < 66_000; s += 1) n += i.take(packets(s % 65_536, s % 65_536)[0], true, 3, (65_700 + s) * 33).length;
  assert.ok(n > 300 + 65_000);
});

test('it says whether the direct road brings nearly everything, and which road is faster', () => {
  const i = new In();
  assert.equal(i.clear(0), false);
  assert.equal(i.road(0), null);
  const l = packets(1, 90);
  for (let n = 0; n < 30; n++) i.take(l[n], false, 3, n * 33);
  assert.equal(i.clear(990), false);
  assert.equal(i.road(990), 'relay');
  for (let n = 30; n < 90; n++) {
    i.take(l[n], true, 3, n * 33);
    i.take(l[n], false, 3, n * 33 + 20);
  }
  assert.equal(i.clear(90 * 33), true);
  assert.equal(i.road(90 * 33), 'direct');
  assert.equal(i.clear(90 * 33 + 3000), false, 'and not when it has gone quiet');
});
