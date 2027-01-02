import assert from 'node:assert/strict';
import { test } from 'node:test';
import { avenue, opening, splitOf, thirdThere } from './opening.ts';
import { setBoxes } from './start.ts';

// each layout's bunkers up to its 50, from a team's own end
const at = (t: string) => t.split(' ').map((q) => { const [x, y] = q.split(',').map(Number); return { x, y }; });
const LAYOUTS = [
  at('11,60 12,35 12,82 22,98 23,23 32,50 37,18 38,102 41,70 50,14 52,28 53,104 57,92 57,74'),
  at('11,18 12,103 12,60 18,39 18,83 28,23 31,95 38,73 38,49 38,103 40,19 48,41 53,60 54,14 55,103'),
  at('12,41 12,78 18,97 18,20 28,60 28,34 32,104 33,18 38,82 42,42 47,14 49,106 51,84'),
];
let s = 1;
const random = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

test('five players split 2-1-2, 2-2-1, and 1-2-2, each at its own bunker, except at home', () => {
  for (const all of LAYOUTS) {
    const home = [...all].sort((a, b) => Math.hypot(a.x - 4, a.y - 60) - Math.hypot(b.x - 4, b.y - 60))[0], seen = new Set<string>();
    let empty = 0;
    for (let i = 0; i < 1500; i++) {
      const split = splitOf(null, random), runs = opening(all, home, split, 0.3, random), n = [0, 0, 0];
      for (const r of runs) n[avenue(r.at.y, r.at === home)]++;
      assert.deepEqual(n, split);
      seen.add(split.join('-'));
      const rest = runs.map((r) => r.at).filter((b) => b !== home);
      assert.equal(new Set(rest).size, rest.length);
      empty += +(rest.length === 5);
    }
    assert.deepEqual([...seen].sort(), ['1-2-2', '2-1-2', '2-2-1']);
    assert.ok(empty > 100 && empty < 500, `home is empty now and then: ${empty}`);
  }
});

test('with you on the team, there is room for you: never a third on your side', () => {
  for (const you of [0, 1, 2]) for (let i = 0; i < 200; i++) {
    const split = splitOf(you, random);
    assert.equal(split[0] + split[1] + split[2], 4);
    for (const go of you === 1 ? [0, 2] : [you]) assert.ok(split[go] <= 1, `you ${you}: ${split}`);
  }
});

test('a third one on a side is one too many, but never in the middle or at home', () => {
  const home = { x: 12, y: 41 }, d = (y: number) => ({ x: 30, y });
  assert.ok(thirdThere(d(20), [d(10), d(40), d(60)], home));
  assert.ok(thirdThere(d(90), [d(80), d(104), home], home));
  assert.ok(!thirdThere(d(20), [d(10), home, d(60)], home), 'home is on no side, wherever it is');
  assert.ok(!thirdThere(d(60), [d(50), d(70), d(65)], home));
  assert.ok(!thirdThere(home, [d(10), d(40)], home));
});

test('on a 1v1 layout, the avenues shrink with it', () => {
  setBoxes({ startBoxes: { left: { x: 36, y: 60 }, right: { x: 114, y: 60 } } });
  const b = { x: 60, y: 75 };
  assert.ok(thirdThere(b, [{ x: 50, y: 74 }, { x: 75, y: 76 }]) && !thirdThere(b, [{ x: 50, y: 74 }, { x: 75, y: 62 }]));
  setBoxes({});
  assert.equal(avenue(70), 1);
});
