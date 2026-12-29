import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const src = new URL('../', import.meta.url);

// Field Day check (Dec 29): when a page couldn't open on an iPhone, it said "still on this iPad".
test('nothing people read calls the device an iPad: it may be an iPhone, or a stranger’s phone', () => {
  const said = readdirSync(src, { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.tsx?$/.test(f) && !f.endsWith('.test.ts'))
    .flatMap((f) => readFileSync(new URL(f, src), 'utf8').split('\n').map((line, i) => ({ at: `${f}:${i + 1}`, line })))
    .filter(({ line }) => /this iPad(?! or iPhone)/.test(line) && !/^\s*(\/\/|\/?\*)/.test(line))
    .map(({ at }) => at);
  assert.deepEqual(said, []);
});
