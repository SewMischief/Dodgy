import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { packField, unpackField } from './field.ts';
import { packEvent, unpackEvent, unpackText, watchEvent } from './link.ts';
import { TYPES } from './field.ts';

const b = (id: string, typeId: string, x: number, y: number, more = {}) => ({ id, typeId, x, y, rot: 30, orientation: 'upright' as const, ...more });
const pair = (id: string, typeId: string, x: number, y: number, more = {}) => [b(id, typeId, x, y, { twinId: id + '2', ...more }), b(id + '2', typeId, 150 - x, y, { rot: 150, flip: true, twinId: id, ...more })];
const layout = {
  bunkers: [
    ...pair('viper-id', 'temple', 12.4, 82, { name: 'Viper', name2: 'Cobra', pub: 'Back temple' }),
    ...pair('b', 'can', 12, 34, { name: 'Mamba' }),
    ...pair('c', 'maya', 32, 50, { name: 'Krait', pub: 'Old Viper' }),
    b('d', 'giantbrick', 75, 60, { pub: 'Middle' }),
  ],
  zones: [{ id: 'z', name: 'Adder', name2: 'Python', points: [1, 1, 9, 1, 9, 9], color: '#fff' }],
  name: 'SECRET layout', marks: [{ name: 'SECRET lane' }], notes: [{ text: 'SECRET note' }],
};
const tour = { id: 't', name: 'Open', createdAt: 1, updatedAt: 1, layoutId: 'l', teams: [{ id: 'a', name: 'A', players: [] }, { id: 'b', name: 'B', players: [] }], games: [{ round: 'R', a: 'a', b: 'b', sa: 0, sb: 0 }] };

test('our codes are nowhere in a link, whatever is on the layout', async () => {
  for (const scope of [{ game: 0 }, 'schedule', 'full'] as const) {
    const sent = await unpackText((await packEvent(watchEvent(tour, scope, layout as never))).slice(2));
    for (const code of ['viper', 'cobra', 'mamba', 'krait', 'adder', 'python', 'secret']) assert.ok(!sent.toLowerCase().includes(code), `${code} is in the ${JSON.stringify(scope)} link`);
    assert.ok(sent.includes('Back temple') && sent.includes('Middle'), 'the public names are');
  }
});

test('the field comes out of a link as it went in, both ends', async () => {
  const e = await unpackEvent('#' + (await packEvent(watchEvent(tour, { game: 0 }, layout as never))));
  const got = unpackField(e!.f!);
  assert.equal(e!.f!.b.length, 4, 'one row for each mirrored pair');
  for (const o of layout.bunkers) {
    const g = got.find((x) => x.typeId === o.typeId && Math.abs(x.x - o.x) < 0.11 && Math.abs(x.y - o.y) < 0.11)!;
    assert.deepEqual([g.rot, g.flip], [o.rot, !!(o as { flip?: boolean }).flip], o.id);
  }
  assert.deepEqual(got.filter((g) => g.pub).map((g) => g.pub), ['Back temple', 'Back temple', 'Middle']);
});

test('links from before the field still open, and a broken field is turned away', async () => {
  const old = watchEvent(tour, { game: 0 });
  assert.equal(old.f, undefined);
  assert.ok(await unpackEvent(await packEvent(old)));
  const f = packField(layout as never)!;
  for (const bad of [{ ...f, b: [[99, 0, 0, 0, 0, 0, 0]] }, { ...f, n: [[0, 'x'.repeat(99)]] }, { ...f, n: [[50, 'x']] }]) assert.equal(await unpackEvent(await packEvent({ ...old, f: bad as never })), null);
});

test('every bunker the app has can go in a link', () => {
  const ids = [...readFileSync(new URL('../lib/library.ts', import.meta.url), 'utf8').matchAll(/^\s*\{ id: '(\w+)'/gm)].map((m) => m[1]).filter((id) => id !== 'startbase');
  assert.ok(ids.length > 5);
  for (const id of ids) assert.ok(TYPES.includes(id), id);
});
