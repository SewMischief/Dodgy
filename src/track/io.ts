import { toShare } from '../notes/about';
import { cameIn, cleanLayout, cleanMatch, cleanTournament } from '../lib/importCheck';
import { keepAnswers } from './merge';
import type { Layout } from '../lib/types';
import { checkMade, made, type Made } from '../lib/version';
import { farApart, listText, norm } from '../lib/names';
import { loadLayout, newId, saveLayout } from '../lib/store';
import { cleanSent, eventFromFile, lastShared, newPlayers, remember, sentEvent, withHad, type News, type SentEvent } from '../events/fromFile';
import { isPro } from '../events/pro';
import { loadAllEvents, saveEvent } from '../events/store';
import type { DodgyEvent } from '../events/types';
import { loadTeams } from '../library/store';
import { cleanNotes, type PackedNote } from './gameNotes';
import { packNotes, restoreNotes } from './gameNotesStore';
import { matchKey } from './keys';
import { fillSchedule, mixSchedules } from './mixSchedules';
import { offIn, offTeams } from './takenOff';
import type { Breakout, Match, Player, Said, Team, Tournament } from './types';
import { keepMatch, loadBreakouts, loadMatch, loadTournaments, saveBreakouts, saveMatch, saveTournament } from './store';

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

/** A log says who in its game was taken off (`past`), so it never puts them back on anyone's roster. `tournament`: as it's saved, not as a screen shows it (withNames). */
export const matchFile = (match: Match, tournament: Tournament, events: DodgyEvent[], notes: PackedNote[] = []): MatchFile => {
  const past = offIn(tournament, [match]);
  return { dodgy: 'match', v: 1, match, tournament: { ...tournament, past: past.length ? past : undefined, got: undefined, had: undefined }, ...about(tournament, events), ...(notes.length && { notes }) };
};

/** `backup`: for this person to keep, so its notes and recordings go in. A log for others never has them. */
export async function exportMatch(m: Match, t: Tournament, backup = false): Promise<string> {
  const f: MatchFile = { ...matchFile(m, t, await loadAllEvents(), backup ? await packNotes([m.id]) : []), made: made([], [m]) };
  const res = await shareFile(`${safeName(t.name)}-${safeName(m.label || 'match')}${backup ? '-backup' : ''}.dodgymatch.json`, JSON.stringify(f));
  if (res !== 'cancelled') await keepMatch({ ...m, sharedAt: Date.now() });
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
  const f: TournamentFile = { dodgy: 'tournament', v: 1, made: made(breakouts), tournament: { ...t, had: undefined, past: undefined }, ...about(t, events), event, layout: layout && toShare(layout), breakouts };
  const res = await shareFile(`${safeName(t.name)}.dodgytournament.json`, JSON.stringify(f));
  if (res !== 'cancelled') await saveTournament(withHad(t));
  return res;
}

