import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';
import type { BunkerType, Layout, LayoutNote } from '../lib/types.ts';

const { cleanAbout, aboutNow, aboutOf, aboutText, noteDots, toShare, withNote } = await import('./about.ts');
const { asQuick, fileWithNote, teamsNow } = await import('./teamNotes.ts');

const layout = (patch: Partial<Layout> = {}): Layout => ({
  id: 'l', name: 'World Cup', createdAt: 1, updatedAt: 1,
  bunkers: [{ id: 'b1', typeId: 'giantbrick', x: 75, y: 60, name: 'Middle brick' }, { id: 'b2', typeId: 'can', x: 10, y: 20 }] as Layout['bunkers'],
  zones: [{ id: 'z1', name: 'Gateway', points: [0, 0, 10, 0, 10, 10, 0, 10], color: '#fff' }],
  marks: [{ id: 'm1', layer: 'lane', points: [5, 6, 50, 60] }],
  ...patch,
});
const L = [{ id: 'giantbrick', name: 'Giant brick' }, { id: 'can', name: 'Can' }] as BunkerType[];
const note = (about?: LayoutNote['about'], id = 'n'): LayoutNote => ({ id, text: 'soft', at: 1, about });

test('a note knows its bunker, shot, or zone by name', () => {
  assert.equal(aboutOf(layout(), L, 'bunker', 'b1')?.name, 'Middle brick');
  assert.ok(aboutOf(layout(), L, 'shot', 'm1')?.name);
  assert.equal(aboutOf(layout(), L, 'zone', 'z1')?.name, 'Gateway');
  assert.equal(aboutOf(layout(), L, 'bunker', 'nope'), undefined);
});

test('a moved or renamed bunker keeps its note; a deleted one leaves the note saying what it was about', () => {
  const a = aboutOf(layout(), L, 'bunker', 'b1')!;
  const [b1, b2] = layout().bunkers;
  const moved = layout({ bunkers: [{ ...b1, x: 20, y: 30, name: 'Brick' }, b2], notes: [note(a)] });
  assert.equal(aboutText(moved, L, a), 'Brick');
  assert.deepEqual(noteDots(moved, L), [{ id: 'b1', x: 20, y: 30 }]);
  const gone = layout({ bunkers: [b2], notes: [note(a)] });
  assert.equal(aboutText(gone, L, a), 'Was on Middle brick');
  assert.deepEqual(noteDots(gone, L), []);
});

test('a note never lands on another bunker that has the same id', () => {
  const a = aboutOf(layout(), L, 'bunker', 'b1')!;
  const other = layout({ bunkers: [{ ...layout().bunkers[1], id: 'b1' }], notes: [note(a)] });
  assert.equal(aboutNow(other, L, a), undefined);
  assert.deepEqual(noteDots(other, L), []);
});

test('one dot for each thing, and none for a note on the whole field', () => {
  const l = layout();
  const at = (k: 'bunker' | 'shot' | 'zone', id: string) => aboutOf(l, L, k, id);
  l.notes = [note(at('bunker', 'b1'), '1'), note(at('bunker', 'b1'), '2'), note(at('shot', 'm1'), '3'), note(at('zone', 'z1'), '4'), note(undefined, '5')];
  assert.deepEqual(noteDots(l, L), [{ id: 'b1', x: 75, y: 60 }, { id: 'm1', x: 5, y: 6 }, { id: 'z1', x: 5, y: 5 }]);
});

test('saving adds a note, changes it in place, and takes it out once it has no words', () => {
  const a = withNote([], note());
  assert.equal(withNote(a, { ...note(), text: 'new' })[0].text, 'new');
  assert.deepEqual(withNote(a, { ...note(), text: '  ' }), []);
});

test('a note from a file keeps what it’s about, and a bad tag is dropped', () => {
  const about = { kind: 'bunker' as const, id: 'b1', name: 'Middle brick', type: 'giantbrick' };
  assert.deepEqual(cleanAbout(about), about);
  assert.equal(cleanAbout({ kind: 'other', id: 'x', name: 'y' }), undefined);
  assert.equal(cleanAbout('x'), undefined);
});

test('a quick note on a player is marked just for its writer, and a change keeps who wrote an older one', () => {
  const f = { key: 'k', notes: [], updatedAt: 0, players: { p: { notes: [{ id: 'old', text: 'a', at: 1, by: 'Coach' }] } } };
  const next = fileWithNote(fileWithNote(f, 'p', note(undefined, 'new')), 'p', { id: 'old', text: 'b', at: 1 });
  assert.deepEqual(next.players!.p.notes, [{ id: 'new', text: 'soft', at: 1, mine: true }, { id: 'old', text: 'b', at: 1, by: 'Coach' }]);
  assert.deepEqual(asQuick(next.players!.p.notes).map((n) => n.id), ['new', 'old']);
  assert.deepEqual(fileWithNote(next, 'p', { ...note(undefined, 'new'), text: '' }).players!.p.notes.length, 1);
});

test('players come from a team’s newest year, even when an old tournament was added later', () => {
  const team = (name: string, tour: string, createdAt: number) => ({ name, seen: [{ tour: { name: tour, createdAt } }] });
  const now = team('Red Legion', 'World Cup 2026', 1);
  const old = team('Red  legion', 'World Cup 2021', 2);
  const gone = team('Moscow', 'World Cup 2021', 2);
  assert.deepEqual(teamsNow([gone, old, now]), [now, gone]);
});

test('a layout that leaves the device never has the notes that are just for you', () => {
  const l = layout({ notes: [{ id: 'a', text: 'mine', at: 1 }, { id: 'b', text: 'ours', at: 1, team: true }] });
  assert.deepEqual(toShare(l).notes?.map((n) => n.id), ['b']);
  assert.equal(l.notes?.length, 2);
});
