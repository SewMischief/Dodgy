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
