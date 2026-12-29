import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanSkips, gameSkips, hasSkip, idsIn, PARTS, picksIn, skipText, without, type Content } from './parts.ts';

const partsIn = (c: Content) => Object.fromEntries(PARTS.map((p) => [p, idsIn(c, p).length]).filter(([, n]) => n));

const plan = (tag: string): Content => ({
  bunkers: [
    { id: tag, typeId: 'can', x: 5, y: 60, rot: 0, orientation: 'upright', name: tag + ' home', nameAt: { x: 1, y: 1, rot: 0 } },
    { id: tag + '2', typeId: 'can', x: 9, y: 9, rot: 0, orientation: 'upright' },
  ] as Content['bunkers'],
  zones: [{ id: tag, name: tag, points: [0, 0, 1, 1, 2, 0], color: '#fff' }],
  marks: (['breakout', 'lane', 'bounce'] as const).map((layer) => ({ id: tag + layer, layer, points: [0, 0, 5, 5] })),
  notes: [{ id: tag, text: tag, at: 1, team: true }],
  breakouts: [{ id: tag, name: tag, slots: [] }],
});

test('leaving a part out takes all of it and nothing else', () => {
  assert.deepEqual(partsIn(plan('a')), { breakouts: 2, lanes: 1, bounces: 1, zones: 1, names: 1, notes: 1 });
  for (const p of PARTS) {
    const { [p]: _gone, ...rest } = partsIn(plan('a'));
    assert.deepEqual(partsIn(without(plan('a'), [p])), rest);
  }
  const bare = without(plan('a'), [...PARTS]);
  assert.deepEqual(bare.bunkers.map((b) => [b.x, b.y]), [[5, 60], [9, 9]]);
  assert.ok(!JSON.stringify(bare).includes('home'));
});

test('kept parts come whole from the other plan, bunker names by where they stand', () => {
  const c = without(plan('a'), ['names', 'lanes', 'breakouts'], plan('b'));
  assert.deepEqual(c.bunkers.map((b) => b.name), ['b home', undefined]);
  assert.deepEqual(c.marks.map((m) => m.id).sort(), ['abounce', 'bbreakout', 'blane']);
  assert.equal(c.breakouts[0].id, 'b');
  assert.equal(c.zones[0].id, 'a');
});

test('one thing left out takes only that one, or the other plan’s copy of it', () => {
  const two = { ...plan('a'), marks: [...plan('a').marks, ...plan('c').marks] };
  assert.deepEqual(without(two, ['lanes:alane']).marks.map((m) => m.id), ['abreakout', 'abounce', 'cbreakout', 'clane', 'cbounce']);
  assert.deepEqual(without(two, ['breakouts:a']).breakouts, []);
  const theirs = { ...plan('b'), marks: [{ id: 'alane', layer: 'lane' as const, points: [9, 9, 8, 8] }] };
  const kept = without(two, ['lanes:alane', 'lanes:clane'], theirs).marks.filter((m) => m.layer === 'lane');
  assert.deepEqual(kept, theirs.marks, 'theirs stays, and one they never had doesn’t go');
  assert.ok(hasSkip(two, 'lanes:clane') && !hasSkip(two, 'lanes:gone') && !hasSkip(two, 'zones:alane'));
});

test('each thing to pick says what it is', () => {
  const names = picksIn(plan('a'), () => 'Can').map((p) => `${p.skip} ${p.name}`);
  assert.deepEqual(names, ['breakouts:abreakout To Can', 'breakouts:a a', 'lanes:alane To Can', 'bounces:abounce To Can', 'zones:a a', 'notes:a a']);
});

test('what’s left out reads well, and unknown things are dropped', () => {
  assert.equal(skipText(['zones', 'notes']), 'zones and team notes');
  assert.equal(skipText(['notes:1', 'lanes:1', 'lanes:2', 'zones']), '2 shooting lanes, zones, and 1 team note');
  assert.deepEqual(cleanSkips(['notes', 'other', 'other:1', 5, 'lanes:x']), ['notes', 'lanes:x']);
  assert.deepEqual(cleanSkips('notes'), []);
});

test('replacing the Game plan never erases a part you switched off or didn’t draw (found by the check of PR 294)', () => {
  const lane = (id: string) => ({ id, layer: 'lane' as const, points: [0, 0, 5, 5] });
  const game = { ...plan('g'), marks: [lane('A'), lane('B'), lane('C')] };
  const mine: Content = { ...plan('m'), bunkers: plan('m').bunkers.map(({ name: _n, ...b }) => b), marks: [lane('D'), lane('E')], zones: [] };
  const save = (out: Parameters<typeof gameSkips>[1]) => without(mine, gameSkips(mine, out, true), game);
  const lanes = (c: Content) => c.marks.map((m) => m.id).join('');

  assert.equal(lanes(save(['lanes:D', 'lanes:E'])), 'ABC', 'switched off one by one is the same as all at once');
  assert.equal(lanes(save(['lanes'])), 'ABC');
  assert.equal(lanes(save(['lanes:D'])), 'E', 'with some on, the lanes are replaced, and the question says so');
  assert.deepEqual(save([]).zones, game.zones, 'no zones here: its own stay');
  assert.deepEqual(save(['names']).bunkers.map((b) => b.name), ['g home', undefined]);
  assert.deepEqual(save([]).bunkers.map((b) => b.name), ['g home', undefined], 'no names here: its own stay');

  // On the Game plan's own copy, deleting the last zone does take it away.
  assert.deepEqual(gameSkips(mine, [], false), []);
});

test('a plan sent without our codes can’t carry a public name that gives one away', () => {
  const c = plan('a');
  c.bunkers[0] = { ...c.bunkers[0], name: 'Viper', pub: 'Old Viper' };
  c.bunkers[1] = { ...c.bunkers[1], pub: 'Back can' };
  assert.deepEqual(without(c, ['names']).bunkers.map((b) => b.pub), [undefined, 'Back can']);
  // Nor one that gives away a zone's.
  c.zones[0].name = 'Adder';
  c.bunkers[1].pub = 'Adder can';
  assert.equal(without(c, ['zones']).bunkers[1].pub, undefined);
  assert.equal(without(c, []).bunkers[1].pub, 'Adder can', 'a whole plan still has its codes to check against');
});
