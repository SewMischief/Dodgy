// Every note on this device, for the notes list's All page: on layouts, teams, and players, the general ones, and games.
// Loaded only when All is opened.
import { getMany, keys } from 'idb-keyval';
import type { BunkerType, Layout, LayoutNote } from '../lib/types';
import { listNotes } from '../track/gameNotesStore';
import { listMatches, loadTournaments } from '../track/store';
import { teamIn } from '../track/takenOff';
import { pastName, teamDirectory, type TeamFile } from '../track/teams';
import { aboutText } from './about';
import type { NotePlace } from './box';
import { asQuick } from './teamNotes';
import { waitingIn } from '../track/unsaved';
import { loadGeneral } from './save';

/** Where a note in the list opens: its own page, or the game it was made in. */
export type NoteTo = NotePlace | { match: string };
export interface NoteRow {
  note: LayoutNote;
  /** What it's about, then where it is. */
  where: string;
  to?: NoteTo;
}

export async function allNotes(library: BunkerType[]): Promise<NoteRow[]> {
  // Only what can hold notes: photos and recordings are big.
  const own = (await keys()).filter((k): k is string => typeof k === 'string' && /^(layout|track:teamfile):/.test(k));
  const [saved, general, games, tours, matches] = await Promise.all([getMany(own), loadGeneral(), listNotes(), loadTournaments(true, true), listMatches(true)]);
  const rows: NoteRow[] = general.map((note) => ({ note, where: 'General' }));
  const dir = teamDirectory(tours, []);
  const files = new Map<string, unknown>(own.map((key, i) => [key, saved[i]]));
  // One that waits for room is newer than what's saved.
  for (const f of waitingIn<TeamFile>('track:teamfile:')) files.set('track:teamfile:' + f.key, f);
  files.forEach((v, key) => {
    if (!v) return;
    if (key.startsWith('layout:')) rows.push(...onLayout(v as Layout, library));
    else {
      const f = v as TeamFile;
      const team = dir.find((t) => t.key === f.key);
      const name = team?.name ?? 'A team';
      rows.push(...asQuick(f.notes ?? []).map((note) => ({ note, where: name, to: { team: f.key } })));
      for (const [player, p] of Object.entries(f.players ?? {})) {
        const who = pastName(team, player);
        rows.push(...asQuick(p.notes ?? []).map((note) => ({ note, where: `${who} · ${name}`, to: { team: f.key, player } })));
      }
    }
  });
  const teamName = (tour: string, id: string) => {
    const t = tours.find((x) => x.id === tour);
    return (t && teamIn(t, id)?.name) ?? '?';
  };
  for (const g of games) {
    const m = matches.find((x) => x.id === g.matchId);
    if (!g.text?.trim()) continue;
    rows.push({ note: { id: g.id, text: g.text, at: g.at }, where: m ? `${teamName(m.tournamentId, m.teamA)} vs ${teamName(m.tournamentId, m.teamB)}` : 'A game', to: m && { match: m.id } });
  }
  return rows.sort((a, b) => b.note.at - a.note.at);
}

function onLayout(l: Layout, library: BunkerType[]): NoteRow[] {
  return (l.notes ?? []).map((note) => ({ note, where: note.about ? `${aboutText(l, library, note.about)} · ${l.name}` : l.name, to: { layout: l.id } }));
}

/** Every word typed has to be in the note, or in what it's about. */
export function findNotes(rows: NoteRow[], q: string): NoteRow[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter((r) => words.every((w) => `${r.note.text} ${r.where}`.toLowerCase().includes(w)));
}
