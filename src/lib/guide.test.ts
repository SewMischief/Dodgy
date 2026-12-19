import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guideFor, sectionName, setupFor, GUIDES } from './guide.ts';

// Field Day review FD-R2 (Dec 19): Field Day's guide showed Dodgy's words (events, side bar, iPad, fix notes, Play).
const DODGY_ONLY = /\b(events?|event’s|side bar|iPad|fix|Play|Prep|Live|Review|Scout|Uprising|team|roster|weather|All fields)\b/i;

test('Field Day guide pages and first-time steps have no Dodgy-only words', () => {
  for (const page of ['sandbox', 'sandbox-shelf'] as const) {
    const g = guideFor(page, true);
    const words = [g.title, g.about, ...g.spots.flatMap((s) => [s.name, s.text])].join('\n');
    assert.doesNotMatch(words, DODGY_ONLY, page);
  }
  assert.doesNotMatch(setupFor('sandbox', true).join('\n'), DODGY_ONLY);
  assert.equal(sectionName('sandbox', true), 'Field Day');
});

test('Dodgy keeps its own Fields guide, without the old side bar step', () => {
  assert.equal(guideFor('sandbox-shelf', false), GUIDES['sandbox-shelf']);
  assert.equal(sectionName('sandbox', false), 'Fields');
  assert.doesNotMatch(setupFor('sandbox', false).join('\n'), /side bar|All fields/);
});
