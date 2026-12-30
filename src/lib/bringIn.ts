// Import (Plan B step 2): one button on Your profile for any Dodgy file that arrived by AirDrop, Messages, or
// Files. On iPhone and iPad the Home Screen app keeps its data apart from Safari, so a file opened in Safari
// never reaches the app; this is how it gets in. The file says what it is, and goes where it belongs.
export type FileKind = 'backup' | 'track' | 'archive' | 'layout' | 'notes' | 'watch' | 'unknown';

/** What a file is, read without changing anything. */
export function kindOf(text: string): FileKind {
  const t = text.trim();
  if (t.startsWith('DODGY1:')) return 'layout';
  let d: Record<string, unknown>;
  try {
    d = JSON.parse(t);
  } catch {
    return 'unknown';
  }
  if (!d || typeof d !== 'object') return 'unknown';
  if (d.dodgy === 'backup') return 'backup';
  if (d.dodgy === 'match' || d.dodgy === 'tournament' || d.dodgy === 'bundle') return 'track';
  if (d.dodgyArchive === 1) return 'archive';
  if (d.kind === 'dodgy-notes') return 'notes';
  if (d.kind === 'dodgy-watch') return 'watch';
  if (Array.isArray(d.bunkers)) return 'layout';
  return 'unknown';
}

export type BringInResult = { message: string } | { backup: { text: string; at: number; items: number } };

/** Brings one file in. A full backup isn't restored here: it comes back for the "Restore?" question first. */
export async function bringIn(text: string, staffId?: string): Promise<BringInResult> {
  switch (kindOf(text)) {
    case 'backup': {
      const r = (await import('./backup')).readBackup(text);
      return { backup: { text, at: r.at, items: r.items } };
    }
    case 'track':
      return { message: await (await import('../track/io')).importAny(text, staffId) };
    case 'archive': {
      const r = await (await import('../archive/store')).importPack(text);
      return { message: `${r.name} added to the Archive.` };
    }
    case 'layout': {
      const share = await import('./share');
      const l = share.codeToLayout(text);
      await (await import('./store')).saveLayout(l);
      await share.addSentBreakouts(l.id, text);
      return { message: `Layout “${l.name}” added to Fields.` };
    }
    case 'notes':
      return { message: 'That’s a team notes file. Open the layout it belongs to, then Notes › Add team notes from a file.' };
    case 'watch': {
      const c = await (await import('../watch/store')).addCopy(text);
      const games = c.games.filter((g) => g.points.length || g.jumps.length).length;
      return { message: `Scouting from ${c.by.trim() || 'a watcher'} added: ${games} ${games === 1 ? 'game' : 'games'} and ${c.notes.length} team ${c.notes.length === 1 ? 'note' : 'notes'}. See Review › Games.` };
    }
    default:
      throw new Error('That isn’t a Dodgy file.');
  }
}
