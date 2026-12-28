import { toShare } from '../notes/about';
import { cleanLayout, cleanMatch, cleanTournament } from '../lib/importCheck';
import { keepAnswers } from './merge';
import type { Layout } from '../lib/types';
import { checkMade, made, type Made } from '../lib/version';
import { loadLayout, newId, saveLayout } from '../lib/store';
import type { Breakout, Match, Tournament } from './types';
import { loadBreakouts, loadMatch, loadTournaments, saveBreakouts, saveMatch, saveTournament } from './store';

// Sharing between staff iPads uses plain files (AirDrop, Messages, Files): no accounts, no servers.

export interface MatchFile {
  dodgy: 'match';
  v: 1;
  /** Which Dodgy made it (missing on files from before Plan B step 1). */
  made?: Made;
  match: Match;
  tournament: Tournament;
}

export interface TournamentFile {
  dodgy: 'tournament';
  v: 1;
  made?: Made;
  tournament: Tournament;
  layout?: Layout;
  breakouts?: Breakout[];
}

type AnyFile = MatchFile | TournamentFile | { dodgy: 'bundle'; v: 1; made?: Made; items: Array<MatchFile | TournamentFile> };

export function safeName(s: string) {
  return (s || 'dodgy').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'dodgy';
}

export async function shareFile(name: string, content: string, type = 'application/json'): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([content], name, { type });
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
  if (nav.canShare && nav.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'downloaded';
}

export async function shareDataUrl(name: string, dataUrl: string) {
  const blob = await (await fetch(dataUrl)).blob();
  const file = new File([blob], name, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
  if (nav.canShare && nav.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return;
    } catch {
      /* fall through */
    }
  }
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export async function exportMatch(m: Match, t: Tournament): Promise<string> {
  const f: MatchFile = { dodgy: 'match', v: 1, made: made([], [m]), match: m, tournament: t };
  const res = await shareFile(`${safeName(t.name)}-${safeName(m.label || 'match')}.dodgymatch.json`, JSON.stringify(f));
  if (res !== 'cancelled') await saveMatch({ ...m, sharedAt: Date.now() });
  return res;
}

export async function exportMatches(ms: Match[], tours: Tournament[]): Promise<string> {
  const items: MatchFile[] = ms.map((m): MatchFile => ({ dodgy: 'match', v: 1, match: m, tournament: tours.find((t) => t.id === m.tournamentId)! })).filter((x) => x.tournament);
  const res = await shareFile(`dodgy-matches-${new Date().toISOString().slice(0, 10)}.dodgymatch.json`, JSON.stringify({ dodgy: 'bundle', v: 1, made: made([], ms), items }));
  if (res !== 'cancelled') for (const m of ms) await saveMatch({ ...m, sharedAt: Date.now() });
  return res;
}

export async function exportTournament(t: Tournament): Promise<string> {
  const layout = t.layoutId ? await loadLayout(t.layoutId) : undefined;
  const breakouts = t.layoutId ? await loadBreakouts(t.layoutId) : [];
  const f: TournamentFile = { dodgy: 'tournament', v: 1, made: made(breakouts), tournament: t, layout: layout && toShare(layout), breakouts };
  return shareFile(`${safeName(t.name)}.dodgytournament.json`, JSON.stringify(f));
}

/** Bring in a file from another staff member. Returns a short description of what was added. */
export async function importAny(text: string, myStaffId?: string): Promise<string> {
  let data: AnyFile;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('That file is not a Dodgy file.');
  }
  checkMade(data);
  const items = data.dodgy === 'bundle' ? data.items : [data];
  let matches = 0;
  let tours = 0;
  let skipped = 0;
  let damaged = 0;
  for (const it of items) {
    if (!it || typeof it !== 'object') continue;
    if (it.dodgy !== 'tournament' && it.dodgy !== 'match') continue;
    const t = cleanTournament(it.tournament);
    const m = it.dodgy === 'match' ? cleanMatch(it.match) : undefined;
    if (!t || (it.dodgy === 'match' && !m)) {
      damaged++;
      continue;
    }
    if (it.dodgy === 'tournament') {
      await mergeTournament(t);
      // The layout is checked first, so a broken one can't crash the field screens.
      it.layout = cleanLayout(it.layout);
      if (it.layout) {
        const have = await loadLayout(it.layout.id);
        if (!have) await saveLayout(it.layout);
      }
      if (it.layout && it.breakouts?.length) {
        const mine = await loadBreakouts(it.layout.id);
        const ids = new Set(mine.map((b) => b.id));
        await saveBreakouts(it.layout.id, [...mine, ...it.breakouts.filter((b) => !ids.has(b.id))]);
      }
      tours++;
    } else if (m) {
      await mergeTournament(t);
      if (m.staff && m.staff === myStaffId) {
        // My own match coming back: keep whichever is newer.
        const mine = await loadMatch(m.id);
        if (mine && mine.updatedAt >= m.updatedAt) {
          skipped++;
          continue;
        }
      }
      const existing = await loadMatch(m.id);
      if (existing && !existing.imported) {
        skipped++;
        continue;
      }
      await saveMatch({ ...(existing ? keepAnswers(existing, m) : m), imported: true });
      matches++;
    }
  }
  if (!matches && !tours && !skipped && damaged) throw new Error('That file is damaged, so nothing was added. Ask for it again.');
  if (!matches && !tours && !skipped) throw new Error('Nothing in that file could be read.');
  const parts = [];
  if (tours) parts.push(`${tours} tournament${tours > 1 ? 's' : ''}`);
  if (matches) parts.push(`${matches} match${matches > 1 ? 'es' : ''}`);
  if (skipped) parts.push(`${skipped} already here`);
  if (damaged) parts.push(`${damaged} damaged and left out`);
  return 'Added ' + parts.join(', ');
}

/** Same tournament on two iPads: keep one tournament, add any teams or players that are missing. */
async function mergeTournament(t: Tournament) {
  const all = await loadTournaments(true);
  const mine = all.find((x) => x.id === t.id);
  if (!mine) {
    await saveTournament(t);
    return;
  }
  const teams = [...mine.teams];
  for (const tm of t.teams) {
    const have = teams.find((x) => x.id === tm.id);
    if (!have) teams.push(tm);
    else {
      const ids = new Set(have.players.map((p) => p.id));
      const add = tm.players.filter((p) => !ids.has(p.id));
      if (add.length) teams[teams.indexOf(have)] = { ...have, players: [...have.players, ...add] };
    }
  }
  await saveTournament({ ...mine, teams, layoutId: mine.layoutId ?? t.layoutId, updatedAt: Date.now() });
}

export function csv(rows: Array<Array<string | number | undefined>>): string {
  return rows
    .map((r) =>
      r
        .map((v) => {
          const s = v === undefined ? '' : String(v);
          return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
        })
        .join(','),
    )
    .join('\n');
}

export { newId };
