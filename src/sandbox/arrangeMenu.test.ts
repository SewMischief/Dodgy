import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { arrangeMenu } from './arrangeMenu.ts';
import type { WalkItem, WalkSection } from '../components/WalkColumn';

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
const it = (key: string, on?: boolean): WalkItem => ({ key, label: key, icon: null, on, onClick: () => {} });
const keys = (s: WalkSection) => s.items.map((i) => i.key);

// What the 3D view hands over, in Walk and Plan.
const view3d = (side = false): WalkSection[] => [
  { title: 'Show Layers', items: [it('lane', true), it('zones', true), it('names', true), it('name-side', side), it('shot'), it('minimap', true)], extra: null, extraName: 'shot' },
  { title: 'Draw', items: [it('add-lane')] },
  { title: 'Options', items: [it('birdseye'), it('weather'), it('opps'), it('slide')], extra: null, extraName: 'player' },
];

// Goldy (Dec 22): "Minimap should be in options like A, not layers."
test('Overhead View goes on top; Minimap and Shot Dynamics are Options, not layers', () => {
  const { top, sections } = arrangeMenu(view3d(), 'plan');
  assert.equal(top?.key, 'birdseye');
  assert.deepEqual(keys(sections[0]), ['lane', 'zones', 'names', 'name-side']);
  assert.deepEqual(keys(sections[2]), ['weather', 'shot', 'opps', 'minimap', 'slide']);
});

test('Walk leaves out the label side switch, unless one side is picked (so it can go back to all)', () => {
  assert.ok(!keys(arrangeMenu(view3d(), 'walk').sections[0]).includes('name-side'));
  assert.ok(keys(arrangeMenu(view3d(true), 'walk').sections[0]).includes('name-side'));
});

// Goldy (Dec 22): "there should be a + sign for zones and labels too, right?"
test('Plan in 3D gets + for zones and labels', () => {
  const raw = view3d();
  raw[1].adds = [it('add-zone'), it('add-names')];
  assert.deepEqual(keys(arrangeMenu(raw, 'plan').sections[1]), ['add-lane', 'add-zone', 'add-names']);
  // While drawing, or in Walk and Review, there is nothing to add to.
  raw[1].items = [];
  assert.deepEqual(keys(arrangeMenu(raw, 'plan').sections[1]), []);
  // Fields and event layouts alike: any Plan, never Build or a look-only view.
  assert.match(read('../components/Editor.tsx'), /onFlatAdd=\{review \|\| !inWalk \? undefined : \{ zone: \(\) => \{ setView3d\(null\); startZone\(\); \}, label: \(\) => \{ setView3d\(null\); startNaming\(\); \} \}\}/);
});

// Goldy (Dec 22): "the menu covers the whole screen (phones), so i can't adjust the sun effectively."
test('open Weather leaves the menu for its own card, and closing it is the tile’s own switch', () => {
  let closed = 0;
  const raw = view3d();
  raw[2].extra = 'panel';
  raw[2].extraName = 'weather';
  raw[2].items[1].onClick = () => closed++;
  const { sections, weather } = arrangeMenu(raw, 'walk');
  assert.equal(weather?.panel, 'panel');
  weather?.close();
  assert.equal(closed, 1);
  assert.deepEqual(sections[2].extra, []);
});

test('Shot Dynamics’ controls open under Options, beside the tile that opens them', () => {
  const raw = view3d();
  raw[0].extra = 'shot panel';
  const { sections } = arrangeMenu(raw, 'plan');
  assert.equal(sections[0].extra, null);
  assert.deepEqual(sections[2].extra, ['shot panel']);
});

test('Build’s short list (no layers) still works', () => {
  const { top, sections } = arrangeMenu([{ title: 'Options', items: [it('birdseye'), it('weather'), it('opps'), it('minimap'), it('slide')] }], 'make');
  assert.equal(top?.key, 'birdseye');
  assert.deepEqual(keys(sections[0]), ['weather', 'opps', 'minimap', 'slide']);
});

// Field Day hides Weather, Opps, and Shot Dynamics (Jan 2, lib/solo.ts), so nothing may lean on them being there.
const without = (raw: WalkSection[], ...hidden: string[]) => raw.map((s) => ({ ...s, items: s.items.filter((i) => !hidden.includes(i.key)) }));
test('without Weather, Opps, and Shot Dynamics, the rest is still in its place', () => {
  const field = without(view3d(), 'weather', 'opps', 'shot');
  const plan = arrangeMenu(field, 'plan');
  assert.equal(plan.top?.key, 'birdseye');
  assert.deepEqual(keys(plan.sections[0]), ['lane', 'zones', 'names', 'name-side']);
  assert.deepEqual(keys(plan.sections[2]), ['minimap', 'slide']);
  assert.ok(!keys(arrangeMenu(field, 'walk').sections[0]).includes('name-side'));
  const build = arrangeMenu([{ title: 'Options', items: [it('birdseye'), it('minimap'), it('slide')] }], 'make');
  assert.equal(build.top?.key, 'birdseye');
  assert.deepEqual(keys(build.sections[0]), ['minimap', 'slide']);
});

// Dodgy's review (Dec 22): saved opps still show in Walk, so the tile stays while the field has any.
test('Walk on Fields has Opps only while the field has some; Plan and Build always do', () => {
  assert.match(read('../components/View3D.tsx'), /\.\.\.\(!OPPS \|\| \(review && !oppsOpen && opps\.length === 0\) \? \[\] : \[\{ key: 'opps'/);
});

// Goldy (Dec 22): "make sure the rotate button doesn't cover the stake button."
test('Stake, Delete, and Upright sit a whole bubble outside the ring the turn bubble rides on', () => {
  const css = read('../styles.css');
  const size = Number(css.match(/\.bb-b \{[^}]*width: (\d+)px/)![1]);
  for (const b of ['bb-del', 'bb-stake', 'bb-pose', 'bb-done']) {
    const rule = css.match(new RegExp(`\\.${b} \\{[^}]*\\}`))![0];
    for (const [, out] of rule.matchAll(/var\(--r\) \+ (\d+)px/g)) assert.ok(Number(out) > size, `${b}: ${out} > ${size}`);
    assert.match(rule, /var\(--r\) \+/);
  }
});

// Goldy's pick S-H (Dec 22): Shot sim is its own Options tile, and its card sits beside the tiles.
test('Shot sim stays last in Options, with its card, in 2D and 3D alike', () => {
  const raw = view3d();
  raw[2].items.push(it('sim'));
  raw[2].card = { body: 'card' };
  const { sections } = arrangeMenu(raw, 'walk');
  assert.deepEqual(keys(sections[2]), ['weather', 'shot', 'opps', 'minimap', 'slide', 'sim']);
  assert.equal(sections[2].card?.body, 'card');
  for (const f of ['../components/Editor.tsx', '../components/View3D.tsx']) assert.match(read(f), /\.\.\.\(SHOT_SIM[^\n]*\[simItem\(simOpen, !!sim, toggleSim\)\]/);
});
