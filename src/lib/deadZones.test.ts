import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plainShow, plainZones } from './marks.ts';
import { DEFAULT_SETTINGS } from './types.ts';

// Goldy (Dec 17): no more dead zones. Ones already drawn must not vanish: they become ordinary zones.
const old = { zones: [{ id: 'z1', name: 'No-go corner', points: [0, 0, 10, 0, 10, 10], color: '#2b2b2b', dead: true }, { id: 'z2', name: 'Gateway', points: [1, 1, 2, 2], color: '#ffd24a' }] };

test('A saved layout keeps its old dead zones, now as plain zones in the same color', () => {
  const l = plainZones(old as never as { zones: Array<{ id: string; name: string; points: number[]; color: string }> });
  assert.equal(l.zones.length, 2);
  assert.deepEqual(l.zones[0], { id: 'z1', name: 'No-go corner', points: [0, 0, 10, 0, 10, 10], color: '#2b2b2b' });
  assert.ok(!('dead' in l.zones[0]));
});

test('A layout with no dead zones comes back untouched', () => {
  const l = { zones: [{ id: 'a', name: 'A', points: [0, 0, 1, 1], color: '#fff' }] };
  assert.equal(plainZones(l), l);
});

test('The old "show dead zones" switch is dropped from saved settings; the others stay', () => {
  const s = plainShow({ ...DEFAULT_SETTINGS, show: { zones: false, dead: false, names: true } } as never);
  assert.deepEqual(s.show, { zones: false, names: true });
});
