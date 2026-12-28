// Send to team (Goldy, Dec 28): an event's name, place, dates, and the teams going, sent to Trip in the team's private
// app (Logistics), where the whole team sees them. Format agreed with AC on Dec 28. Only these five things ever go:
// Dodgy never asks for or keeps anyone's flights, and rosters, notes, and to-dos stay on the device.
import { LOGISTICS } from '../lib/logistics.ts';
import { norm } from '../lib/names.ts';
import type { DodgyEvent } from './types';

export interface TripInfo {
  name: string;
  place: string;
  /** YYYY-MM-DD, or empty. */
  start: string;
  end: string;
  /** Names only, never players. */
  teams: string[];
}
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
}

/** status 0: no signal, or the team's app is having trouble. */
export type TripAnswer<T> = { ok: true; value: T } | { ok: false; status: number; error: string };

const MAX = { name: 60, place: 80, team: 60, teams: 128 };

/** What goes to the team. */
export function tripInfo(e: Pick<DodgyEvent, 'name' | 'place' | 'start' | 'end'>, teams: { name: string }[]): TripInfo {
  const names = teams.map((t) => t.name.trim().slice(0, MAX.team)).filter(Boolean);
  return { name: e.name.trim(), place: e.place?.trim() ?? '', start: e.start ?? '', end: e.end ?? '', teams: [...new Set(names)].slice(0, MAX.teams) };
}

/** A save replaces the whole trip, so whatever this event doesn't have yet goes back as the trip has it, never erased. */
export const fillIn = (mine: TripInfo, trip?: TripInfo): TripInfo =>
  trip ? { name: mine.name, place: mine.place || trip.place, start: mine.start || trip.start, end: mine.end || trip.end, teams: mine.teams.length ? mine.teams : trip.teams } : mine;

/** Why it can't go as it is, in plain words. */
export function tripProblem(t: TripInfo): string | undefined {
  if (t.name.length > MAX.name) return `The name is too long. Trip fits ${MAX.name} letters.`;
  if (t.place.length > MAX.place) return `The place is too long. Trip fits ${MAX.place} letters.`;
  if (t.start && t.end && t.end < t.start) return 'The last day is before the first day.';
  return undefined;
}

export const sameTrip = (a: TripInfo, b: TripInfo) =>
  a.name === b.name && a.place === b.place && a.start === b.start && a.end === b.end && a.teams.join('\n') === b.teams.join('\n');

/**
 * Which of the team's trips this event is. Every device makes its own event ids, so the trip's id is kept on the event;
 * the first time it's found by name, and with no exact match the person says which one it is.
 */
export type Match =
  | { kind: 'found'; trip: TeamTrip }
  /** `id`: from a send whose answer never came, so sending again can't make a second one. */
  | { kind: 'new'; id?: string }
  | { kind: 'ask' }
  /** Sent before, and taken off the team's app since. */
  | { kind: 'removed' };
export function matchTrip(e: Pick<DodgyEvent, 'name' | 'teamTrip'>, trips: TeamTrip[]): Match {
  const mine = e.teamTrip;
  if (mine) {
    const trip = trips.find((t) => t.id === mine.id);
    return trip ? { kind: 'found', trip } : mine.version ? { kind: 'removed' } : { kind: 'new', id: mine.id };
  }
  const named = trips.filter((t) => norm(t.name) === norm(e.name));
  if (named.length === 1) return { kind: 'found', trip: named[0] };
  return { kind: trips.length ? 'ask' : 'new' };
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
const day = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) ? v : '');

export function cleanTrip(v: unknown): TeamTrip | null {
  if (!isObj(v) || typeof v.id !== 'string' || !/^[\w-]{1,40}$/.test(v.id) || !Number.isInteger(v.version)) return null;
  const teams = Array.isArray(v.teams) ? v.teams.map((t) => text(t, MAX.team)).filter(Boolean).slice(0, MAX.teams) : [];
  return { id: v.id, version: v.version as number, by: text(v.by, 100), name: text(v.name, MAX.name), place: text(v.place, MAX.place), start: day(v.start), end: day(v.end), teams };
}

const cleanTrips = (b: Record<string, unknown>): TripList | null =>
  Array.isArray(b.trips) ? { canSend: b.canSend === true, trips: b.trips.map(cleanTrip).filter((t): t is TeamTrip => !!t) } : null;

async function call<T>(path: string, read: (b: Record<string, unknown>) => T | null, init: RequestInit = {}): Promise<TripAnswer<T>> {
  const away = { ok: false, status: 0, error: '' } as const;
  try {
    const res = await fetch(LOGISTICS + 'api/tournaments' + path, { credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(20_000), ...init });
    const body: unknown = await res.json().catch(() => null);
    if (res.ok) {
      const value = isObj(body) ? read(body) : null;
      return value ? { ok: true, value } : away; // an answer that isn't a trip (a Wi-Fi sign-in page) counts as no signal
    }
    if (res.status >= 500 || res.status === 429) return away;
    return { ok: false, status: res.status, error: isObj(body) ? text(body.error, 200) : '' };
  } catch {
    return away;
  }
}

export const listTrips = () => call('', cleanTrips);
/** `base`: the version it started from, 0 for a new one. A 409 means someone changed or removed it in between. */
export const sendTrip = (id: string, info: TripInfo, base: number) =>
  call('/' + encodeURIComponent(id), (b) => cleanTrip(b.trip), { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...info, base }) });
