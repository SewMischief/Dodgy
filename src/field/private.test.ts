import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../../scripts/test-device.mjs';
import { UPRISING } from '../track/uprising.ts';
import { privateIn } from './private.ts';

const { DEFAULT_LIBRARY } = await import('../lib/library.ts');

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('our people, notes to Goldy, and the team’s own app are caught in Field Day’s files', () => {
  for (const name of [...UPRISING.players, ...UPRISING.coaches, ...UPRISING.staff]) assert.deepEqual(privateIn(`x={players:["${name}"]}`), [name]);
  assert.deepEqual(privateIn('note:`Goldy (Dec 22): 35 in across`'), ['Goldy']);
  assert.deepEqual(privateIn('fetch("https://logistics.sewmischief.com/api")'), ['logistics.sewmischief.com']);
  assert.deepEqual(privateIn('text:`Marks this team as us (Seattle Uprising).`'), ['Seattle Uprising']);
  // The Uprising logo is one of the set ones, and Play has a made-up player called Viper.
  assert.deepEqual(privateIn('["Uprising",512,428],["Blitz","Onyx","Rook","Viper","Zed"]'), []);
});

test('Field Day’s build stops when one is found, and Dodgy’s doesn’t look', () => {
  const cfg = read('../../vite.config.ts');
  const [field, dodgy] = [cfg.slice(cfg.indexOf('const field = '), cfg.indexOf('const dodgy = ')), cfg.slice(cfg.indexOf('const dodgy = '))];
  assert.match(field, /nothingPrivate\(\),/);
  assert.doesNotMatch(dodgy, /nothingPrivate/);
});

test('the Library’s notes are for anyone who opens it', () => {
  for (const t of DEFAULT_LIBRARY) assert.doesNotMatch(t.note ?? '', /Goldy|your|\.stl|Dec \d/i, t.name);
});
