import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT_SETTINGS, type Settings } from './types.ts';
import { fromTeam, fullName, type TeamMe } from './teamMe.ts';
import { storageSize } from './storageSize.ts';

const sam: TeamMe = { first: 'Sam', last: 'Rivera', nickname: 'Sparky', initials: 'SR', staff: false, number: '24', height: 70 };
const mine: Settings = { ...DEFAULT_SETTINGS, myName: 'Sam', me: { initials: 'S', staff: true, number: '7' } };
const after = (s: Settings, m?: TeamMe): Settings => ({ ...s, ...fromTeam(s, m) });

test('my info from the team app signs notes and sets the walk', () => {
  const s = after(mine, sam);
  assert.deepEqual([s.myName, s.me, s.personHeight], ['Sparky', { initials: 'SR', staff: false, number: '24' }, 70 / 12]);
  assert.equal(fromTeam(s, sam), undefined, 'the same again changes nothing');
  assert.equal(fullName(sam), 'Sam “Sparky” Rivera');
  assert.equal(fullName({ ...sam, nickname: 'Sam' }), 'Sam Rivera');
});

test('an empty field never wipes one filled in here', () => {
  const s = after(mine, { first: '', last: '', nickname: '', initials: '', number: '' });
  assert.deepEqual([s.myName, s.me, s.personHeight], ['Sam', mine.me, mine.personHeight]);
});

test('signing out keeps everything', () => {
  const s = after(after(mine, sam));
  assert.deepEqual([s.myName, s.me?.initials, s.personHeight, s.teamMe?.on], ['Sparky', 'SR', 70 / 12, false]);
});

test('a height set in the walk stays until it changes in the team app', () => {
  let s = { ...after(mine, sam), personHeight: 6 };
  s = after(s, { ...sam, number: '25' });
  assert.deepEqual([s.personHeight, s.me?.number], [6, '25']);
  s = after(after(s), { ...sam, number: '25' });
  assert.equal(s.personHeight, 6, 'also after signing out and back in');
  assert.equal(after(s, { ...sam, height: 71 }).personHeight, 71 / 12);
});

test('nothing private from the team app is kept in Dodgy', () => {
  const src = readFileSync(new URL('./teamMe.ts', import.meta.url), 'utf8').split('interface TeamMe')[1].split('}')[0];
  assert.doesNotMatch(src, /phone|email|instagram|pbl|wear|kit/i);
});

// Goldy (Dec 26): "Measure in GB for phone storage. Easier to read."
test('storage reads in GB, and small amounts in MB', () => {
  const MB = 1024 * 1024;
  assert.equal(storageSize(39_321.6 * MB), '38.4 GB');
  assert.equal(storageSize(215 * MB), '0.21 GB');
  assert.equal(storageSize(12.34 * MB), '12.3 MB');
  assert.equal(storageSize(0), '0.0 MB');
});