/** Bring in a file from another staff member. Returns a short description of what was added. */
export async function importAny(text: string): Promise<string> {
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
  let updated = 0;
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
      if (it.layout) it.layout.marks = cameIn(it.layout.marks ?? []);
      let otherLayout = false;
      if (it.layout) {
        const have = await loadLayout(it.layout.id);
        if (!have) await saveLayout(it.layout);
        else otherLayout = JSON.stringify(cleanLayout(toShare(have))?.bunkers) !== JSON.stringify(it.layout.bunkers);
      }
      const facts = { start: it.start, ...cleanSent(it.event) };
      const { ids, tour, was, news: more, said, old } = await mergeTournament(t, it, events, facts);
      const ev = await eventFromFile(tour, old ? {} : facts, said, it.trip, it.layout?.id);
      if (!old) await saveTournament(withHad({ ...tour, got: remember(was?.got, withIds(t, ids), facts) }, withIds(t, ids)));
      if (ev.made) news.add(ev.made);
      const fresh = [...ev.news.fresh, ...more.fresh];
      const kept = old ? [] : [...ev.news.kept, ...more.kept, ...(otherLayout ? ['the layout'] : [])];
      if (was && fresh.length) news.add(`New for ${tour.name}: ${listText(fresh)}`);
      else if (was && !ev.made) news.add(old ? `A newer file of ${tour.name} came before this one, so nothing was changed` : `Nothing new for ${tour.name}`);
      if (kept.length) news.add(`Different in the file, so yours stayed: ${listText(kept)}`);
      if (it.layout && it.breakouts?.length) {
        const mine = await loadBreakouts(it.layout.id);
        const ids = new Set(mine.map((b) => b.id));
        await saveBreakouts(it.layout.id, [...mine, ...it.breakouts.filter((b) => !ids.has(b.id))]);
      }
      if (was) updated++;
      else tours++;
    } else if (it.dodgy === 'match' && sent) {
      // Deleted where the log was made: it comes only for its names, and isn't put on a list here.
      const { ids, tour } = await mergeTournament(it.tournament.gone ? { ...t, gone: true } : t, it, events);
      const m = inTour(sent, ids);
      // Also with a game that's already here: notes this device doesn't have are added, and none is changed.
      await restoreNotes(cleanNotes(it.notes).filter((n) => n.note.matchId === m.id).map((n) => ({ ...n, note: { ...n.note, packed: undefined } })));
      const here = await loadMatch(m.id);
      // An older copy never takes the place of a newer one. My own changes only for one with everything mine has.
      const older = !!here && here.updatedAt > m.updatedAt;
      const loses = !!here && !here.imported && !older && hasMore(here, m);
      if (here && (older || loses || (!here.imported && here.updatedAt === m.updatedAt))) {
        // What was settled in it still comes along.
        const { picks, same, fixes } = keepAnswers(here, m);
        if (here.imported) await saveMatch({ ...here, ...(picks && { picks }), ...(same && { same }), ...(fixes && { fixes }) });
        if (older) news.add('The one here is newer, so it stayed');
        if (loses) news.add('Yours has things that aren’t in the file, so yours stayed');
        skipped++;
        continue;
      }
      // Game over, once tapped on my own, stays tapped.
      await saveMatch({ ...(here ? keepAnswers(here, m) : m), ...(here && !here.imported && { endedAt: m.endedAt ?? here.endedAt }), imported: here ? here.imported : true });
      matches++;
      if (tour.gone) news.add(`${tour.name} was deleted, so its games are in Stats, All tournaments`);
    }
  }
  if (!matches && !tours && !updated && !skipped && damaged) throw new Error('That file is damaged, so nothing was added. Ask for it again.');
  if (!matches && !tours && !updated && !skipped) throw new Error('Nothing in that file could be read.');
  const parts = [];
  if (tours) parts.push(`${tours} tournament${tours > 1 ? 's' : ''}`);
  if (matches) parts.push(`${matches} match${matches > 1 ? 'es' : ''}`);
  if (skipped) parts.push(`${skipped} already here`);
  if (damaged) parts.push(`${damaged} damaged and left out`);
  return [...(parts.length ? ['Added ' + parts.join(', ')] : []), ...news].join('. ');
}

export type Ids = Map<string, string>;
/** `was`: mine before, if I had it. `said`, `old`: see lastShared. */
interface Merged {
  ids: Ids;
  tour: Tournament;
  was?: Tournament;
  news: News;
  said?: Said;
  old?: boolean;
}

/** What someone is called, or nothing if nobody filled it in. */
const called = (p: { name: string }) => (/^(unknown|new player)\b/i.test(p.name) ? '' : norm(p.name));

