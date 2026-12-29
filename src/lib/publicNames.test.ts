import { test } from 'node:test';
import assert from 'node:assert/strict';
import { codesOn, hasCode, pickedName, plainNames, setPub } from './publicNames.ts';

const b = (id: string, typeId: string, x: number, y = 10, more = {}) => ({ id, typeId, x, y, rot: 0, orientation: 'upright' as const, ...more });

test('plain names count from each end, the baby Dorito counts, and the 50 says so', () => {
  const n = plainNames([b('a', 'dorito', 22), b('b', 'babydorito', 37), b('c', 'dorito', 50), b('d', 'dorito', 128), b('e', 'dorito', 100), b('f', 'giantbrick', 75), b('g', 'clover', 53), b('h', 'startbase', 2)]);
  assert.deepEqual(Object.fromEntries(n), { a: 'Dorito 1', b: 'Dorito 2', c: 'Dorito 3', d: 'Dorito 1', e: 'Dorito 2', f: 'Brick 50', g: 'Clover' });
});

test('a public name with one of our codes in it is never used', () => {
  const codes = codesOn({ bunkers: [b('a', 'can', 10, 10, { name: 'Viper', name2: 'Blue-Bird' })], zones: [{ id: 'z', name: 'Alley', points: [], color: '#fff' }] });
  for (const bad of ['viper', 'The VIPER can', 'blue bird', 'Bluebird', 'Alley 2', 'Vipers', 'Viperpit', 'V-iper', 'V iper', 'Vipér', 'Blue']) assert.ok(hasCode(bad, codes), bad);
  for (const [code, name] of [['Bluebird', 'Blue Bird'], ['The Viper', 'Viper'], ['Viper Can', 'Viper'], ['Viper 2', 'Viper'], ['Vipér', 'Viper'], ['Vipers', 'Viper'], ['Yellow tower', 'Yellow'], ['Middle brick', 'Middle'], ['Center wedge', 'Center wedge'], ['D1', 'd 1'], ['D1', 'Old D1']]) assert.ok(hasCode(name, [code]), `${name} for ${code}`);
  for (const [code, name] of [['Middle brick', 'Brick'], ['Center wedge', 'Back wedge'], ['Viper 2', 'Temple 2'], ['Viper Can', 'Back can'], ['D1', 'Dorito 1'], ['Candy', 'Mini can'], ['Viper', '']]) assert.ok(!hasCode(name, [code]), `${name} is fine with ${code}`);
  assert.equal(pickedName({ pub: 'Old Viper' }, codes), undefined);
  assert.equal(pickedName({ pub: ' Back can ' }, codes), 'Back can');
  assert.equal(pickedName({ pub: '  ' }, codes), undefined);
});

test('a public name goes on both ends, and never touches our code', () => {
  const l = setPub({ bunkers: [b('a', 'can', 10, 10, { name: 'Viper', twinId: 'b' }), b('b', 'can', 140, 10, { name: 'Cobra', twinId: 'a' }), b('c', 'can', 40)], zones: [] }, 'b', 'Back can');
  assert.deepEqual(l.bunkers.map((x) => [x.name, x.pub]), [['Viper', 'Back can'], ['Cobra', 'Back can'], [undefined, undefined]]);
  assert.deepEqual(setPub(l, 'a', 'Old Viper').bunkers.map((x) => x.pub), [undefined, undefined, undefined], 'one with a code in it is never saved');
});
