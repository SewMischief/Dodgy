// The Archive (docs/restructure-plan.md, Phase 6): each closed event packed into one small text file.
// The pack is plain JSON text: easy to read, share, and keep. Nothing leaves the live lists: the event's layouts stay in
// Fields to walk and play (Goldy, Dec 28), and its tournament and matches keep counting in Stats and on team pages.
import { toShare } from '../notes/about';
import { checkMade, made, type Made } from '../lib/version';
import { del, get, set } from 'idb-keyval';
import { loadLayout, newId, saveLayout } from '../lib/store';
import type { Layout } from '../lib/types';
import { cleanLayout, cleanMatch, cleanTournament } from '../lib/importCheck';
import { plainMarks } from '../lib/marks';
import { isPlanBreakout, listMatches, loadBreakouts, loadMatches, loadTournaments, saveBreakouts, saveMatch, saveTournament } from '../track/store';
import { keepPast } from '../track/takenOff';
import type { Breakout, Match, Tournament } from '../track/types';
import { cleanNotes, type PackedNote } from '../track/gameNotes';
import { markPacked, markUnpacked, packNotes, restoreNotes } from '../track/gameNotesStore';
import { loadAllEvents, loadEvent, saveEvent } from '../events/store';
import { pickEvent } from '../events/pick';
import type { DodgyEvent } from '../events/types';

const K_INDEX = 'archive:index';
const packKey = (id: string) => `archive:${id}`;

export interface ArchivePack {
  dodgyArchive: 1;
  packedAt: number;
  /** Which Dodgy packed it (missing on packs from before Plan B step 1). */
  made?: Made;
  event: DodgyEvent;
  layouts: Layout[];
  breakouts: Record<string, Breakout[]>;
  tournament?: Tournament;
  matches: Match[];
  /** The games' talk and notes, with clip audio (Plan B step 3a; missing on older packs). */
  notes?: PackedNote[];
  /** Its layouts are in Fields, so those are the ones that count, like its tournament and games in Scout (missing on packs from before v4.08, which took the layouts out). */
  out?: true;
}

export interface ArchiveRow {
  id: string; // the event id
  name: string;
  place?: string;
  start?: string;
  end?: string;
  packedAt: number;
  size: number; // bytes of text
  layouts: number;
  teams: number;
  /** Games with a score. */
  games: number;
  matches: number;
  /** Our record that weekend, e.g. "3–2", or "3–2–1" with a tie, or '' when we didn't play. */
  record: string;
  /** Its tournament (missing on older rows). */
  tour?: string;
}

const index = async () => ((await get(K_INDEX)) as ArchiveRow[] | undefined) ?? [];

/** Every closed event, with its scores and games as they are now. */
export async function listArchive(): Promise<ArchiveRow[]> {
  const [rows, events, tours, games] = await Promise.all([index(), loadAllEvents(), loadTournaments(), listMatches()]);
  const now = rows.map((r) => {
    const id = r.tour ?? events.find((e) => e.id === r.id)?.tournamentId;
    const tour = tours.find((t) => t.id === id);
    return { ...r, ...(tour && scoresOf(tour)), ...(id && { matches: games.filter((m) => m.tournamentId === id).length }) };
  });
  return now.sort((a, b) => (b.start ?? '').localeCompare(a.start ?? ''));
}

export async function loadPack(id: string): Promise<ArchivePack | undefined> {
  const text = await packText(id);
  if (!text) return undefined;
  const p = JSON.parse(text) as ArchivePack;
  if (!p.out) return p;
  // Drawn on, scouted, added to, or renamed since it closed: as it all is on this device now.
  const event = (await loadEvent(id)) ?? p.event;
  const layouts: Layout[] = [];
  const breakouts: ArchivePack['breakouts'] = {};
  for (const lid of event.layoutIds) {
    const live = await loadLayout(lid);
    const l = live ?? p.layouts.find((x) => x.id === lid);
    if (!l) continue;
    layouts.push(l);
    const b = live ? await loadBreakouts(lid) : (p.breakouts[lid] ?? []);
    if (b.length) breakouts[lid] = b;
  }
  const games = await gamesNow(p, event.tournamentId);
  return { ...p, event, layouts, breakouts, ...games, made: made(Object.values(breakouts).flat(), games.matches) };
}

