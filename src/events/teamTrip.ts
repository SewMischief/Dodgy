// Send to team (Goldy, Dec 28): an event's name, place, dates, and the teams going, sent to Trip in the team's private
// app (Logistics), where the whole team sees them. Format agreed with AC on Dec 28. Only these five things ever go:
// Dodgy never asks for or keeps anyone's flights, and rosters, notes, and to-dos stay on the device.
//
// A save there replaces the whole trip, and a trip is changed from other devices and in Logistics too. So the two are
// mixed first (`mix`), and afterwards both have the same: nobody's change is quietly put back.
import { LOGISTICS } from '../lib/logistics.ts';
import { farApart, nameWithYear, norm, yearIn } from '../lib/names.ts';
import type { DodgyEvent, TripInfo } from './types';

export interface TeamTrip extends TripInfo {
  id: string;
  version: number;
  /** Who saved it last. */
  by: string;
}
export interface TripList {
  /** Set per person in Logistics. */
  canSend: boolean;
  trips: TeamTrip[];
  /** The team's default tournament (teamTournament.ts): a trip's id, or '' for none. Missing before Logistics v2.1. */
  default?: string;
}

/** status 0: no signal, or the team's app is having trouble. */
export type TripAnswer<T> = { ok: true; value: T } | { ok: false; status: number; error: string };

/** Why the team's app didn't do it, in plain words. */
export const whyNot = ({ status, error }: { status: number; error: string }) =>
  status === 401 ? 'Sign in on Team first, then come back.' : status ? error || 'The team’s app said no.' : 'Couldn’t reach the team’s app. Nothing changed here, so try again with signal.';

const MAX = { name: 60, place: 80, team: 60, teams: 128 };

/** Whether a team is in a list, going by its name as Trip keeps it. */
export function hasTeam(list: string[]): (name: string) => boolean {
  const key = (s: string) => norm(s.trim().slice(0, MAX.team));
  const keys = new Set(list.map(key));
  return (name) => keys.has(key(name));
}

/** An event, as a trip has it. */
export function tripInfo(e: Pick<DodgyEvent, 'name' | 'place' | 'start' | 'end'>, teams: { name: string }[]): TripInfo {
  const names = new Map(teams.map((t) => [norm(t.name.trim().slice(0, MAX.team)), t.name.trim().slice(0, MAX.team)]));
  names.delete('');
  return { name: e.name.trim(), place: e.place?.trim() ?? '', start: e.start ?? '', end: e.end ?? '', teams: [...names.values()].slice(0, MAX.teams) };
}
export const infoOf = ({ name, place, start, end, teams }: TripInfo): TripInfo => ({ name, place, start, end, teams });

/** Why it can't go as it is, in plain words. */
export function tripProblem(t: TripInfo): string | undefined {
  if (t.name.length > MAX.name) return `The name is too long. Trip fits ${MAX.name} letters.`;
  if (t.place.length > MAX.place) return `The place is too long. Trip fits ${MAX.place} letters.`;
  if (t.start && t.end && t.end < t.start) return 'The last day is before the first day.';
  return undefined;
}

type Named = Pick<DodgyEvent, 'name' | 'start'>;

/**
 * The same name, apart from a year that only one of them has: Dodgy puts one on every event's name, and a trip's may have
 * none. "World Cup 2026" is never "World Cup 2027".
 */
function sameName(a: string, b: string): boolean {
  const bare = (s: string) => norm(s.replace(yearIn(s) ?? '', ' '));
  const [x, y] = [yearIn(a), yearIn(b)];
  return bare(a) === bare(b) && (!x || !y || x === y);
}

/** Whether an event and a trip are the same one, by name. Where only one has the year, their dates can't say otherwise. */
export function sameTrip(event: Named, trip: Named): boolean {
  if (!sameName(event.name, trip.name)) return false;
  const [mine, theirs] = [yearIn(event.name), yearIn(trip.name)];
  if (mine && theirs) return true;
  if (event.start && trip.start) return !farApart(event.start, trip.start);
  // With no first day, the year is when the event was typed in, which can be the year before.
  const [a, b] = [Number(yearIn(event.start) ?? mine), Number(yearIn(trip.start) ?? theirs)];
  return !a || !b || a === b || (!event.start && b === a + 1);
}

