import { toShare } from '../notes/about';
import { cleanLayout, cleanMatch, cleanTournament } from '../lib/importCheck';
import { keepAnswers } from './merge';
import type { Layout } from '../lib/types';
import { checkMade, made, type Made } from '../lib/version';
import { farApart, norm } from '../lib/names';
import { loadLayout, newId, saveLayout } from '../lib/store';
import { cleanSent, eventFromFile, sentEvent, type SentEvent } from '../events/fromFile';
import { isPro } from '../events/pro';
import { loadAllEvents, saveEvent } from '../events/store';
import type { DodgyEvent } from '../events/types';
import { loadTeams } from '../library/store';
import { cleanNotes, type PackedNote } from './gameNotes';
import { packNotes, restoreNotes } from './gameNotesStore';
import { matchKey } from './keys';
import { mixSchedules } from './mixSchedules';
import type { Breakout, Match, Player, Team, Tournament } from './types';
import { loadBreakouts, loadMatch, loadTournaments, saveBreakouts, saveMatch, saveTournament } from './store';

// Sharing between staff iPads uses plain files (AirDrop, Messages, Files): no accounts, no servers.

export interface MatchFile {
  dodgy: 'match';
  v: 1;
  /** Which Dodgy made it (missing on files from before Plan B step 1). */
  made?: Made;
  match: Match;
  tournament: Tournament;
  /** Its event's trip in the team's app: everyone who starts from it has the same one (events/teamTrip.ts). */
  trip?: string;
  /** Its event's first day. */
  start?: string;
  /** What was typed or said in the game, with its audio. Only in someone's own backup, never in a log sent to others. */
  notes?: PackedNote[];
}

