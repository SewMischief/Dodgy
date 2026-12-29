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
  assert.match(menu, /<ModeBubbles onClose/);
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
  assert.match(editor, /<FieldModes [^\n]*onPlay=\{askPlay\}/);
  assert.match(editor, /onMode: goFieldMode, onPlay: askPlay \}/);
  const config = read('../../vite.config.ts');
  assert.equal(config.match(/play: fileURLToPath\(new URL\('\.\/play\.html'/g)?.length, 2, 'both builds make the game’s page');
});

// The game gets copies by message and may only say how it's doing and "close" (src/play/setup.ts), so it can't change a field.
test('the game never saves a field, and keeps its settings under Dodgy’s names, so a backup holds them', () => {
  const parts = ['PlayGame.tsx', 'main.ts', 'kit.ts', 'setup.ts', 'game.js'].map((f) => read('../play/' + f)).join('\n');
  assert.doesNotMatch(parts, /saveLayout|deleteLayout|indexedDB|idb-keyval|https?:\/\/|fps1/);
  const keys = [...parts.matchAll(/(?:get|set|remove)Item\(([^,)]+)/g)].map((m) => m[1]);
  assert.ok(keys.length && keys.every((k) => k.startsWith("'dodgy:fps:")), keys.join());
});

test('Field Day’s copy of the game separates its saves before anything reads one', () => {
  const main = read('../play/main.ts');
  assert.ok(main.indexOf('if (SOLO) separateLocalStorage();') < main.indexOf('fontId()'));
  assert.doesNotMatch(main, /^import .*game/m);
  // A question mark on the page's address would get the app's front page from the offline copy.
  assert.match(read('../play/setup.ts'), /IN_APP = '#field'/);
});

test('drawing or naming on the flat field keeps a Done button and a hint on screen (Dec 22: there was no way out)', () => {
  assert.match(menu, /it\.key === 'done'/);
  assert.match(menu, /className="fm-plan-done" onClick=\{done\.onClick\}/);
  const editor = read('../components/Editor.tsx');
  assert.match(editor, /key: 'done', label: 'Done'/);
  assert.match(editor, /inWalk && !review && naming && \(\s*<div className="hint name-pick">[^]{0,900}Tap a bunker to name it/);
});

test('Field Day’s tour has no Note button; it has no notes page to open (Dec 22)', () => {
  assert.match(read('../components/GuideSheet.tsx'), /\{!SOLO && <button[^\n]*onNote\(/);
});

// Dec 25: the older Play (inside the 3D walk) is gone; the game (src/play) is the only one. Its physics engine alone was 4.3 MB.
test('the 3D walk has no player of its own', () => {
  assert.doesNotMatch(v3, /startPlay|playApi|\bplaying\b/);
  assert.doesNotMatch(read('../../package.json'), /rapier3d|camera-controls/);
  assert.match(v3, /<NippleStick onMove=/);
});
