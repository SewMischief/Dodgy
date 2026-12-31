import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

// public/deck is made by scripts/build-deck.py; the Library viewer expects these files for every slide.
const deck = JSON.parse(readFileSync('public/deck/deck.json', 'utf8')) as { slides: { n: number; id: string; clip?: boolean }[] };

test('every slide has its picture and thumbnail, and every film slide has its film', () => {
  assert.ok(deck.slides.length > 0);
  for (const s of deck.slides) {
    const nn = String(s.n).padStart(2, '0');
    assert.ok(existsSync(`public/deck/slides/${nn}.webp`), `slide ${s.n} picture`);
    assert.ok(existsSync(`public/deck/thumbs/${nn}.webp`), `slide ${s.n} thumbnail`);
    if (s.clip) {
      assert.ok(existsSync(`public/deck/anim/${s.id}.mp4`), `${s.id} film`);
    }
  }
  assert.ok(deck.slides.some((s) => s.clip), 'at least one film slide');
});

// Devices keep pictures and films under the package number, so the same number can never mean different files.
test('new pictures or films come with a new package number', () => {
  const sha = (b: Buffer) => createHash('sha256').update(b).digest();
  const all = createHash('sha256');
  const names = ['slides', 'thumbs', 'anim'].flatMap((d) => readdirSync(`public/deck/${d}`).map((f) => `${d}/${f}`)).sort();
  for (const f of names) all.update(f).update(sha(readFileSync(`public/deck/${f}`)));
  const { version, files } = deck as unknown as { version: string; files: string };
  assert.equal(all.digest('hex').slice(0, 16), files, `raise ${version} in docs/physics-deck/README.md, then run scripts/build-deck.py`);
});

test('the flat shadow slide, and only that one, is fog and also comes with dark = safe', () => {
  const both = (deck.slides as { n: number; id: string; text: string; notes: string; safe?: { text: string; notes: string } }[]).filter((s) => s.safe);
  assert.deepEqual(both.map((s) => s.id), ['shadows']);
  // No fog in 3D (Goldy, Dec 30).
  assert.deepEqual((deck.slides as { id: string; text: string; notes: string }[]).filter((s) => /\bfog\b/i.test(s.text + s.notes)).map((s) => s.id), ['shadows']);
  for (const s of both) {
    assert.ok(existsSync(`public/deck/slides/${s.n}-safe.webp`), `slide ${s.n} dark = safe`);
    // The words and notes flip with the picture, and nothing else in them changes.
    for (const k of ['text', 'notes'] as const) {
      const [a, b] = [s[k], s.safe![k]];
      if (k === 'text') assert.match(a, /Black fog = all 3 can hit/);
      if (k === 'text') assert.match(b, /Black fog = safe/);
      assert.deepEqual(b.match(/\d[\d,.]*\d/g), a.match(/\d[\d,.]*\d/g), `slide ${s.n} ${k}: same numbers both ways`);
    }
  }
});

test('every film slide says where its film sits on the slide', () => {
  for (const s of deck.slides as { id: string; clip?: boolean; box?: number[] }[]) {
    if (!s.clip) continue;
    assert.equal(s.box?.length, 4, `${s.id} box`);
    const [x, y, w, h] = s.box!;
    assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 1.0001 && y + h <= 1.0001, `${s.id} box inside the slide`);
  }
});

test('the single slides fold into parts that keep every slide once, in deck order', async () => {
  const { groupSlides, DECK_PARTS } = await import('./deckSections.ts');
  const parts = groupSlides(deck.slides);
  assert.deepEqual(parts.flatMap((p) => p.slides.map((s) => s.n)), deck.slides.map((s) => s.n));
  for (const p of parts) assert.equal(deck.slides[p.first], p.slides[0]);
  // A part whose first slide is gone from the deck would quietly merge into the one before: catch it here.
  for (const p of DECK_PARTS) assert.ok(deck.slides.some((s) => s.id === p.start), `part "${p.name}" starts at ${p.start}`);
  // Slides that come before any part's start still land in the first part.
  assert.equal(groupSlides([{ id: 'x' }, { id: 'launch' }])[0].slides.length, 1);
});
