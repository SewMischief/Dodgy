// The Archive (docs/restructure-plan.md, Phase 6): each closed event packed into one small text file.
// The pack is plain JSON text: easy to read, share, and keep. The event's layouts and breakouts leave the live lists
// once the pack is checked; its tournament and tracked matches stay live, so Stats and team pages keep counting them.
import { toShare } from '../notes/about';
import { checkMade, made, type Made } from '../lib/version';
import { del, get, set } from 'idb-keyval';
import { loadLayout, saveLayout } from '../lib/store';
import type { Layout } from '../lib/types';
import { cleanLayout } from '../lib/importCheck';
import { listMatches, loadBreakouts, loadMatches, loadTournaments, saveBreakouts, saveMatch, saveTournament } from '../track/store';
import type { Breakout, Match, Tournament } from '../track/types';
import { cleanNotes, type GameNote } from '../track/gameNotes';
import { markPacked, packNotes, restoreNotes } from '../track/gameNotesStore';
import { loadAllEvents, loadEvent, saveEvent } from '../events/store';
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
  notes?: Array<{ note: GameNote; audio?: string }>;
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
  games: number;
  matches: number;
  /** Our record that weekend, e.g. "3–2", or '' when we didn't play. */
  record: string;
}

export async function listArchive(): Promise<ArchiveRow[]> {
  const idx = ((await get(K_INDEX)) as ArchiveRow[] | undefined) ?? [];
  return [...idx].sort((a, b) => (b.start ?? '').localeCompare(a.start ?? ''));
}

export async function loadPack(id: string): Promise<ArchivePack | undefined> {
  const text = (await get(packKey(id))) as string | undefined;
  return text ? (JSON.parse(text) as ArchivePack) : undefined;
}

/** A pack as a file to send: its layouts leave without the notes that are just for you. */
export async function packToShare(id: string): Promise<string | undefined> {
  const p = await loadPack(id);
  return p && JSON.stringify({ ...p, layouts: p.layouts.map(toShare) });
}

function recordOf(t?: Tournament): string {
  const ours = t?.teams.find((x) => x.ours)?.id;
  if (!t || !ours) return '';
  const games = (t.games ?? []).filter((g) => !g.upcoming && (g.a === ours || g.b === ours));
  if (!games.length) return '';
  const won = games.filter((g) => (g.a === ours ? g.sa > g.sb : g.sb > g.sa)).length;
  return `${won}–${games.length - won}`;
}

function rowOf(p: ArchivePack, size: number): ArchiveRow {
  const e = p.event;
  return {
    id: e.id, name: e.name, place: e.place, start: e.start, end: e.end, packedAt: p.packedAt, size,
    layouts: p.layouts.length, teams: p.tournament?.teams.length ?? 0, games: p.tournament?.games?.length ?? 0, matches: p.matches.length,
    record: recordOf(p.tournament),
  };
}

async function putPack(p: ArchivePack): Promise<number> {
  const text = JSON.stringify(p);
  await set(packKey(p.event.id), text);
  const idx = ((await get(K_INDEX)) as ArchiveRow[] | undefined) ?? [];
  await set(K_INDEX, [...idx.filter((r) => r.id !== p.event.id), rowOf(p, text.length)]);
  return text.length;
}

/** Takes a layout out of the live list, but keeps its field photo, so Reopen gets everything back. */
async function removeLayoutLive(id: string): Promise<void> {
  await del(`layout:${id}`);
  await del(`track:breakouts:${id}`);
  const idx = ((await get('layouts:index')) as { id: string }[] | undefined) ?? [];
  await set('layouts:index', idx.filter((s) => s.id !== id));
}

/** Packs one closed event. The live layouts are removed only after the pack reads back whole. */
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
  const pack: ArchivePack = { dodgyArchive: 1, packedAt: Date.now(), made: made(), event: e, layouts, breakouts, tournament, matches, notes };
  await putPack(pack);
  const check = await loadPack(e.id);
  if (!check || check.layouts.length !== layouts.length || check.matches.length !== matches.length || (check.notes?.length ?? 0) !== notes.length) throw new Error('Archive pack did not read back whole');
  // Its clips are safe in the pack now, so the audio cleanup may clear them from the device.
  await markPacked(notes.filter((n) => n.audio).map((n) => n.note.id));
  for (const l of layouts) await removeLayoutLive(l.id);
}

