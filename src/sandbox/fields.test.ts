import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { eventFieldsOf } from './fields.ts';
import { placeOf } from '../shell/modes.ts';
import { fieldsPlace } from '../shell/place.ts';

const lay = (id: string) => ({ id, name: id, count: 3, updatedAt: 1 }) as never;
const ev = (id: string, start: string, layoutIds: string[], status: 'setup' | 'live' | 'closed' = 'setup') =>
  ({ id, name: id, start, layoutIds, status, createdAt: 0, updatedAt: 0, checklist: [] }) as never;

test('Fields lists each event field once, newest event first, and skips missing layouts', () => {
  const out = eventFieldsOf([lay('a'), lay('b'), lay('c')], [ev('old', '2025-01-01', ['a']), ev('new', '2026-05-01', ['c', 'gone', 'b'], 'live')]);
  assert.deepEqual(out.map((f) => [f.eventId, f.id, f.status]), [['new', 'c', 'live'], ['new', 'b', 'live'], ['old', 'a', 'setup']]);
});

test('every layout opens in Fields’ one screen, in Build, Walk, or Plan (Dec 26: the old layout page had menus of its own)', () => {
  const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(app, /name: 'editor'|<Editor\b/);
  assert.match(app, /onOpen=\{\(id, empty\) => void openField\(id, empty \? 'make' : 'plan'\)\}/);
  assert.equal(placeOf({ name: 'sandbox', open: { id: 'a', mode: 'plan' } }, true), 'sandbox');
});

test('A place saved before step 4 reopens in Fields or Event setup', () => {
  assert.deepEqual(fieldsPlace({ name: 'layouts', mode: 'plan' } as never), { name: 'sandbox', open: 'shelf' });
  assert.deepEqual(fieldsPlace({ name: 'layouts', mode: 'review' } as never), { name: 'sandbox', open: 'shelf' });
  assert.deepEqual(fieldsPlace({ name: 'layouts', mode: 'build' } as never), { name: 'layouts' });
  assert.deepEqual(fieldsPlace({ name: 'editor', id: 'a', walk: true, from: 'plan' } as never), { name: 'sandbox', open: { id: 'a', mode: 'plan' } });
  assert.deepEqual(fieldsPlace({ name: 'editor', id: 'a', walk: true, review: true, live: true } as never), { name: 'sandbox', open: { id: 'a', mode: 'walk' } });
});
