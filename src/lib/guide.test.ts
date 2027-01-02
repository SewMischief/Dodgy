import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guideFor, sectionName, setupFor, GUIDES } from './guide.ts';

// Field Day review FD-R2 (Dec 19): Field Day's guide showed Dodgy's words (events, side bar, iPad, fix notes).
const DODGY_ONLY = /\b(events?|event’s|side bar|iPad|fix|Prep|Live|Review|Scout|Uprising|team|roster|weather|All fields)\b/i;

test('Field Day guide pages and first-time steps have no Dodgy-only words', () => {
  for (const page of ['sandbox', 'sandbox-shelf', 'library', 'rules', 'profile'] as const) {
    const g = guideFor(page, true);
    const words = [g.title, g.about, ...g.spots.flatMap((s) => [s.name, s.text])].join('\n');
    assert.doesNotMatch(words, DODGY_ONLY, page);
  }
  assert.doesNotMatch(setupFor('sandbox', true).join('\n'), DODGY_ONLY);
  assert.equal(sectionName('sandbox', true), 'Field Day');
});

// Dec 29: the first step was "Tap Start your first field", a button nobody has: Field Day comes with an example.
test('Field Day’s first-time steps start with a button that’s there, and New is in its guide', () => {
  assert.doesNotMatch(setupFor('sandbox', true)[0], /first field/);
  assert.match(setupFor('sandbox', true)[0], /tap New .*then Blank field/i);
  assert.ok(guideFor('sandbox-shelf', true).spots.some((s) => /New.* blank field/.test(s.text)));
});

test('a page Field Day has no guide for gets the one for your fields, never Dodgy’s', () => {
  for (const page of ['home', 'match', 'rosters'] as const) assert.equal(guideFor(page, true), guideFor('sandbox-shelf', true));
});

test('Dodgy keeps its own Fields guide, without the old side bar step', () => {
  assert.equal(guideFor('sandbox-shelf', false), GUIDES['sandbox-shelf']);
  assert.equal(sectionName('sandbox', false), 'Fields');
  assert.doesNotMatch(setupFor('sandbox', false).join('\n'), /side bar|All fields/);
});

// Run-through B (Dec 22): the tour's first step pointed at the wrong button, and the logo menu was never explained.
test('the field guide explains the logo menu first, once, and shows Plan tools only while they are on screen', () => {
  const { spots } = guideFor('sandbox', true);
  const logo = spots.filter((s) => s.find === '.dm-btn');
  assert.equal(logo.length, 1);
  assert.ok(spots.indexOf(logo[0]) < spots.findIndex((s) => s.name === 'Plan tools'));
  for (const word of ['Build', 'Walk', 'Plan', 'Play', 'Switch', 'New field', 'Save or send']) assert.ok(logo[0].text.includes(word), word);
  assert.equal(spots.find((s) => s.name === 'Plan tools')?.find, '.fm-plan:has(.fm-plan-tools)');
});