/** What the event is called once it has what its trip has: its own name, unless that had the wrong year, or the trip's is another one. */
export const nameHere = (event: Named, trip: TripInfo) =>
  sameName(event.name, trip.name) && (yearIn(trip.name) || !trip.start || yearIn(event.name) === yearIn(trip.start)) ? event.name : nameWithYear(trip.name, trip.start);

// ---- Mixing the two ----------------------------------------------------------------------------

/** Dates go together: the first day from one and the last day from the other could be nonsense. */
const PARTS = { name: ['name'], place: ['place'], dates: ['start', 'end'] } as const;
export type Part = keyof typeof PARTS;

/**
 * What both should have. Whatever changed on one side since they last matched (`was`) counts, and a team leaves only when
 * one side took it off since then. Where each has something else and nobody can tell which is newer, that's a clash: the
 * trip's counts, unless `ours` says to use the event's. A side with no teams doesn't have them yet, so it erases none.
 */
export function mix(event: TripInfo, trip: TripInfo, was?: TripInfo, ours: Part[] = []): { info: TripInfo; clash: Part[] } {
  const info = infoOf(trip);
  const clash: Part[] = [];
  /** A name that's only different by Dodgy's year isn't a new name. */
  const named = (t: TripInfo) => (sameName(event.name, t.name) ? { ...event, name: t.name } : event);
  for (const part of Object.keys(PARTS) as Part[]) {
    const keys = PARTS[part];
    const same = (a: TripInfo, b: TripInfo) => keys.every((k) => a[k] === b[k]);
    /** `a` has nothing here that `b` doesn't. */
    const within = (a: TripInfo, b: TripInfo) => keys.every((k) => !a[k] || a[k] === b[k]);
    if (was && same(named(was), was)) continue;
    const mine = named(trip);
    if (!was || !same(trip, was)) {
      if (within(mine, trip)) continue;
      if (!within(trip, mine)) {
        clash.push(part);
        if (!ours.includes(part)) continue;
      }
    }
    for (const k of keys) info[k] = mine[k];
  }
  if (event.teams.length && trip.teams.length) {
    const [here, there, before] = [hasTeam(event.teams), hasTeam(trip.teams), hasTeam(was?.teams ?? [])];
    info.teams = [...trip.teams.filter((t) => here(t) || !before(t)), ...event.teams.filter((t) => !there(t) && !before(t))].slice(0, MAX.teams);
  } else if (!trip.teams.length) info.teams = event.teams;
  return { info, clash };
}

/** From one to the other, in words: what's new, and what comes off. */
export function changes(from: TripInfo, to: TripInfo): { more: string[]; off: string[] } {
  const parts = (Object.keys(PARTS) as Part[]).filter((p) => PARTS[p].some((k) => from[k] !== to[k]));
  const gone = (p: Part) => PARTS[p].every((k) => !to[k]);
  const [had, has] = [hasTeam(from.teams), hasTeam(to.teams)];
  const more = to.teams.filter((t) => !had(t));
  return {
    more: [...parts.filter((p) => !gone(p)).map((p) => `the ${p}`), ...(more.length > 3 ? [`${more.length} teams`] : more)],
    off: [...parts.filter(gone).map((p) => `the ${p}`), ...from.teams.filter((t) => !has(t))],
  };
}

/** What a send would do: what both will have, and what's new or comes off on each side. `stays`: teams this event keeps anyway. */
export function compare(e: Parameters<typeof tripInfo>[0] & Pick<DodgyEvent, 'teamTrip'>, teams: { name: string }[], trip: TeamTrip, stays: (name: string) => boolean, ours: Part[] = []) {
  const mine = tripInfo(e, teams);
  const { info, clash } = mix(mine, trip, e.teamTrip?.id === trip.id ? e.teamTrip.was : undefined, ours);
  const forTeam = changes(trip, info);
  const forEvent = changes(mine, { ...info, name: nameHere(e, info) });
  forEvent.off = forEvent.off.filter((t) => !stays(t));
  return { info, clash, forTeam, forEvent, same: ![forTeam, forEvent].some((c) => c.more.length || c.off.length) };
}

// ---- Which trip it is --------------------------------------------------------------------------

/**
 * Which of the team's trips this event is. Every device makes its own event ids, so the trip's id is kept on the event.
 * Until there is one, or if that trip is gone, it goes by name, and with no name that fits the person says which it is.
 */
