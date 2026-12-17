import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

// public/deck is made by scripts/build-deck.py; the Library viewer expects these files for every slide.
const deck = JSON.parse(readFileSync('public/deck/deck.json', 'utf8')) as { slides: { n: number; id: string; clip?: boolean }[] };

test('every slide has its picture and thumbnail, and every film slide has its film and poster', () => {
  assert.ok(deck.slides.length > 0);
  for (const s of deck.slides) {
    const nn = String(s.n).padStart(2, '0');
    assert.ok(existsSync(`public/deck/slides/${nn}.webp`), `slide ${s.n} picture`);
    assert.ok(existsSync(`public/deck/thumbs/${nn}.webp`), `slide ${s.n} thumbnail`);
    if (s.clip) {
      assert.ok(existsSync(`public/deck/anim/${s.id}.mp4`), `${s.id} film`);
      assert.ok(existsSync(`public/deck/anim/${s.id}.webp`), `${s.id} poster`);
    }
  }
  assert.ok(deck.slides.some((s) => s.clip), 'at least one film slide');
});

// Checker review F37-F45 (Dec 17): wording that contradicted other slides must not come back.
test('slide words agree with the rest of the deck', () => {
  const all = deck.slides as unknown as { n: number; title: string; text: string; notes: string }[];
  const by = (n: number) => all.find((s) => s.n === n)!;
  assert.match(by(42).title, /8 inches/, 'a quarter degree is 8 inches at 150 ft, not half a foot');
  for (const s of all) {
    const words = `${s.title} ${s.text} ${s.notes}`;
    assert.doesNotMatch(words, /steepest tilt in these models|15° at most/, `slide ${s.n}: lobs go to 90°`);
    assert.doesNotMatch(words, /ideal day/, `slide ${s.n}: the perfect day is the green ball, 0.80 s`);
    assert.doesNotMatch(words, /aim angles were off by/, `slide ${s.n}: angles aren't in inches`);
  }
  assert.match(by(60).text, /4 g, over the legal max/, 'green + 0.5 g is over 3.5 g');
  assert.match(by(11).text, /89\.3°/);
});
