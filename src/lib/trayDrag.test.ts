import { test } from 'node:test';
import assert from 'node:assert/strict';
import { endsOnCancel } from './trayDrag.ts';

test('a cancelled touch ends a tray drag even mid-drag, so no bunker picture is left stuck on screen', () => {
  const d = { typeId: 'dorito', sx: 0, sy: 0, active: true, id: 7 };
  assert.equal(endsOnCancel(d, 7), true);
  assert.equal(endsOnCancel({ ...d, active: false }, 7), true);
  assert.equal(endsOnCancel(d, 8), false, 'another finger leaves it alone');
  assert.equal(endsOnCancel(null, 7), false);
});
