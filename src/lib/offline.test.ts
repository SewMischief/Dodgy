import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { deckFiles } from '../library/deckFiles.ts';
import { DECK_CACHE, DECK_DATA_CACHE, isAppCopy, VOICE_CACHE } from './offlineCaches.ts';

// Before Dec 23, Refresh site in either app dropped every cache at the address, so refreshing Field Day left Dodgy
// unable to open offline, and refreshing Dodgy threw away the 93 MB voice download.
test('Refresh site drops only its own app copy, never the other app’s or the big downloads', () => {
  const dodgy = 'https://sewmischief.com/Dodgy/';
  const field = 'https://sewmischief.com/fieldday/';
  const copies = { dodgy: 'workbox-precache-v2-' + dodgy, field: 'fieldday-precache-v2-' + field };
  assert.ok(isAppCopy(copies.dodgy, dodgy));
  assert.ok(isAppCopy(copies.field, field));
  for (const c of [copies.field, VOICE_CACHE, DECK_CACHE, DECK_DATA_CACHE]) assert.ok(!isAppCopy(c, dodgy), c);
  assert.ok(!isAppCopy(copies.dodgy, field));
});

test('Save everything for offline asks for deck files that exist', () => {
  const pub = new URL('../../public/', import.meta.url);
  const files = deckFiles(JSON.parse(readFileSync(new URL('deck/deck.json', pub), 'utf8')));
  assert.ok(files.length > 150);
  for (const f of files) assert.ok(existsSync(new URL(f.split('?')[0], pub)), f);
});

test('Dodgy stores Play, team pictures, and the voice listener with the app', () => {
  const cfg = readFileSync(new URL('../../vite.config.ts', import.meta.url), 'utf8');
  const dodgy = cfg.slice(cfg.indexOf('const dodgy = '));
  assert.match(dodgy, /globPatterns: \[[^\]]*'teams\/\*\.webp'\]/);
  assert.match(dodgy, /globPatterns: \['\*\*\/\*\.\{js,css,html,/);
  assert.doesNotMatch(dodgy.match(/globIgnores: \[[^\]]*\]/)![0], /game|play|voiceWorker/);
});
