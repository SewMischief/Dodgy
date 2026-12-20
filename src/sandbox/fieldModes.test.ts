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
  assert.match(menu, /<ModeBubbles from=\{inDodgy \? 136 : 72\}/);
});

test('2D/3D is a round button at the bottom right, and Build’s square button became it', () => {
  assert.match(menu, /export function DimButton/);
  assert.match(menu, /\{p\.view && <DimButton/);
  assert.doesNotMatch(v3, /birds-btn/);
  assert.match(v3, /<DimButton is3d=\{!birdsEye\} onSwitch=\{toggleBirdsEye\}/);
});

test('the player is a tile in Options, off in Field Day with its code kept', () => {
  assert.match(v3, /const PLAYER_TILE = !SOLO;/);
  assert.match(v3, /key: 'player', label: 'Player'/);
  assert.doesNotMatch(v3, /function PlayerMenu/);
});
