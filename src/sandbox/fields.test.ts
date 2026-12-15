import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eventFieldsOf } from './fields.ts';
import { placeOf } from '../shell/modes.ts';

const lay = (id: string) => ({ id, name: id, count: 3, updatedAt: 1 }) as never;
const ev = (id: string, start: string, layoutIds: string[], status: 'setup' | 'live' | 'closed' = 'setup') =>
  ({ id, name: id, start, layoutIds, status, createdAt: 0, updatedAt: 0, checklist: [] }) as never;

test('Fields lists each event field once, newest event first, and skips missing layouts', () => {
  const out = eventFieldsOf([lay('a'), lay('b'), lay('c')], [ev('old', '2025-01-01', ['a']), ev('new', '2026-05-01', ['c', 'gone', 'b'], 'live')]);
  assert.deepEqual(out.map((f) => [f.eventId, f.id, f.status]), [['new', 'c', 'live'], ['new', 'b', 'live'], ['old', 'a', 'setup']]);
});

test('An event field opened from Fields stays in Fields (side bar), not Prep or Review', () => {
  assert.equal(placeOf({ name: 'editor', id: 'a', from: 'fields' }, false), 'sandbox');
  assert.equal(placeOf({ name: 'editor', id: 'a', walk: true, review: true, from: 'fields' }, true), 'sandbox');
  assert.equal(placeOf({ name: 'editor', id: 'a', from: 'build' }, false), 'prep');
});
