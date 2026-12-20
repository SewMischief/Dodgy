import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Field Day review (Dec 19): layout bugs that came from the shared stylesheet.
const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');

test('FD-R1: on a sideways phone the floating cards may use the whole height (the Bunkers list was squashed shut)', () => {
  assert.match(css, /@media \(orientation: landscape\) and \(max-height: 500px\) \{ \.z-3d \.fc-open \{ max-height: 100%; \} \}/);
});

test('FD-R4: phones show the words Make, Walk, and Plan (no rule hides them)', () => {
  assert.doesNotMatch(css, /\.fchip-label \{ display: none/);
  assert.match(css, /html\.phone \.fchip \.fchip-seg \.btn \{[^}]*flex-direction: column/);
});

test('the lane steps card fits an upright phone (it was squeezed to a 22px column)', () => {
  assert.match(css, /@media \(max-width: 760px\) \{ \.walk-draft \{ width: max-content; max-width: calc\(100% - 24px\); \} \}/);
});

test('the field menu’s icon size leaves the Weather and Sun dials alone (they shrank to 22px)', () => {
  assert.match(css, /\.dm-bubble svg, \.fm-sheet svg:not\(\.fm-extra svg\) \{ width: 22px;/);
  assert.doesNotMatch(css, /\.fm-sheet svg \{ width: 22px/);
});