/** Packs every closed event that isn't packed yet. Safe to run any time. */
export async function packClosedEvents(): Promise<number> {
  const idx = new Set(((await get(K_INDEX)) as ArchiveRow[] | undefined)?.map((r) => r.id) ?? []);
  let n = 0;
  for (const e of await loadAllEvents()) {
    if (e.status !== 'closed' || idx.has(e.id)) continue;
    await packEvent(e);
    n++;
  }
  return n;
}

/** Puts a pack's layouts, breakouts, tournament, and matches back where they were (never overwriting newer copies). */
async function restore(p: ArchivePack): Promise<void> {
  for (const raw of p.layouts) {
    const l = cleanLayout(raw);
    // Your own notes come back too. A pack someone sent was checked when it came in, so it only has team ones.
    if (l && !(await loadLayout(l.id))) await saveLayout({ ...l, notes: raw.notes });
  }
  for (const [id, list] of Object.entries(p.breakouts)) if (!(await loadBreakouts(id)).length) await saveBreakouts(id, list);
  if (p.tournament && !(await loadTournaments()).some((t) => t.id === p.tournament!.id)) await saveTournament(p.tournament);
  const have = new Set((await listMatches()).map((m) => m.id));
  for (const m of p.matches) if (!have.has(m.id)) await saveMatch(m);
  if (p.notes?.length) await restoreNotes(p.notes);
}

/** Brings a pack's things back and drops the pack. The event record itself is left to the caller. */
async function unpack(id: string): Promise<ArchivePack | undefined> {
  const p = await loadPack(id);
  if (!p) return undefined;
  await restore(p);
  await del(packKey(id));
  const idx = ((await get(K_INDEX)) as ArchiveRow[] | undefined) ?? [];
  await set(K_INDEX, idx.filter((r) => r.id !== id));
  return p;
}

/** Reopen: everything comes back, and the event goes back to setting up. */
export async function reopen(id: string): Promise<DodgyEvent | undefined> {
  const p = await unpack(id);
  if (!p) return undefined;
  const cur = (await loadEvent(id)) ?? p.event;
  const next: DodgyEvent = { ...cur, status: 'setup', closedAt: undefined, updatedAt: Date.now() };
  await saveEvent(next);
  return next;
}

/**
 * Call after an event's status was saved anywhere (Home, the event page, Build): Close out packs it into the
 * Archive, and Reopen (or Go live) on a closed event unpacks it again.
 */
export async function statusChanged(id: string, before: DodgyEvent['status'] | undefined, after: DodgyEvent['status']): Promise<void> {
  if (after === 'closed' && before !== 'closed') await packClosedEvents();
  else if (before === 'closed' && after !== 'closed') await unpack(id);
}

const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

/** Copy as new event: the same fields (new copies), a fresh to-do list, no tournament. Returns the new event. */
export async function copyAsNew(id: string, checklist: string[]): Promise<DodgyEvent | undefined> {
  const p = await loadPack(id);
  if (!p) return undefined;
  const now = Date.now();
  const base = p.event.name.replace(/\s*\d{4}$/, '');
  const ev: DodgyEvent = {
    id: rid(), name: `${base} (copy)`, place: p.event.place, status: 'setup', createdAt: now, updatedAt: now, layoutIds: [],
    checklist: checklist.map((text, i) => ({ id: `${now.toString(36)}${i}`, text })),
  };
  for (const raw of p.layouts) {
    // Each layout is checked first, so a broken one can't crash the field screens.
    const l = cleanLayout(raw);
    if (!l) continue;
    const copy: Layout = { ...l, id: rid(), name: l.name, eventId: ev.id, event: { ...l.event, name: ev.name, start: undefined, end: undefined }, notes: [], createdAt: now, updatedAt: now, savedAt: now };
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
  // Layouts are checked first, so a broken one can't crash the field screens or the Archive picture.
  p.layouts = (Array.isArray(p.layouts) ? p.layouts : []).map((l) => cleanLayout(l)).filter((l): l is Layout => !!l);
  p.matches = Array.isArray(p.matches) ? p.matches : [];
  p.breakouts = p.breakouts && typeof p.breakouts === 'object' ? p.breakouts : {};
  p.notes = cleanNotes(p.notes);
  if (p.tournament && !(await loadTournaments()).some((t) => t.id === p.tournament!.id)) await saveTournament(p.tournament);
  const have = new Set((await listMatches()).map((m) => m.id));
  for (const m of p.matches) if (!have.has(m.id)) await saveMatch(m);
  await restoreNotes(p.notes);
  if (!(await loadEvent(p.event.id))) await saveEvent({ ...p.event, status: 'closed' });
  const size = await putPack(p);
  return rowOf(p, size);
}
