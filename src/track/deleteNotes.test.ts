import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';

const { addNote, clipAudio, deleteGameNotes, listNotes } = await import('./gameNotesStore.ts');

test('a deleted game takes its notes and recordings with it, and no other game’s', async () => {
  const note = (matchId: string) => ({ matchId, at: 1, text: matchId }) as unknown as Parameters<typeof addNote>[0];
  const [a, b] = [await addNote(note('gone'), 'audio-a'), await addNote(note('kept'), 'audio-b')];
  await addNote(note('gone'));
  await deleteGameNotes(['gone']);
  assert.deepEqual((await listNotes()).map((n) => n.id), [b.id]);
  assert.equal(await clipAudio(a.id), undefined);
  assert.equal(await clipAudio(b.id), 'audio-b');
});
