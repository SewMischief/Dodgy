import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, type Settings } from './types.ts';
import { fromTeam, fullName, type TeamMe } from './teamMe.ts';
import { storageSize } from './storageSize.ts';

const sam: TeamMe = { key: 'k-sam', first: 'Sam', last: 'Rivera', nickname: 'Sparky', initials: 'SR', staff: false, number: '24', height: 70 };
const mine: Settings = { ...DEFAULT_SETTINGS, myName: 'Sam', me: { initials: 'S', staff: true, number: '7' } };
const after = (s: Settings, m?: unknown): Settings => ({ ...s, ...fromTeam(s, m) });

test('my info from the team app signs notes and sets the walk', () => {
  const s = after(mine, sam);
  assert.deepEqual([s.myName, s.me, s.personHeight], ['Sparky', { initials: 'SR', staff: false, number: '24' }, 70 / 12]);
  assert.equal(fromTeam(s, sam), undefined, 'the same again changes nothing');
  assert.equal(fullName(sam), 'Sam “Sparky” Rivera');
  assert.equal(fullName({ ...sam, nickname: 'Sam' }), 'Sam Rivera');
});

test('an empty field never wipes one filled in here', () => {
  const s = after(mine, { key: 'k', first: '', last: '', nickname: '', initials: '', number: '' });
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

test('only the named fields are kept, whatever the team app sends', () => {
  const extras = { phone: '555-0100', email: 'sam@example.com', instagram: 'sam', pbl: '123456789', wear: [{ fit: 'L' }], trips: [1] };
  assert.deepEqual(after(mine, { ...sam, ...extras }), after(mine, sam));
  assert.deepEqual(Object.keys(after(mine, { ...sam, ...extras }).teamMe!.said).sort(), Object.keys(sam).sort());
});

test('a field of the wrong kind changes nothing', () => {
  const s = after(mine, sam);
  for (const odd of [null, {}, [], 0, '']) {
    const t = after(s, { key: 'k-sam', first: odd, last: odd, nickname: odd, initials: odd, staff: odd, number: odd, height: odd });
    assert.deepEqual([t.myName, t.me, t.personHeight], [s.myName, s.me, s.personHeight]);
  }
  for (const height of [5.8, 700, NaN]) assert.equal(after(s, { ...sam, height }).personHeight, 70 / 12);
  for (const none of [null, 'sam', 7]) assert.equal(after(s, none).teamMe?.on, false);
});

test('someone else signing in gets none of the last person’s info', () => {
  const kim = { key: 'k-kim', first: 'Kim', last: '', nickname: '', initials: '', number: '' };
  for (const before of [after(mine, sam), after(after(mine, sam))]) {
    const s = after(before, kim);
    assert.deepEqual([s.myName, s.me, s.personHeight], ['Kim', { initials: '', staff: false, number: '' }, DEFAULT_SETTINGS.personHeight]);
    assert.equal(after(s, sam).me?.initials, 'SR', 'and back again');
  }
});

// Goldy (Dec 26): "Measure in GB for phone storage. Easier to read."
test('storage reads in GB, and small amounts in MB', () => {
  const MB = 1024 * 1024;
  assert.equal(storageSize(39_321.6 * MB), '38.4 GB');
  assert.equal(storageSize(215 * MB), '0.21 GB');
  assert.equal(storageSize(12.34 * MB), '12.3 MB');
  assert.equal(storageSize(0), '0.0 MB');
});