type Library = Array<{ id: string; name: string }>;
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
/** Between two events, numbers change: only their name, or who they are in the Library, says it's them. */
export const NAMED = PLAYER.slice(0, 4);
/** Which team in my Library this is: the one it's linked to, else the only one of that name. */
const inLibrary = (t: Team, library: Library) => {
  if (library.some((l) => l.id === t.lib)) return t.lib;
  const [one, ...more] = library.filter((l) => eq(norm(l.name), norm(t.name)));
  return more.length ? undefined : one?.id;
};
/**
 * And a team. Two that my Library knows as different teams are, even with one name or one id: the same open place on the
 * trip can be filled in as another team on each device.
 */
const teamIs = (library: Library): Same<Team>[] => {
  const apart: Same<Team> = (a, b) => {
    const [x, y] = [inLibrary(a, library), inLibrary(b, library)];
    return !!x && !!y && x !== y;
  };
  return [
    (a, b) => a.id === b.id && eq(norm(a.name), norm(b.name)),
    (a, b) => eq(a.lib, b.lib),
    (a, b) => eq(norm(a.name), norm(b.name)) && !apart(a, b),
    (a, b) => a.id === b.id && !apart(a, b),
  ];
};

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

/** First only those on both lists, then with whoever was taken off one (`off`): they never stand in the way of someone who's still on it. */
const offLast = <T,>(ways: Same<T>[], off: (x: T) => boolean): Same<T>[] => [false, true].flatMap((any) => ways.map((same): Same<T> => (a, b) => (off(a) || off(b)) === any && same(a, b)));

/** The ids my copy of a tournament has for what's in theirs. */
export function idsHere(theirs: Tournament, mine: Tournament, library: Library, players = PLAYER): Ids {
  const past = new Set<Team | Player>([theirs, mine].flatMap((t) => (t.past ?? []).flatMap((x) => [x, ...x.players])));
  const off = (x: Team | Player) => past.has(x);
  const [theirTeams, myTeams] = [theirs, mine].map((t) => [...t.teams, ...offTeams(t)]);
  const teams = pairs(theirTeams, myTeams, offLast(teamIs(library), off));
  const everyone = (t: Tournament, { id }: Team) => [...t.teams, ...(t.past ?? [])].flatMap((x) => (x.id === id ? x.players : []));
  const same = [[theirs, mine], ...teams, ...teams.flatMap(([a, b]) => pairs(everyone(theirs, a), everyone(mine, b), offLast(players, off)))];
  const ids: Ids = new Map(same.filter(([a, b]) => a.id !== b.id).map(([a, b]) => [a.id, b.id]));
  // A new team whose id is another team's here gets its own, the same one each time it comes.
  for (const t of theirTeams) {
    if (!teams.some(([a]) => a === t) && myTeams.some((m) => m.id === t.id)) ids.set(t.id, `${t.id}-${norm(t.name).replace(/[^a-z0-9]/g, '')}`);
  }
  return ids;
}

/** Whether my log has anything scouted that the other version of it lacks: a point, its result, a call in it, or a timeout. */
function hasMore(mine: Match, other: Match): boolean {
  const points = new Map(other.points.map((p) => [p.id, p]));
  return (
    mine.timeoutsA > other.timeoutsA ||
    mine.timeoutsB > other.timeoutsB ||
    mine.points.some((p) => {
      const q = points.get(p.id);
      if (!q) return p.done || p.events.length > 0;
      const calls = new Set(q.events.map((e) => e.id));
      return (p.done && !q.done) || (p.winner && !q.winner) || p.events.some((e) => !calls.has(e.id));
    })
  );
}

/** Ids are also inside longer keys ("A:player"), so every one in the text is changed. */
export const withIds = <T,>(v: T, ids: Ids): T => (ids.size ? JSON.parse(JSON.stringify(v).replace(/[\w-]+/g, (w) => ids.get(w) ?? w)) : v);