export interface TournamentFile {
  dodgy: 'tournament';
  v: 1;
  made?: Made;
  tournament: Tournament;
  trip?: string;
  start?: string;
  /** Its event's details, for a device that doesn't have it yet. */
  event?: SentEvent;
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

/** What a file says about its tournament's event, to tell which one it is on another device. */
const about = (tour: Tournament, events: DodgyEvent[]) => {
  const e = events.find((x) => x.tournamentId === tour.id);
  return { trip: e?.teamTrip?.id, start: e?.start };
};

export const matchFile = (match: Match, tournament: Tournament, events: DodgyEvent[], notes: PackedNote[] = []): MatchFile => ({
  dodgy: 'match', v: 1, match, tournament, ...about(tournament, events), ...(notes.length && { notes }),
});

/** `backup`: for this person to keep, so its notes and recordings go in. A log for others never has them. */
export async function exportMatch(m: Match, t: Tournament, backup = false): Promise<string> {
  const f: MatchFile = { ...matchFile(m, t, await loadAllEvents(), backup ? await packNotes([m.id]) : []), made: made([], [m]) };
  const res = await shareFile(`${safeName(t.name)}-${safeName(m.label || 'match')}${backup ? '-backup' : ''}.dodgymatch.json`, JSON.stringify(f));
  if (res !== 'cancelled') await saveMatch({ ...m, sharedAt: Date.now() });
  return res;
}

export async function exportMatches(ms: Match[], tours: Tournament[]): Promise<string> {
  const events = await loadAllEvents();
  const items = ms.flatMap((m) => tours.filter((t) => t.id === m.tournamentId).map((t) => matchFile(m, t, events)));
  const res = await shareFile(`dodgy-matches-${new Date().toISOString().slice(0, 10)}.dodgymatch.json`, JSON.stringify({ dodgy: 'bundle', v: 1, made: made([], ms), items }));
  if (res !== 'cancelled') for (const m of ms) await saveMatch({ ...m, sharedAt: Date.now() });
  return res;
}

export async function exportTournament(t: Tournament): Promise<string> {
  const layout = t.layoutId ? await loadLayout(t.layoutId) : undefined;
  const breakouts = t.layoutId ? await loadBreakouts(t.layoutId) : [];
  const events = await loadAllEvents();
  const event = sentEvent(events.find((e) => e.tournamentId === t.id));
  const f: TournamentFile = { dodgy: 'tournament', v: 1, made: made(breakouts), tournament: t, ...about(t, events), event, layout: layout && toShare(layout), breakouts };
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
  const events = await loadAllEvents();
  let matches = 0;
  let tours = 0;
  let skipped = 0;
  let damaged = 0;
  const news = new Set<string>();
  for (const it of items) {
    if (!it || typeof it !== 'object') continue;
    if (it.dodgy !== 'tournament' && it.dodgy !== 'match') continue;
    const t = cleanTournament(it.tournament);
    const sent = it.dodgy === 'match' ? cleanMatch(it.match) : undefined;
    if (!t || (it.dodgy === 'match' && !sent)) {
      damaged++;
      continue;
    }
    if (it.dodgy === 'tournament') {
      // The layout is checked first, so a broken one can't crash the field screens.
      it.layout = cleanLayout(it.layout);
      if (it.layout) {
        const have = await loadLayout(it.layout.id);
        if (!have) await saveLayout(it.layout);
      }
      const here = (await mergeTournament(t, it, events)).get(t.id) ?? t.id;
      const said = await eventFromFile((await loadTournaments(true)).find((x) => x.id === here) ?? t, { start: it.start, ...cleanSent(it.event) }, it.trip, it.layout?.id);
      if (said) news.add(said);
      if (it.layout && it.breakouts?.length) {
        const mine = await loadBreakouts(it.layout.id);
        const ids = new Set(mine.map((b) => b.id));
        await saveBreakouts(it.layout.id, [...mine, ...it.breakouts.filter((b) => !ids.has(b.id))]);
      }
      tours++;
    } else if (it.dodgy === 'match' && sent) {
      const m = inTour(sent, await mergeTournament(t, it, events));
      // Also with a game that's already here: notes this device doesn't have are added, and none is changed.
      await restoreNotes(cleanNotes(it.notes).filter((n) => n.note.matchId === m.id).map((n) => ({ ...n, note: { ...n.note, packed: undefined } })));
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
  return ['Added ' + parts.join(', '), ...news].join('. ');
}

type Ids = Map<string, string>;

/** What someone is called, or nothing if nobody filled it in. */
const called = (p: { name: string }) => (/^(unknown|new player)\b/i.test(p.name) ? '' : norm(p.name));

type Same<T> = (theirs: T, mine: T) => boolean;
const eq = (a?: string, b?: string) => !!a && a === b;

/** How to tell a player is the same one, best first. */
const PLAYER: Same<Player>[] = [
  (a, b) => a.id === b.id,
  (a, b) => eq(a.pid, b.pid),
  (a, b) => eq(called(a), called(b)) && a.number === b.number,
  (a, b) => eq(called(a), called(b)),
  // One that either of us has no name for.
  (a, b) => eq(a.number, b.number) && !(called(a) && called(b)),
];
/** And a team. `library`: the ids in mine. Two that it knows as different teams are, even with one name. */
const teamIs = (library: Set<string>): Same<Team>[] => [
  (a, b) => a.id === b.id,
  (a, b) => eq(a.lib, b.lib),
  (a, b) => eq(norm(a.name), norm(b.name)) && !(library.has(a.lib!) && library.has(b.lib!)),
];

/** Which of mine each of theirs is. Only where just one on each side fits, so nobody is guessed: the rest stay their own. */
function pairs<T>(theirs: T[], mine: T[], ways: Same<T>[]): Array<[T, T]> {
  const out: Array<[T, T]> = [];
  for (const same of ways) {
    const left = theirs.filter((t) => !out.some(([x]) => x === t));
    const free = mine.filter((m) => !out.some(([, x]) => x === m));
    for (const t of left) {
      const [m, ...more] = free.filter((x) => same(t, x));
      if (m && !more.length && left.filter((x) => same(x, m)).length === 1) out.push([t, m]);
    }
  }
  return out;
}

/** The ids my copy of a tournament has for what's in theirs. */
function idsHere(theirs: Tournament, mine: Tournament, library: Set<string>): Ids {
  const teams = pairs(theirs.teams, mine.teams, teamIs(library));
  const same = [[theirs, mine], ...teams, ...teams.flatMap(([a, b]) => pairs(a.players, b.players, PLAYER))];
  return new Map(same.filter(([a, b]) => a.id !== b.id).map(([a, b]) => [a.id, b.id]));
}

/** Ids are also inside longer keys ("A:player"), so every one in the text is changed. */
const withIds = <T,>(v: T, ids: Ids): T => (ids.size ? JSON.parse(JSON.stringify(v).replace(/[\w-]+/g, (w) => ids.get(w) ?? w)) : v);

/** A game from their copy of a tournament, in mine: with my ids, it has the same key as my own log of it. */
function inTour(m: Match, ids: Ids): Match {
  const next = withIds(m, ids);
  const label = m.key.split(':').slice(2).join(':');
  return next.teamA === m.teamA && next.teamB === m.teamB && next.tournamentId === m.tournamentId ? next : { ...next, key: matchKey(next.tournamentId, next.teamA, next.teamB, label) };
}

/**
 * Same tournament on two iPads: keep one tournament, add any teams or players that are missing. It's the same one when
 * both events are the same `trip` in the team's app, or it has the same id, or, typed in by hand on both, the very same
 * name. Returns the ids mine has instead of theirs.
 */
async function mergeTournament(theirs: Tournament, { trip, start }: Pick<MatchFile, 'trip' | 'start'>, events: DodgyEvent[]): Promise<Ids> {
  const all = await loadTournaments(true);
  const event = trip ? events.find((e) => e.teamTrip?.id === trip) : undefined;
  const named = (x: Tournament) => {
    const its = about(x, events);
    return isPro(x) && isPro(theirs) && norm(x.name) === norm(theirs.name) && !(trip && its.trip) && !farApart(start, its.start);
  };
  const mine = all.find((x) => x.id === event?.tournamentId) ?? all.find((x) => x.id === theirs.id) ?? all.find(named);
  if (!mine) {
    await saveTournament(theirs);
    if (event) {
      event.tournamentId = theirs.id;
      await saveEvent(event);
    }
    return new Map();
  }
  const ids = idsHere(theirs, mine, new Set((await loadTeams()).map((t) => t.id)));
  const t = withIds(theirs, ids);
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
  await saveTournament({
    ...mine,
    teams,
    ...mixSchedules(mine, t),
    // One that isn't on this device would keep the event's own from counting once it's added.
    layoutId: mine.layoutId ?? (t.layoutId && (await loadLayout(t.layoutId)) ? t.layoutId : undefined),
    updatedAt: Date.now(),
  });
  return ids;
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