/** A pack's tournament with its games and notes, as they are in Scout now. What was deleted there since stays deleted, but for the tournament: the pack has the only one. */
async function gamesNow(p: ArchivePack, eventTour?: string): Promise<Pick<ArchivePack, 'tournament' | 'matches' | 'notes'>> {
  const id = p.tournament?.id ?? eventTour;
  const inPack = new Set(p.matches.map((m) => m.id));
  const matches = await loadMatches((await listMatches()).filter((m) => m.tournamentId === id || inPack.has(m.id)).map((m) => m.id));
  const live = (await loadTournaments(false, true)).find((t) => t.id === id);
  const tournament = live?.gone ? p.tournament && { ...p.tournament, past: keepPast(live, p.tournament, matches) } : live ?? p.tournament;
  // Recordings the pack has can be cleared from the device.
  const audio = new Map(p.notes?.flatMap((n) => (n.audio ? [[n.note.id, n.audio] as const] : [])));
  return { tournament, matches, notes: await packNotes(matches.map((m) => m.id), audio) };
}

/** A pack's own text, just as it's kept. */
const packText = async (id: string) => (await get(packKey(id))) as string | undefined;

/** A pack as a file to send. What's only for this device stays: the event's notes, to-dos, and trip, notes that are just for you, and the games' notes and recordings. */
export async function packToShare(id: string): Promise<string | undefined> {
  const p = await loadPack(id);
  return p && JSON.stringify({ ...p, event: { ...p.event, notes: undefined, trip: undefined, checklist: [] }, layouts: p.layouts.map(toShare), notes: undefined });
}

/** Its teams and scores, and how we did. */
function scoresOf(t?: Tournament): Pick<ArchiveRow, 'teams' | 'games' | 'record'> {
  const games = (t?.games ?? []).filter((g) => !g.upcoming);
  const us = t?.teams.find((x) => x.ours)?.id;
  const by = games.flatMap((g) => (us === g.a ? [g.sa - g.sb] : us === g.b ? [g.sb - g.sa] : []));
  const [won, lost, tied] = [by.filter((n) => n > 0).length, by.filter((n) => n < 0).length, by.filter((n) => n === 0).length];
  return { teams: t?.teams.length ?? 0, games: games.length, record: by.length ? [won, lost, ...(tied ? [tied] : [])].join('–') : '' };
}

function rowOf(p: ArchivePack, size: number): ArchiveRow {
  const e = p.event;
  return {
    id: e.id, name: e.name, place: e.place, start: e.start, end: e.end, packedAt: p.packedAt, size,
    layouts: p.layouts.length, matches: p.matches.length, ...scoresOf(p.tournament), tour: p.tournament?.id,
  };
}

async function putPack(p: ArchivePack): Promise<void> {
  const text = JSON.stringify(p);
  await set(packKey(p.event.id), text);
  await set(K_INDEX, [...(await index()).filter((r) => r.id !== p.event.id), rowOf(p, text.length)]);
}

/** Packs one closed event. Its layouts stay in Fields. */
export async function packEvent(e: DodgyEvent): Promise<void> {
  const layouts = (await Promise.all(e.layoutIds.map((id) => loadLayout(id)))).filter((l): l is Layout => !!l);
  const breakouts: Record<string, Breakout[]> = {};
  for (const l of layouts) {
    const b = await loadBreakouts(l.id);
    if (b.length) breakouts[l.id] = b;
  }
  const tournament = e.tournamentId ? (await loadTournaments()).find((t) => t.id === e.tournamentId) : undefined;
  const matchIds = e.tournamentId ? (await listMatches()).filter((m) => m.tournamentId === e.tournamentId).map((m) => m.id) : [];
  const matches = await loadMatches(matchIds);
  const notes = await packNotes(matchIds);
  const pack: ArchivePack = { dodgyArchive: 1, packedAt: Date.now(), made: made(Object.values(breakouts).flat(), matches), event: e, layouts, breakouts, tournament, matches, notes, out: true };
  await putPack(pack);
  if ((await packText(e.id)) !== JSON.stringify(pack)) throw new Error('Archive pack did not read back whole');
  // Its clips are safe in the pack now, so the audio cleanup may clear them from the device.
  await markPacked(notes.filter((n) => n.audio).map((n) => n.note.id));
}

/** Packs every closed event that isn't packed yet. Safe to run any time. */
export async function packClosedEvents(): Promise<number> {
  const idx = new Set((await index()).map((r) => r.id));
  let n = 0;
  for (const e of await loadAllEvents()) {
    if (e.status !== 'closed' || idx.has(e.id)) continue;
    await packEvent(e);
    n++;
  }
  return n;
}

/**
 * A packed layout exactly as it was. Checking it like a stranger's file would drop personal notes and anything the check
 * doesn't know yet, and a layout from a file was already checked on its way in (importPack).
 */
const asPacked = (l: Layout): Layout | undefined => (typeof l?.id === 'string' && Array.isArray(l.bunkers) && Array.isArray(l.zones) ? l : cleanLayout(l));