/** A game from their copy of a tournament, in mine: with my ids, it has the same key as my own log of it. */
function inTour(m: Match, ids: Ids): Match {
  const next = withIds(m, ids);
  const label = m.key.split(':').slice(2).join(':');
  return next.teamA === m.teamA && next.teamB === m.teamB && next.tournamentId === m.tournamentId ? next : { ...next, key: matchKey(next.tournamentId, next.teamA, next.teamB, label) };
}

/**
 * Same tournament on two iPads: keep one tournament, add any teams or players that are missing. It's the same one when
 * both events are the same `trip` in the team's app, or it has the same id, or, typed in by hand on both, the very same
 * name. `sent`: the event itself was sent, so what they changed comes too. Returns the ids mine has instead of theirs.
 */
async function mergeTournament(theirs: Tournament, { trip, start }: Pick<MatchFile, 'trip' | 'start'>, events: DodgyEvent[], sent?: Partial<SentEvent>): Promise<Merged> {
  const all = await loadTournaments(true);
  const event = trip ? events.find((e) => e.teamTrip?.id === trip) : undefined;
  const named = (x: Tournament) => {
    const its = about(x, events);
    return isPro(x) && isPro(theirs) && norm(x.name) === norm(theirs.name) && !(trip && its.trip) && !farApart(start, its.start);
  };
  // Of two with that name, the one an event here uses.
  const byName = all.filter(named);
  const mine = all.find((x) => x.id === event?.tournamentId) ?? all.find((x) => x.id === theirs.id) ?? byName.find((x) => events.some((e) => e.tournamentId === x.id)) ?? byName[0];
  // A layout that isn't on this device would keep the event's own from counting once it's added.
  const layoutId = theirs.layoutId && (await loadLayout(theirs.layoutId)) ? theirs.layoutId : undefined;
  if (!mine) {
    const tour = { ...theirs, layoutId, got: undefined };
    await saveTournament(tour);
    if (event && !tour.gone) {
      event.tournamentId = theirs.id;
      await saveEvent(event);
    }
    return { ids: new Map(), tour, news: { fresh: [], kept: [] } };
  }
  const ids = idsHere(theirs, mine, await loadTeams());
  const t = withIds(theirs, ids);
  const { said, old } = sent ? lastShared(mine.got, t.got, sent) : { old: true };
  const { teams, changed, kept } = old ? { teams: [...mine.teams], changed: 0, kept: 0 } : newPlayers(mine.teams, t.teams, said);
  const known = new Set(said?.games);
  // Taken off here since a file had it. A scout's log still brings its players: its game needs their names.
  const off = new Set(sent && mine.had);
  const plan = old ? { next: fillSchedule(mine, t), kept: 0, gone: 0 } : mixSchedules(mine, t, (v) => known.has(v), (v) => off.has(v));
  let added = 0;
  for (const tm of t.teams) {
    const have = teams.find((x) => x.id === tm.id);
    if (!have && off.has(tm.id)) continue;
    if (!have) teams.push(tm), added++;
    else {
      const ids = new Set(have.players.map((p) => p.id));
      const add = tm.players.filter((p) => !ids.has(p.id) && !off.has(p.id));
      added += add.length;
      if (add.length) teams[teams.indexOf(have)] = { ...have, players: [...have.players, ...add] };
    }
  }
  const tour: Tournament = {
    ...mine,
    teams,
    past: [...(mine.past ?? []), ...(t.past ?? [])],
    ...plan.next,
    layoutId: mine.layoutId ?? layoutId,
    updatedAt: Date.now(),
  };
  await saveTournament(tour);
  const some = (n: number, one: string) => (n ? [`${n} ${one}${n > 1 ? 's' : ''}`] : []);
  const news = {
    fresh: [...(added || changed ? ['teams and players'] : []), ...(JSON.stringify(tour.games) !== JSON.stringify(mine.games) ? ['the schedule'] : [])],
    kept: [...some(kept, 'player'), ...some(plan.kept, 'game'), ...some(plan.gone, 'game they took off')],
  };
  return { ids, tour, was: mine, news, said, old };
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