export type Match =
  | { kind: 'found'; trip: TeamTrip }
  /** `id`: from a send whose answer never came, so sending again can't make a second one. */
  | { kind: 'new'; id?: string }
  | { kind: 'ask' }
  /** Sent before, and taken off the team's app since. */
  | { kind: 'removed' };
export function matchTrip(e: Named & Pick<DodgyEvent, 'teamTrip'>, trips: TeamTrip[]): Match {
  const kept = trips.find((t) => t.id === e.teamTrip?.id);
  if (kept) return { kind: 'found', trip: kept };
  const exact = trips.filter((t) => norm(t.name) === norm(e.name));
  const named = exact.length ? exact : trips.filter((t) => sameTrip(e, t));
  if (named.length === 1) return { kind: 'found', trip: named[0] };
  if (named.length) return { kind: 'ask' };
  if (e.teamTrip) return e.teamTrip.version ? { kind: 'removed' } : { kind: 'new', id: e.teamTrip.id };
  return { kind: trips.length ? 'ask' : 'new' };
}

/**
 * The trips this person may pick from. Goldy (Dec 28) shows and hides what everyone sees: until a trip is everyone's default,
 * only whoever may send trips is offered it. `linked`: the one their event already has.
 */
export const offered = ({ canSend, default: shown, trips }: TripList, linked?: string) => trips.filter((t) => canSend || t.id === shown || t.id === linked);

/** The team's trips that aren't events here yet. */
export const notHere = (trips: TeamTrip[], events: (Named & Pick<DodgyEvent, 'teamTrip'>)[]) => trips.filter((t) => !events.some((e) => e.teamTrip?.id === t.id || sameTrip(e, t)));

/**
 * The ones Prep shows with the events, one tap to add: whoever sends trips has no other sign that one isn't here yet. The ones
 * already over stay under New event. `today`: like 2026-12-29.
 */
export const toAdd = ({ canSend, trips }: TripList, events: Parameters<typeof notHere>[1], today: string) =>
  canSend ? notHere(trips, events).filter((t) => !t.start || (t.end || t.start) >= today) : [];

// ---- Asking the team's app ---------------------------------------------------------------------

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
const day = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) ? v : '');

export function cleanTrip(v: unknown): TeamTrip | null {
  if (!isObj(v) || typeof v.id !== 'string' || !/^[\w-]{1,40}$/.test(v.id) || !Number.isInteger(v.version)) return null;
  const teams = Array.isArray(v.teams) ? v.teams.map((t) => text(t, MAX.team)).filter(Boolean).slice(0, MAX.teams) : [];
  return { id: v.id, version: v.version as number, by: text(v.by, 100), name: text(v.name, MAX.name), place: text(v.place, MAX.place), start: day(v.start), end: day(v.end), teams };
}

const cleanTrips = (b: Record<string, unknown>): TripList | null =>
  Array.isArray(b.trips) ? { canSend: b.canSend === true, trips: b.trips.map(cleanTrip).filter((t): t is TeamTrip => !!t), default: typeof b.default === 'string' ? b.default : undefined } : null;

async function call<T>(path: string, read: (b: Record<string, unknown>) => T | null, init: RequestInit = {}): Promise<TripAnswer<T>> {
  const away = { ok: false, status: 0, error: '' } as const;
  try {
    const res = await fetch(LOGISTICS + 'api/' + path, { credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(20_000), ...init });
    const body: unknown = await res.json().catch(() => null);
    if (res.ok) {
      const value = isObj(body) ? read(body) : null;
      return value === null ? away : { ok: true, value }; // an answer that isn't a trip (a Wi-Fi sign-in page) counts as no signal
    }
    if (res.status >= 500 || res.status === 429) return away;
    return { ok: false, status: res.status, error: isObj(body) ? text(body.error, 200) : '' };
  } catch {
    return away;
  }
}

const put = (body: object): RequestInit => ({ method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

export const listTrips = () => call('tournaments', cleanTrips);
/** `base`: the version it started from, 0 for a new one. A 409 means someone changed or removed it in between. */
export const sendTrip = (id: string, info: TripInfo, base: number) => call('tournaments/' + encodeURIComponent(id), (b) => cleanTrip(b.trip), put({ ...info, base }));
/** Makes a trip the team's default, or with '' none. The last one to pick counts. */
export const pickDefault = (trip: string) => call('default-trip', (b) => (typeof b.default === 'string' ? b.default : null), put({ trip }));
