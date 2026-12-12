// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inkOn, matchColors, teamColorsFor, textOn } from './colors.ts';

const base = { A: '#3a9dff', B: '#ffa41b' };

test('each side uses its team primary color, else the default', () => {
  assert.deepEqual(matchColors(base), base);
  assert.deepEqual(matchColors(base, { primary: '#00aa55' }, { primary: '#cc0000' }), { A: '#00aa55', B: '#cc0000' });
  assert.deepEqual(matchColors(base, undefined, { primary: '#cc0000' }), { A: base.A, B: '#cc0000' });
});

test('when both teams look alike, the second team switches to its secondary color', () => {
  assert.deepEqual(matchColors(base, { primary: '#cc0000' }, { primary: '#d00505', secondary: '#111111' }), { A: '#cc0000', B: '#111111' });
  // No usable secondary: fall back to the default color.
  assert.deepEqual(matchColors(base, { primary: '#cc0000' }, { primary: '#d00505' }), { A: '#cc0000', B: base.B });
  // The default orange is too close as well: use the default blue.
  assert.deepEqual(matchColors(base, { primary: '#ffa41b' }, { primary: '#ffa41b' }), { A: '#ffa41b', B: base.A });
});

test('the jersey number turns white on dark team colors', () => {
  assert.equal(textOn('#3a9dff'), '#05121c');
  assert.equal(textOn('#ffa41b'), '#05121c');
  assert.equal(textOn('#1a1a1a'), '#ffffff');
  assert.equal(textOn('#7a0019'), '#ffffff');
  // Dynasty's blue keeps the dark number and arrow, like the approved pictures.
  assert.equal(textOn('#2463c9'), '#05121c');
});

test('named teams start with Goldy\'s colors; a saved choice wins', () => {
  assert.equal(teamColorsFor('Seattle Uprising')?.primary, '#1a1a1a');
  assert.equal(teamColorsFor('  royal  city seadogs ')?.primary, '#6ec6f0');
  assert.equal(teamColorsFor('Ranger Warsaw'), undefined);
  assert.deepEqual(teamColorsFor('Seattle Uprising', { primary: '#00ff00' }), { primary: '#00ff00' });
});

test('arrow color: the accent when it stands out, else black or white', () => {
  assert.equal(inkOn('#1a1a1a', '#ffffff'), '#ffffff');
  assert.equal(inkOn('#3a9dff'), '#111111');
  assert.equal(inkOn('#1a1a1a'), '#ffffff');
  // An accent too close to the fill is ignored.
  assert.equal(inkOn('#3a9dff', '#4aa0ff'), '#111111');
});
