import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Goldy (Dec 19): Build/Walk/Plan bubble out beside the Dodgy logo; the top-right switcher goes; the square button
// becomes 2D/3D at the bottom right; the character button leaves the screen (Field Day keeps its code for later).
const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
const chips = read('./FieldChips.tsx');
const menu = read('./FieldMenu.tsx');
const v3 = read('../components/View3D.tsx');

test('the mode chip has no Make/Walk/Plan row; the modes are round bubbles named Build, Walk, and Plan', () => {
  assert.doesNotMatch(chips, /fchip-seg/);
  assert.match(chips, /export function ModeBubbles/);
  assert.match(chips, /'Build'/);
  assert.doesNotMatch(chips, /'Make'\)/);
  assert.match(menu, /<ModeBubbles first=\{1\}/);
});

test('2D/3D is a round button at the bottom right, and Build’s square button became it', () => {
  assert.match(menu, /export function DimButton/);
  assert.match(menu, /\{p\.view && <DimButton/);
  assert.doesNotMatch(v3, /birds-btn/);
  assert.match(v3, /<DimButton is3d=\{!birdsEye\} onSwitch=\{toggleBirdsEye\}/);
});

test('the player is a tile in Options, in Field Day too', () => {
  assert.doesNotMatch(v3, /PLAYER_TILE/);
  assert.match(v3, /key: 'player', label: 'Player'/);
  assert.doesNotMatch(v3, /function PlayerMenu/);
});

// Goldy (Dec 22): "treat dodgy and fields and fieldday the same... full functionality" until the public release.
test('Play is offered in Field Day the same way as on Dodgy’s Fields', () => {
  const editor = read('../components/Editor.tsx');
  assert.match(editor, /onPlay=\{askPlay\}/);
  assert.match(editor, /play: \{ want: wantPlay, ask: askPlay/);
});

test('drawing or naming on the flat field keeps a Done button and a hint on screen (Dec 22: there was no way out)', () => {
  assert.match(menu, /it\.key === 'done'/);
  assert.match(menu, /className="fm-plan-done" onClick=\{done\.onClick\}/);
  const editor = read('../components/Editor.tsx');
  assert.match(editor, /key: 'done', label: 'Done'/);
  assert.match(editor, /sandbox && inWalk && !review && naming && <div className="hint">Tap a bunker to name it/);
});

test('Field Day’s tour has no Note button; it has no notes page to open (Dec 22)', () => {
  assert.match(read('../components/GuideSheet.tsx'), /\{!SOLO && <button[^\n]*onNote\(/);
});

test('in Play, 2D/3D sits at the top, off the Shoot button in the bottom right corner (Dec 22)', () => {
  const css = read('../styles.css');
  assert.match(css, /body:has\(\.view3d\.playing\) \.fm-plan \{ top: [^;]+; right: [^;]+; bottom: auto; \}/);
  assert.match(v3, /\(playing \? ' playing' : ''\)/);
});