/** Both lists, matched by id: `a`'s win. */
function both<T extends { id: string }>(a: T[] = [], b: T[] = []): T[] {
  const have = new Set(a.map((x) => x.id));
  return [...a, ...b.filter((x) => !have.has(x.id))];
}

const drawing = (l: Layout) => JSON.stringify([l.bunkers, l.zones, plainMarks(l.marks)]);

/** Puts a packed layout back. If one came in meanwhile (from a staff file), the newer keeps its place, and the other stays as a copy when it's drawn differently. */
async function restoreLayout(l: Layout): Promise<void> {
  const live = await loadLayout(l.id);
  if (!live) return saveLayout(l);
  const notes = both(live.notes, l.notes).sort((a, b) => a.at - b.at);
  const [kept, other, from] = live.updatedAt > l.updatedAt ? [live, l, 'from the Archive'] : [l, live, 'from a file'];
  if (drawing(live) !== drawing(l)) await saveLayout({ ...other, id: newId(), name: `${other.name} (${from})`, eventId: undefined, notes: [] });
  // What's written here about its event stays too: a copy from someone else comes without any.
  const about = kept.event?.notes ?? other.event?.notes;
  await saveLayout({ ...kept, ...(about && { event: { ...kept.event, notes: about } }), ...(notes.length && { notes }) });
}

/** Puts a pack's layouts and breakouts in Fields (never overwriting newer copies). */
async function restoreLayouts(p: ArchivePack): Promise<void> {
  for (const raw of p.layouts) {
    const l = asPacked(raw);
    if (l) await restoreLayout(l);
  }
  // Plan's own breakout is drawn from the layout and never saved in this list, so it doesn't count as having some.
  for (const [id, list] of Object.entries(p.breakouts)) await saveBreakouts(id, both((await loadBreakouts(id)).filter((b) => !isPlanBreakout(b)), list));
}

/** Everything in a pack, back where it was. */
async function restore(p: ArchivePack): Promise<void> {
  await restoreLayouts(p);
  if (p.tournament && !(await loadTournaments()).some((t) => t.id === p.tournament!.id)) await saveTournament(p.tournament);
  const have = new Set((await listMatches()).map((m) => m.id));
  for (const m of p.matches) if (!have.has(m.id)) await saveMatch(m);
  if (p.notes?.length) await restoreNotes(p.notes);
}

/** Puts the layouts of one closed event in Fields, and in the event's own list. */
async function layoutsOut(p: ArchivePack): Promise<void> {
  await restoreLayouts(p);
  const e = await loadEvent(p.event.id);
  const more = e ? p.layouts.map((l) => l.id).filter((id) => !e.layoutIds.includes(id)) : [];
  if (e && more.length) await saveEvent({ ...e, layoutIds: [...e.layoutIds, ...more] });
  // Last: until everything is in Fields, the pack is the only whole copy.
  await putPack({ ...p, out: true });
}

/** Events closed before v4.08 had their layouts taken out of Fields: this brings them back. Safe to run any time. */
export async function closedLayoutsOut(): Promise<void> {
  let failed: unknown;
  for (const { id } of await index()) {
    try {
      const p = await loadPack(id);
      // One whose event was deleted, or is open here, stays as it is.
      if (p && !p.out && (await loadEvent(id))?.status === 'closed') await layoutsOut(p);
    } catch (e) {
      failed ??= e;
    }
  }
  // The rest are back; the next launch tries again.
  if (failed) throw failed;
}

/** Brings a pack's things back and drops the pack. The event record itself is left to the caller. */
async function unpack(id: string): Promise<ArchivePack | undefined> {
  const p = await loadPack(id);
  if (!p) return undefined;
  try {
    await restore(p);
    if (p.notes?.length) await markUnpacked(p.notes.map((n) => n.note.id));
  } catch (cause) {
    throw new Error('It couldn’t be reopened. Everything is still safe in the Archive. This device may be out of room: free some up, then try again.', { cause });
  }
  // The pack goes last: until everything is back, it's the only whole copy.
  await set(K_INDEX, (await index()).filter((r) => r.id !== id));
  await del(packKey(id));
  return p;
}

/** Reopen: everything comes back, and the event goes back to setting up. It counts as picking it, so Scout and Prep open on it. */
export async function reopen(id: string): Promise<DodgyEvent | undefined> {
  const p = await unpack(id);
  if (!p) return undefined;
  const cur = (await loadEvent(id)) ?? p.event;
  const next: DodgyEvent = { ...cur, status: 'setup', closedAt: undefined, updatedAt: Date.now() };
  await saveEvent(next);
  pickEvent(next);
  return next;
}

