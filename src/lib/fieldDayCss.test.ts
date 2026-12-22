import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Field Day review (Dec 19): layout bugs that came from the shared stylesheet.
const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');

test('FD-R1: on a sideways phone the floating cards may use the whole height (the Bunkers list was squashed shut)', () => {
  assert.match(css, /@media \(orientation: landscape\) and \(max-height: 500px\) \{ \.z-3d \.fc-open \{ max-height: 100%; \} \}/);
});

test('FD-R4: the mode bubbles show the words Build, Walk, and Plan under their icons', () => {
  assert.match(css, /\.dm-bubble small \{ font-size: 9px;/);
});

test('the lane steps card fits an upright phone (it was squeezed to a 22px column)', () => {
  assert.match(css, /@media \(max-width: 760px\) \{ \.walk-draft \{ width: max-content; max-width: calc\(100% - 24px\); \} \}/);
});

test('the field menu’s icon size leaves the Weather and Sun dials alone (they shrank to 22px)', () => {
  assert.match(css, /\.dm-bubble svg, \.fm-sheet svg:not\(\.fm-extra svg\) \{ width: 22px;/);
  assert.doesNotMatch(css, /\.fm-sheet svg \{ width: 22px/);
});

test('the picked bunker’s ring never blocks a drag on the field; only its bubbles take taps (Dec 20)', () => {
  assert.match(css, /\.bb \{ position: fixed;[^}]*pointer-events: none;/);
  assert.match(css, /\.bb-b \{[^}]*pointer-events: auto;/);
});

test('Weather and Opps panels fit inside the menu on a phone (they were 330px wide and scrolled sideways, Dec 20)', () => {
  assert.match(css, /\.fm-extra \.wx-panel, \.fm-extra \.opp-panel \{ width: auto; min-width: 0; \}/);
});

test('the logo stays findable under the guide, so the tour can point at it (Dec 22)', () => {
  assert.match(css, /body:has\(\.guide-layer\) \.dm-btn \{ z-index: 399; \}/);
  assert.doesNotMatch(css, /body:has\(\.guide-layer\) \.dm-btn \{ visibility/);
  // And the guide is drawn at the top of the page, or a guide opened from the menu would sit under the logo.
  const guide = readFileSync(new URL('../components/Guide.tsx', import.meta.url), 'utf8');
  assert.match(guide.slice(guide.indexOf('export function GuideLauncher')), /return createPortal\(/);
});

test('flat Plan’s five tools sit in a row upright and two columns sideways, off the far bunkers (Dec 22)', () => {
  assert.match(css, /@media \(orientation: portrait\) \{[^\n]*\.fm-plan\.flat \.fm-plan-tools \{ display: flex; flex-direction: row-reverse;/);
  assert.match(css, /@media \(orientation: landscape\) and \(max-height: 500px\) \{[^\n]*\.fm-plan\.flat \.fm-plan-tools \{ display: flex; flex-flow: row-reverse wrap-reverse;/);
});
