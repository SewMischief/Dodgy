import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';

const { clear } = await import('idb-keyval');
const { deleteLayout, dropPhoto, loadPhoto, saveLayout, savePhoto } = await import('./store.ts');

beforeEach(() => clear());

const field = (id: string, photo = 'p1') =>
  ({ id, name: id, createdAt: 1, updatedAt: 1, bunkers: [], zones: [], backdrop: { photo, w: 1, h: 1, x: 0, y: 0, ftPerPx: 1, rot: 0, fade: 0 } }) as never;

test('deleting a duplicate leaves the original’s photo, and deleting the last one takes it', async () => {
  await savePhoto('p1', 'data:photo');
  await saveLayout(field('a'));
  await saveLayout(field('copy'));
  await deleteLayout('copy');
  assert.equal(await loadPhoto('p1'), 'data:photo');
  await deleteLayout('a');
  assert.equal(await loadPhoto('p1'), undefined);
});

test('taking the photo off one layout (or Save doing it) leaves it on the other', async () => {
  await savePhoto('p1', 'data:photo');
  await saveLayout(field('a'));
  await saveLayout(field('copy'));
  await dropPhoto('p1', 'copy');
  assert.equal(await loadPhoto('p1'), 'data:photo');
  await dropPhoto('p1', 'copy');
  await deleteLayout('a');
  // 'copy' still names it here, as its own save hasn't landed yet: it stays.
  assert.equal(await loadPhoto('p1'), 'data:photo');
});
