// An event sent to another device as a file: it gets an event there too, with its own layout, and Scout goes to it.
import { farApart, nameWithYear, norm } from '../lib/names';
import { loadLayout, newId } from '../lib/store';
import { isPro } from './pro';
import { CURRENT_EVENT, leadEvent } from './pick';
import { blankEvent, loadAllEvents, moveLayout, saveEventInfo } from './store';
import { gamesSaid, pick, plan } from '../track/mixSchedules';
import type { Said, Team, Tournament } from '../track/types';
import type { DodgyEvent } from './types';

/** What a file says about the event it's from. */
export interface SentEvent {
  name: string;
  place?: string;
  start?: string;
  end?: string;
  /** When it was sent, and from which device (a made-up id). */
  at?: number;
  from?: string;
}

/** Not "dodgy:…": those go along in a backup, and two devices would then have one id. */
const DEVICE = 'device-id';
/** This device's made-up id, only to tell which device an event's file came from. */
export function deviceId(): string {
  const id = localStorage.getItem(DEVICE) ?? newId();
  localStorage.setItem(DEVICE, id);
  return id;
}

export const sentEvent = (e: DodgyEvent | undefined): SentEvent | undefined => e && { name: e.name, place: e.place, start: e.start, end: e.end, at: Date.now(), from: deviceId() };

/** Checked, so a damaged file can't put anything else in an event. */
export function cleanSent(v: unknown): Partial<SentEvent> {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const text = (k: string) => (typeof o[k] === 'string' && (o[k] as string).trim() ? (o[k] as string).trim().slice(0, 200) : undefined);
  const day = (k: string) => (/^\d{4}-\d\d-\d\d$/.test(String(o[k])) ? String(o[k]) : undefined);
  return { name: text('name'), place: text('place'), start: day('start'), end: day('end'), at: typeof o.at === 'number' && o.at > 0 && o.at < 1e13 ? o.at : undefined, from: text('from') };
}

const dates = (x: Partial<SentEvent>) => (x.start || x.end ? `${x.start ?? ''}|${x.end ?? ''}` : undefined);
const MOST = 6;

/** What this file says, kept beside what the last ones from other devices said. */
export function remember(got: Tournament['got'], t: Tournament, sent: Partial<SentEvent>): Tournament['got'] {
  if (!sent.from) return got;
  const said: Said = { at: sent.at ?? t.updatedAt, place: sent.place, dates: dates(sent), players: Object.fromEntries(t.teams.flatMap((x) => x.players.map((p) => [p.id, [p.number, p.name]]))), games: gamesSaid(t.games) };
  return Object.fromEntries(Object.entries({ ...got, [sent.from]: said }).sort((a, b) => b[1].at - a[1].at).slice(0, MOST));
}

/** This tournament, with what's in it added to what this device ever sent or got. */
export const withHad = (t: Tournament, more: Tournament = t): Tournament => ({
  ...t,
  had: [...new Set([...(t.had ?? []), ...more.teams.flatMap((x) => [x.id, ...x.players.map((p) => p.id)]), ...(more.games ?? []).map(plan)])],
});

/**
 * What two devices last had the same: the newest file both had from one device, or one of them had from the other. Where one
 * had a newer file than the other from that device, the older one is what both had.
 * `old`: this file is from before the last one from there, so nothing in it is a change.
 */
export function lastShared(mine: Tournament['got'], theirs: Tournament['got'], sent: Partial<SentEvent>): { said?: Said; old: boolean } {
  const here = sent.from ? mine?.[sent.from] : undefined;
  const both = Object.entries(mine ?? {}).flatMap(([id, a]) => (theirs?.[id] ? [a.at < theirs[id].at ? a : theirs[id]] : []));
  const [said] = [here, theirs?.[deviceId()], ...both].filter((x) => !!x).sort((a, b) => b.at - a.at);
  return { said, old: !!here && !!sent.at && sent.at < here.at };
}

