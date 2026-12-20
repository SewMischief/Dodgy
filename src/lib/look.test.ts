import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOOKS, lookById, toLodgeDay } from './look.ts';
import type { Settings } from './types.ts';

test('Lodge day is first in every theme list, and the default (Goldy, pick J)', () => {
  assert.equal(LOOKS[0].id, 'lodgeday');
  assert.equal(lookById(undefined).id, 'lodgeday');
  assert.equal(lookById('clear').id, 'clear', 'Clear is still there to pick');
});

test('everyone moves to Lodge day once, with its bunker colors', () => {
  const out = toLodgeDay({ viewStyle: 'blaze', bodyColor: '#000000', capColor: '#111111' } as Settings);
  const d = lookById('lodgeday');
  assert.deepEqual([out.viewStyle, out.bodyColor, out.capColor], ['lodgeday', d.body, d.cap]);
});

test('themes are Lodge day, Clear, Lodge, and the four outdoor ones; Standard, Linen, and Blaze are retired (Goldy, Dec 20)', () => {
  assert.deepEqual(LOOKS.map((l) => l.id), ['lodgeday', 'clear', 'lodge', 'sunmax', 'dbs', 'eink', 'whiteblack']);
  assert.equal(lookById('standard').id, 'lodgeday');
  assert.equal(lookById('linen').id, 'lodgeday');
  assert.equal(lookById('blaze').id, 'dbs', "Blaze's orange and black opens as DBS tribute");
  assert.equal(lookById('dbs').body, '#ff7a00', 'DBS orange bunkers');
  assert.equal(lookById('whiteblack').body, '#f5f5f5', 'white bunkers');
});
