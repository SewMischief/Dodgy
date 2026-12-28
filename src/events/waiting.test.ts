// The "Waiting for layout" field: what Home shows for an event whose layout isn't out yet.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';

const { clear } = await import('idb-keyval');
const { deleteLayout, listLayouts, loadLayout, saveLayout } = await import('../lib/store.ts');
const { fieldLocked } = await import('../lib/fieldLock.ts');
const { homeField } = await import('./homeEvent.ts');
const { blankEvent, loadEvent, moveLayout, saveEvent } = await import('./store.ts');

const { rememberPick } = await import('./teamPick.ts');

const WAITING = 'waiting-for-layout';
const home = async () => {
  const { field, waiting, name } = await homeField();
  return [field, waiting, name];
};

beforeEach(async () => {
  await clear();
  localStorage.clear();
  await saveEvent({ ...blankEvent(), id: 'ev', name: 'Test Open 2027' });
  rememberPick({ can: true });
});

test('teammates only see it on the tournament that was made everyone’s default', async () => {
  await saveEvent({ ...(await loadEvent('ev'))!, teamTrip: { id: 'open', version: 1 } });
  for (const [pick, sees] of [[{ can: false }, undefined], [{ can: false, id: '' }, undefined], [{ can: false, id: 'other' }, undefined], [{ can: false, id: 'open' }, WAITING]] as const) {
    localStorage.clear();
    rememberPick(pick);
    assert.equal((await home())[1], sees, JSON.stringify(pick));
  }
});

test('an event with no layout has it on Home, but never as its own', async () => {
  assert.deepEqual(await home(), [undefined, WAITING, 'Test Open 2027']);
  const l = (await loadLayout(WAITING))!;
  assert.deepEqual([l.name, l.bunkers.length, new Set(l.bunkers.map((b) => b.id)).size], ['Waiting for layout', 74, 74]);
  assert.equal(fieldLocked({ ...l, savedAt: 1 }), false, 'so it never locks');
  assert.deepEqual((await loadEvent('ev'))!.layoutIds, [], 'and Scout, plans, and the to-do list still wait for the real one');
});

test('it’s only added where it’s needed', async () => {
  await saveLayout({ id: 'real', name: 'Real', createdAt: 1, updatedAt: 1, bunkers: [], zones: [] });
  await moveLayout('real', 'ev');
  assert.deepEqual(await home(), ['real', undefined, 'Test Open 2027']);
  assert.deepEqual((await listLayouts()).map((x) => x.id), ['real']);
});

test('changes to it stay, and once deleted it stays gone', async () => {
  await home();
  const l = (await loadLayout(WAITING))!;
  await saveLayout({ ...l, bunkers: l.bunkers.slice(1) });
  await home();
  assert.equal((await loadLayout(WAITING))!.bunkers.length, 73);
  await deleteLayout(WAITING);
  assert.deepEqual(await home(), [undefined, undefined, 'Test Open 2027']);
  assert.deepEqual(await listLayouts(), []);
});

test('the real layout takes over, and the changed one stays in Fields', async () => {
  await home();
  await saveLayout({ id: 'real', name: 'Real', createdAt: 1, updatedAt: 1, bunkers: [], zones: [] });
  await moveLayout('real', 'ev');
  assert.deepEqual(await home(), ['real', undefined, 'Test Open 2027']);
  assert.deepEqual([(await loadEvent('ev'))!.layoutIds, (await loadLayout(WAITING))?.name], [['real'], 'Waiting for layout']);
});

test('one that someone moved into an event is that event’s, not another’s', async () => {
  await home();
  await saveEvent({ ...blankEvent(), id: 'other', name: 'Other', start: '2020-01-01' });
  await moveLayout(WAITING, 'other');
  localStorage.setItem('dodgy:currentEvent', 'ev');
  assert.deepEqual(await home(), [undefined, undefined, 'Test Open 2027']);
});
