import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../../scripts/test-device.mjs';
import '../../scripts/test-field.mjs';
import type { FieldSite, Settings } from '../lib/types';

// What Field Day leaves out to be easy for anyone (Goldy, Jan 2): "We're literally just hiding the menu option [...] so
// that way we can add it right back in later." To bring one back, switch it on in solo.ts and take its lines out here.
const solo: Record<string, unknown> = await import('../lib/solo.ts');
const { shownSettings } = await import('./hides.ts');
const { laneLook } = await import('../lib/laneLook.ts');
const { DEFAULT_SETTINGS } = await import('../lib/types.ts');
const { guideFor, setupFor } = await import('../lib/guide.ts');
const { openFiles } = await import('../slides/open.ts');
const { slideNames } = await import('../slides/layout.ts');

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
const HIDDEN = ['LANES_ONLY', 'LIBRARY_PAGE', 'OPPS', 'WEATHER', 'SHOT_DYNAMICS', 'SHOT_SIM', 'SHOOT', 'LANE_HEIGHTS', 'SHADOW_SWITCHES', 'SEND_LAYERS'];

test('each thing Field Day hides has a switch of its own, and Dodgy has every one', () => {
  for (const k of HIDDEN) {
    assert.equal(solo[k], false, k);
    assert.match(read('../lib/solo.ts'), new RegExp(`^export const ${k} = !SOLO;$`, 'm'));
  }
  assert.equal(solo.WALK_3D, true);
});

const saved: Settings = { ...DEFAULT_SETTINGS, personHeight: 5.5, sun: { az: 90, el: 30 }, sunShadows2d: true, shadows: true, shot: { height: 4.5, paint: 4 }, lanes: { cones: true } };

test('what someone set in a menu that’s hidden now isn’t used, and stays saved', () => {
  const before = structuredClone(saved);
  const s = shownSettings(saved);
  assert.deepEqual([s.sun, s.sunShadows2d, s.shadows, s.shot], [undefined, false, false, undefined]);
  assert.deepEqual(saved, before);
});

test('everything else someone set is used', () => {
  const s = shownSettings(saved);
  assert.equal(s.personHeight, 5.5);
  assert.deepEqual(s.lanes, { cones: true });
});

const site: FieldSite = { on: '2026-12-26T14:00', north: 90, air: { tempF: 44, rh: 0.8, elevFt: 50, windMph: 11, windFrom: 200 } };
test('lanes don’t bend with a match’s wind, which is set in Weather', () => {
  assert.equal(laneLook(DEFAULT_SETTINGS, site).wind, null);
});

test('the guide names nothing that’s hidden, and has Save or send’s own names', () => {
  const words = [
    ...(['sandbox', 'sandbox-shelf', 'rules', 'profile'] as const).flatMap((p) => {
      const g = guideFor(p, true);
      return [g.title, g.about, ...g.spots.flatMap((s) => [s.name, s.text])];
    }),
    ...setupFor('sandbox', true),
  ].join('\n');
  assert.doesNotMatch(words, /lanes only|librar|\bopps?\b|weather|shot dynamics|shot sim|shoot\b|barrel|shadow|lines you send|save to files keeps|\bslides?\b/i);
  assert.match(words, /Save a copy/);
  assert.match(words, /Take a picture/);
});

test('a picture with no code on it is told apart in Field Day’s own words', async () => {
  (globalThis as { createImageBitmap: unknown }).createImageBitmap = async () => null;
  const { error } = await openFiles([new File(['x'], 'cat.png', { type: 'image/png' })]);
  assert.equal(error, "That picture isn't from Field Day (it has no code on it).");
});

test('a picture’s file is called a picture too', () => {
  assert.deepEqual(slideNames('World Cup 2026', 2), ['World-Cup-2026-picture-1.jpg', 'World-Cup-2026-picture-2.jpg']);
});
