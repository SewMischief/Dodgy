import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHomeBg } from './homeBg.ts';

test("Home's background is the active tournament unless something else was picked (B6)", () => {
  assert.deepEqual(parseHomeBg(null), { kind: 'event' });
  assert.deepEqual(parseHomeBg('nonsense'), { kind: 'event' });
  assert.deepEqual(parseHomeBg('{"kind":"layout","id":"wc26"}'), { kind: 'layout', id: 'wc26' });
  assert.deepEqual(parseHomeBg('{"kind":"layout"}'), { kind: 'event' }, 'a layout with no id falls back');
  assert.deepEqual(parseHomeBg('{"kind":"slides"}'), { kind: 'slides', name: 'My slides' });
  assert.deepEqual(parseHomeBg('{"kind":"picture"}'), { kind: 'picture' });
});