/** Names and numbers changed on the sender's device since then. Everything else about a player stays as it is here. */
export function newPlayers(mine: Team[], theirs: Team[], said?: Said): { teams: Team[]; changed: number; kept: number } {
  const sent = new Map(theirs.flatMap((t) => t.players.map((p) => [p.id, p])));
  let changed = 0;
  let kept = 0;
  const teams = mine.map((t) => ({
    ...t,
    players: t.players.map((p) => {
      const s = sent.get(p.id);
      if (!s) return p;
      const number = pick(p.number, s.number, (v) => v === said?.players[p.id]?.[0]);
      const name = pick(p.name, s.name, (v) => v === said?.players[p.id]?.[1]);
      if (number.kept || name.kept) kept++;
      if (!number.theirs && !name.theirs) return p;
      changed++;
      return { ...p, number: number.theirs ? s.number : p.number, name: name.theirs ? s.name : p.name };
    }),
  }));
  return { teams, changed, kept };
}

/** What's new, and what stays as it is here though the file says something else, in words. */
export interface News {
  fresh: string[];
  kept: string[];
}

/** The same for an event's place and dates. Its dates go together. */
function details(e: DodgyEvent, sent: Partial<SentEvent>, said?: Said): { next: DodgyEvent; news: News } {
  const next = { ...e };
  const news: News = { fresh: [], kept: [] };
  const place = pick(e.place, sent.place, (v) => v === said?.place);
  if (place.theirs) next.place = sent.place;
  const when = pick(dates(e), dates(sent), (v) => v === said?.dates);
  if (when.theirs) Object.assign(next, { start: sent.start, end: sent.end });
  for (const [p, word] of [[place, 'the place'], [when, 'the dates']] as const) {
    if (p.theirs) news.fresh.push(word);
    if (p.kept) news.kept.push(word);
  }
  return { next, news };
}

/**
 * The event of a tournament that came in a file: the one it has here, one of that name with no tournament yet, or a new
 * one. Only a new one is picked, and an event that's Live still leads. `said`: see lastShared.
 * Returns what's new in an event that was here, or where the new one is.
 */
export async function eventFromFile(tour: Tournament, sent: Partial<SentEvent>, said: Said | undefined, trip?: string, layoutId?: string): Promise<{ news: News; made?: string }> {
  if (!isPro(tour)) return { news: { fresh: [], kept: [] } };
  const events = await loadAllEvents();
  const name = sent.name ?? tour.event ?? tour.name;
  const start = sent.start;
  const here = events.find((x) => x.tournamentId === tour.id) ?? events.find((x) => !x.tournamentId && x.status !== 'closed' && norm(x.name) === norm(nameWithYear(name, start)) && !farApart(x.start, start));
  let news: News = { fresh: [], kept: [] };
  let e = here ?? { ...blankEvent(), name: nameWithYear(name, start), place: sent.place, start, end: sent.end, checklist: [], ...(trip && { teamTrip: { id: trip, version: 0 } }) };
  if (here && here.status !== 'closed') ({ next: e, news } = details(here, sent, said));
  if (e.tournamentId !== tour.id) e = { ...e, tournamentId: tour.id };
  if (e !== here && (!here || news.fresh.length || !here.tournamentId)) await saveEventInfo(e);
  // Its layout, unless this event has one already, or the layout is another event's here.
  if (layoutId && !e.layoutIds.length && !events.some((x) => x.id !== e.id && x.layoutIds.includes(layoutId)) && (await loadLayout(layoutId))) {
    await moveLayout(layoutId, e.id);
    if (here) news.fresh.push('the layout');
  }
  if (here) return { news };
  localStorage.setItem(CURRENT_EVENT, e.id);
  const lead = leadEvent([...events, e], e.id);
  return { news, made: lead === e ? `Scout is on ${e.name} now` : `${e.name} is in Prep. ${lead?.name} is Live, so Scout stays on it` };
}
