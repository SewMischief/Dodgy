import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// App review 3 (Dec 22, RV1 to RV5): things that covered other things on small phones and the iPad.
const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
const css = read('../styles.css');
const trackCss = read('../track/track.css');
const chips = read('../sandbox/FieldChips.tsx');

test('RV1: the logo’s five bubble slots always end inside the screen, shrinking on narrow phones', () => {
  assert.match(css, /--dm-step: min\(64px, calc\(\(100vw - 136px - env\(safe-area-inset-left\) - env\(safe-area-inset-right\)\) \/ 4\)\);/);
  assert.match(css, /--dm-size: min\(56px, calc\(var\(--dm-step\) - 4px\)\);/);
  assert.match(css, /\.dm-bubble \{[^}]*width: var\(--dm-size\); height: var\(--dm-size\);/);
  assert.match(chips, /left: bubbleLeft\(1 \+ i\)/);
  // The arithmetic: on a 320 px iPhone the fifth bubble (slot 4) ends at or before 320 - 8.
  const step = Math.min(64, (320 - 136) / 4);
  const size = Math.min(56, step - 4);
  assert.ok(72 + 4 * step + size <= 312, `last bubble ends at ${72 + 4 * step + size}`);
});

test('RV3: on phones the game clock keeps its width, so the Point picker wraps instead of covering it', () => {
  assert.match(trackCss, /html\.phone \.match-top \.clock-strip \{ min-width: 124px; \}/);
});

test('RV4: on the iPad (button drawn 1.4 times bigger) the page rows make room for it', () => {
  assert.match(css, /html\.tablet \.app-page \.topbar \{ min-height: calc\(var\(--safe-top\) \* 1\.4 \+ 98px\); \}/);
  assert.match(css, /html\.tablet \{ --top-left: 102px; \}/);
  assert.match(css, /html\.tablet \.pg-head \{[^}]*calc\(env\(safe-area-inset-left\) \+ var\(--top-left\)\); \}/);
  assert.match(css, /html\.tablet \.fm-backdrop \{ padding-top: calc\(var\(--safe-top\) \* 1\.4 \+ 98px\); \}/);
});

test('RV5: a copied field is named "(copy)", not the old Sandbox name', () => {
  const store = read('../sandbox/store.ts');
  assert.match(store, /name: l\.name \+ ' \(copy\)'/);
  assert.doesNotMatch(store, /\(sandbox\)/);
});
