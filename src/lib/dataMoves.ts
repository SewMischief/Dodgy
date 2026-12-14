// Undo or redo the two big data moves (Your profile › Undo a data move). These replace the hidden web addresses
// (?undo-events, ?redo-events, ?undo-library, ?redo-library) that were easy to trigger by mistake.
// Each changes the one-time step flags (src/lib/startupSteps.ts); the app then reloads so startup sees them.
import { get } from 'idb-keyval';
import { loadSettings, saveSettings } from './store';
import { hasFlag, withFlags } from './startup';

export type DataMove = 'events' | 'library' | 'ids';

export interface MoveRow {
  move: DataMove;
  name: string;
  /** In place on this device now. */
  on: boolean;
  /** Its safety copy is still on this device. */
  backup: boolean;
}

/** What each move is called, and whether it's in place on this device now. */
export async function dataMoves(): Promise<MoveRow[]> {
  const s = await loadSettings();
  return [
    { move: 'events', name: 'Sorting layouts into events', on: hasFlag(s, 'events-v1'), backup: !!(await get('backup:pre-events-v1')) },
    { move: 'library', name: 'The Library team list', on: hasFlag(s, 'library-v1'), backup: !!(await get('backup:pre-library-v1')) },
    // Only listed once it has run (or been undone) on this device.
    ...(hasFlag(s, 'ids-v1') || hasFlag(s, 'ids-v1-off') ? [{ move: 'ids' as const, name: 'Permanent IDs for teams and players', on: hasFlag(s, 'ids-v1'), backup: !!(await get('backup:pre-ids-v1')) }] : []),
  ];
}

/** Takes a move back out, and keeps it out until it's redone. */
export async function undoMove(move: DataMove): Promise<void> {
  const s = await loadSettings();
  if (move === 'events') {
    await (await import('../events/migrate')).undoEvents();
    await saveSettings(withFlags(s, ['events-v1-off'], ['events-v1']));
  } else if (move === 'ids') {
    await (await import('./idMoveRun')).undoIds();
    await saveSettings(withFlags(s, ['ids-v1-off'], ['ids-v1']));
  } else {
    await (await import('../library/migrate')).undoLibrary();
    await saveSettings(withFlags(s, ['library-v1-off'], ['library-v1']));
  }
}

/**
 * Lets a move run again the next time Dodgy opens. The Library's later additions (World Cup 2025 and the
 * Semi-Pro and WNXL teams) only add what's missing, so they run again too, and the Library comes back whole.
 */
export async function redoMove(move: DataMove): Promise<void> {
  const s = await loadSettings();
  await saveSettings(withFlags(s, [], move === 'events' ? ['events-v1-off'] : move === 'ids' ? ['ids-v1-off'] : ['library-v1-off', 'worldcup-2025', 'library-wc26-divs']));
}

/** The safety copy each move made before it ran, as a file to keep. */
export async function moveBackupFile(move: DataMove): Promise<File | undefined> {
  const b = await get(move === 'events' ? 'backup:pre-events-v1' : move === 'ids' ? 'backup:pre-ids-v1' : 'backup:pre-library-v1');
  if (!b) return undefined;
  return new File([JSON.stringify(b)], `dodgy-backup-before-${move}.json`, { type: 'application/json' });
}