/**
 * Call after an event's status was saved anywhere (Home, the event page, Build): Close out packs it into the
 * Archive, and Reopen (or Go live) on a closed event unpacks it again.
 */
export async function statusChanged(id: string, before: DodgyEvent['status'] | undefined, after: DodgyEvent['status']): Promise<void> {
  if (after === 'closed' && before !== 'closed') {
    await packClosedEvents().catch((cause) => {
      throw new Error('It’s closed, but it couldn’t be packed yet. Nothing is lost, and it tries again when you open the Archive.', { cause });
    });
  } else if (before === 'closed' && after !== 'closed') {
    try {
      await unpack(id);
      const e = await loadEvent(id);
      if (e) pickEvent(e);
    } catch (err) {
      // Its layouts are still in the Archive, so it stays closed and can be reopened from there.
      const e = await loadEvent(id);
      if (e) await saveEvent({ ...e, status: 'closed' });
      throw err;
    }
  }
}

/** Copy as new event: the same fields (new copies), a fresh to-do list, no tournament. Returns the new event. */
export async function copyAsNew(id: string, checklist: string[]): Promise<DodgyEvent | undefined> {
  const p = await loadPack(id);
  if (!p) return undefined;
  const now = Date.now();
  const base = p.event.name.replace(/\s*\d{4}$/, '');
  const ev: DodgyEvent = {
    id: newId(), name: `${base} (copy)`, place: p.event.place, status: 'setup', createdAt: now, updatedAt: now, layoutIds: [],
    checklist: checklist.map((text, i) => ({ id: `${now.toString(36)}${i}`, text })),
  };
  for (const raw of p.layouts) {
    const l = asPacked(raw);
    if (!l) continue;
    const copy: Layout = { ...l, id: newId(), name: l.name, eventId: ev.id, event: { ...l.event, name: ev.name, start: undefined, end: undefined }, notes: [], createdAt: now, updatedAt: now, savedAt: now };
    await saveLayout(copy);
    if (p.breakouts[l.id]) await saveBreakouts(copy.id, p.breakouts[l.id]);
    ev.layoutIds.push(copy.id);
  }
  await saveEvent(ev);
  return ev;
}

/** Reads an archive file someone sent. Adds the event as closed, and its results so Stats counts them. */
export async function importPack(text: string): Promise<ArchiveRow> {
  const p = JSON.parse(text) as ArchivePack;
  if (p?.dodgyArchive !== 1 || !p.event?.id) throw new Error('That isn’t a Dodgy archive file.');
  checkMade(p);
  // Only true on the device that wrote it.
  delete p.out;
  // Layouts are checked first, so a broken one can't crash the field screens or the Archive picture.
  p.layouts = (Array.isArray(p.layouts) ? p.layouts : []).map((l) => cleanLayout(l)).filter((l): l is Layout => !!l);
  p.matches = (Array.isArray(p.matches) ? p.matches : []).map(cleanMatch).filter((m) => !!m);
  p.tournament = cleanTournament(p.tournament);
  p.breakouts = p.breakouts && typeof p.breakouts === 'object' ? p.breakouts : {};
  p.notes = cleanNotes(p.notes);
  if (p.tournament && !(await loadTournaments()).some((t) => t.id === p.tournament!.id)) await saveTournament(p.tournament);
  const have = new Set((await listMatches()).map((m) => m.id));
  for (const m of p.matches) if (!have.has(m.id)) await saveMatch(m);
  await restoreNotes(p.notes);
  if (!(await loadEvent(p.event.id))) await saveEvent({ ...p.event, status: 'closed' });
  // Already in the Archive here: the file only adds to it. This device's copy has its own personal notes.
  const mine = await loadPack(p.event.id);
  const all: ArchivePack = !mine ? p : {
    ...mine,
    layouts: both(mine.layouts, p.layouts),
    breakouts: Object.fromEntries([...new Set([...Object.keys(mine.breakouts), ...Object.keys(p.breakouts)])].map((id) => [id, both(mine.breakouts[id], p.breakouts[id])])),
    tournament: mine.tournament ?? p.tournament,
    matches: both(mine.matches, p.matches),
    notes: [...(mine.notes ?? []), ...p.notes.filter((n) => !mine.notes?.some((m) => m.note.id === n.note.id))],
  };
  all.made = made(Object.values(all.breakouts).flat(), all.matches);
  // An event that's still open here keeps its own layouts: the file only goes in the Archive.
  if ((await loadEvent(all.event.id))?.status === 'closed') await layoutsOut(all);
  else await putPack(all);
  return (await listArchive()).find((r) => r.id === all.event.id)!;
}
