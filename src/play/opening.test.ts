import assert from 'node:assert/strict';
import { test } from 'node:test';
import { opening } from './opening.ts';

// World Cup 2026, from a team's own end: x, y, height
const all = [[11, 60, 6.2], [12, 35, 5.9], [12, 82, 5.1], [22, 98, 5.1], [23, 23, 7], [32, 50, 7.2], [37, 18, 5], [38, 102, 6.2], [41, 70, 5], [50, 14, 7], [52, 28, 7.2], [53, 104, 4], [67, 14, 7]].map(([x, y, h]) => ({ x, y, h }));
const home = all[0], god = all[2];
let s = 1;
const random = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const many = (n: number, big: number) => Array.from({ length: 2000 }, () => opening(all, home, n, big, random));

test('every break has somebody at home and at God, one or two at home, and nobody else shares', () => {
  for (const L of many(5, 1.1)) {
    assert.equal(L.length, 5);
    const at = L.map((o) => o.at);
    assert.ok(at.includes(god));
    assert.ok([1, 2].includes(at.filter((b) => b === home).length));
    const rest = at.filter((b) => b !== home);
    assert.equal(new Set(rest).size, rest.length);
  }
});

test('nobody, one, or two make a big run, and nobody goes past the 50', () => {
  const L = many(5, 1.1), n = L.map((l) => l.filter((o) => o.big).length);
  assert.ok(Math.max(...n) <= 2);
  const mean = n.reduce((a, b) => a + b) / n.length;
  assert.ok(mean > 0.9 && mean < 1.3, `${mean}`);
  for (const l of L) for (const o of l) assert.ok(o.at.x < 58 && (o.big || o.at.x < 34));
});

test('with three players it is God, home, and one more', () => {
  for (const L of many(3, 1.1)) assert.ok(L.length === 3 && L.some((o) => o.at === home) && L.some((o) => o.at === god));
});
