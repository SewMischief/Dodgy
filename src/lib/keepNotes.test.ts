import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { fullAfter, roomAgain } from '../../scripts/test-device.mjs';

const { clear, entries, get, set } = await import('idb-keyval');
const { loadTeamFile, moveTeamFile, saveTeamFile } = await import('../track/teams.ts');
const { undoMerge } = await import('./pblRun.ts');
const { undoIds } = await import('./idMoveRun.ts');
const { loadEvent, saveEvent } = await import('../events/store.ts');
const { buildLibrary, undoLibrary } = await import('../library/migrate.ts');

beforeEach(() => clear());
afterEach(roomAgain);

const note = (id: string) => ({ id, text: id, at: 1 });

test('renaming a team to a name with its own page keeps both pages’ player notes and plans', async () => {
  await saveTeamFile({ key: 'old', plan: 'Press', notes: [note('t1')], players: { zach: { notes: [note('p1')] } }, updatedAt: 1 });
  await saveTeamFile({ key: 'new', plan: 'Wait', notes: [note('t2')], players: { zach: { notes: [note('p2')] } }, updatedAt: 1 });
  await moveTeamFile('old', 'new');
  const f = await loadTeamFile('new');
  assert.deepEqual(f.players!.zach.notes.map((n) => n.id).sort(), ['p1', 'p2']);
  assert.deepEqual(f.notes.map((n) => n.id).sort(), ['t1', 't2']);
  assert.match(f.plan!, /Press[^]*Wait/);
  assert.equal(await get('track:teamfile:old'), undefined);
});

const page = (key: string) => ({ key, notes: [note(key)], updatedAt: 1 });
const pages = async () => (await entries()).map(([k]) => String(k)).filter((k) => k.startsWith('track:teamfile:'));

test('undoing a merge or the ID move that runs out of room takes no team page away', async () => {
  const pre = { at: 1, what: 'x', library: [], tours: [], layouts: [], files: { a: page('a'), b: page('b') } };
  for (const [undo, key] of [[undoMerge, 'backup:last-merge'], [undoIds, 'backup:pre-ids-v1']] as const) {
    await clear();
    await set(key, pre);
    await set('track:teamfile:id:kept', page('id:kept'));
    fullAfter(2);
    await assert.rejects(undo());
    roomAgain();
    assert.deepEqual(await pages(), ['track:teamfile:id:kept']);
    await undo().catch((e) => assert.fail(e));
    assert.deepEqual(await pages(), ['track:teamfile:a', 'track:teamfile:b']);
  }
});

test('undoing the Library move and redoing it brings back teams added by hand', async () => {
  await set('library:teams', [{ id: 'L1', key: 'handmade', name: 'Handmade', division: 'Pro X-Ball', players: [], updatedAt: 1 }]);
  await undoLibrary();
  assert.equal(await get('library:teams'), undefined);
  await buildLibrary();
  assert.deepEqual(((await get('library:teams')) as Array<{ name: string }>).map((t) => t.name), ['Handmade']);
});

test('redoing the Library keeps two teams with one name in different divisions, and each event uses its own division’s', async () => {
  await clear();
  const roster = [{ id: 'p1', name: 'Ann', number: '1' }];
  const pro = { id: 'P', key: 'los angeles collision', name: 'Los Angeles Collision', division: 'Pro X-Ball', players: roster, updatedAt: 1 };
  await set('library:teams', [pro, { ...pro, id: 'S', division: 'Semi-Pro X-Ball', players: [] }]);
  await set('track:tournaments', [{ id: 't', name: 'Cup', division: 'Pro X-Ball', createdAt: 1, updatedAt: 1, teams: [{ id: 'x', name: 'Los Angeles Collision', players: roster }] }, { id: 't2', name: 'Cup Semi', division: 'Semi-Pro X-Ball', createdAt: 1, updatedAt: 1, teams: [{ id: 'y', name: 'Los Angeles Collision', players: [] }] }]);
  await saveEvent({ id: 'e', name: 'Cup', status: 'setup', tournamentId: 't', createdAt: 1, updatedAt: 1, layoutIds: [], checklist: [] } as never);
  await saveEvent({ id: 'e2', name: 'Cup Semi', status: 'setup', tournamentId: 't2', createdAt: 1, updatedAt: 1, layoutIds: [], checklist: [] } as never);
  await undoLibrary();
  await buildLibrary();
  assert.deepEqual(((await get('library:teams')) as Array<{ id: string }>).map((t) => t.id), ['P', 'S']);
  assert.deepEqual((await loadEvent('e'))?.entries?.map((x) => x.teamId), ['P']);
  assert.deepEqual((await loadEvent('e2'))?.entries?.map((x) => x.teamId), ['S']);
});
