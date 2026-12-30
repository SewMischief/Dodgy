import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';

const { codeToLayout, layoutToCode } = await import('./share.ts');

const l = { id: 'a', name: 'My field', createdAt: 1, updatedAt: 1, bunkers: [], zones: [], marks: [{ id: 'm', layer: 'lane' as const, points: [6, 60, 105, 20] }] };
const { plainMarks } = await import('./marks.ts');

test('a layout code opens with everything on it', () => {
  const back = codeToLayout(layoutToCode(l));
  assert.equal(back.name, 'My field');
  assert.deepEqual(plainMarks(back.marks), l.marks);
});

// Field Day check (Dec 29): "hello" said Unexpected token 'h', "hello" is not valid JSON, and others said "Dodgy layout".
test('a code that isn’t one gets a plain message, in Dodgy and Field Day', () => {
  for (const bad of ['', 'hello', 'DODGY1:', 'DODGY1:%%%', layoutToCode(l).slice(0, -20), '{"bunkers":1}', 'null', '[1]'])
    assert.throws(() => codeToLayout(bad), { message: 'That doesn’t look like a layout.' }, bad);
});
