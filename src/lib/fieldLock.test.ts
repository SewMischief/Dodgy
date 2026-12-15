import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fieldLocked, lockMessage } from './fieldLock.ts';

test('A saved field that an event uses is locked; free or unsaved fields are not', () => {
  assert.equal(fieldLocked({ eventId: 'e1', savedAt: 5 }), true);
  assert.equal(fieldLocked({ eventId: 'e1' }), false);
  assert.equal(fieldLocked({ savedAt: 5 }), false);
});

test('The unlock message names the event and promises the layers stay put', () => {
  const m = lockMessage({ event: { name: 'World Cup 2026' } } as never);
  assert.match(m, /^World Cup 2026 uses this field/);
  assert.match(m, /every lane, breakout, and name stays where it is/);
});
