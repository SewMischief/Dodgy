import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Parts, toParts } from './qrParts.ts';

test('a copy splits into parts that join back in any order, with repeats', () => {
  const packed = 'abcXYZ_-'.repeat(300);
  const parts = toParts(packed, 700);
  assert.equal(parts.length, 4);
  const p = new Parts();
  for (const x of [parts[2], parts[0], parts[2], 'hello', parts[3]]) p.add(x);
  assert.equal(p.done, false);
  assert.equal(p.got.size, 3);
  p.add(parts[1]);
  assert.equal(p.joined(), packed);
});

test('a part from another copy starts over, and junk is ignored', () => {
  const a = toParts('a'.repeat(1500));
  const b = toParts('b'.repeat(800));
  const p = new Parts();
  p.add(a[0]);
  assert.ok(p.add(b[0]));
  assert.equal(p.total, 2);
  assert.ok(!p.add('DW1:zz:9/2:abc'));
  assert.ok(!p.add('https://example.com'));
  p.add(b[1]);
  assert.equal(p.joined(), 'b'.repeat(800));
});
