// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lastChange, unchanged } from './undoLabel.ts';
import type { Match, Point, TrackEvent } from './types.ts';

const ev = (id: string, player: string): TrackEvent => ({ id, phase: 0, beat: 1, kind: 'out', team: 'A', player }) as TrackEvent;
const pt = (events: TrackEvent[], extra: Partial<Point> = {}): Point => ({ id: 'p1', started: true, events, beats: [1, 0, 0], sideA: 'left', ...extra }) as unknown as Point;
const m = (points: Point[]): Match => ({ id: 'm', points }) as unknown as Match;
const say = (e: TrackEvent) => e.player + ' out';

test('no earlier change: nothing to undo', () => {
  assert.equal(lastChange(undefined, m([pt([])]), 0, say), undefined);
});

test('a new action is named', () => {
  const e1 = ev('1', 'Bell');
  const before = m([pt([])]);
  const after = m([pt([e1])]);
  assert.equal(lastChange(before, after, 0, say), 'Bell out');
});

test('an edited action is named, untouched ones are not', () => {
  const e1 = ev('1', 'Bell');
  const e2 = ev('2', 'Dyer');
  const before = m([pt([e1, e2])]);
  const after = m([pt([{ ...e1, player: 'Frye' }, e2])]);
  assert.equal(lastChange(before, after, 0, say), 'Frye out');
});

test('a removed action and a point result are told apart', () => {
  const e1 = ev('1', 'Bell');
  assert.equal(lastChange(m([pt([e1])]), m([pt([])]), 0, say), 'Removed action');
  assert.equal(lastChange(m([pt([e1])]), m([pt([e1], { done: true, winner: 'A' }), pt([])]), 0, say), 'Point result');
});

test('a moment added by Next moment is named', () => {
  assert.equal(lastChange(m([pt([])]), m([pt([], { beats: [2, 0, 0] })]), 0, say), 'New moment');
});

test('a choice that was already on isn’t a change', () => {
  const e1 = { ...ev('1', 'Bell'), by: { team: 'B', player: 'Dyer' } } as TrackEvent;
  const was = m([pt([e1])]);
  assert.ok(unchanged(was, m([pt([{ ...e1, by: { team: 'B', player: 'Dyer' }, cause: undefined }])])), 'the same thing said again');
  assert.ok(unchanged(was, { ...was, updatedAt: 5 }));
  assert.ok(!unchanged(was, m([pt([{ ...e1, by: undefined }])])));
  assert.ok(!unchanged(was, m([pt([{ ...e1, id: '2' }])])));
  assert.ok(!unchanged(was, m([pt([e1, ev('2', 'Dyer')])])));
  assert.ok(!unchanged(was, m([pt([])])));
});
