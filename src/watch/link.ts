// Watchers in the stands (Plan B step 8): the watcher link. Dodgy packs the event's PUBLIC info into the end of the
// link (after the #), so nothing is published and that part never reaches a server. Only what PBLeagues already
// shows goes in: the event name, the schedule, team names, and each player's jersey number and short name.
// Our plans, notes, tracked games, and codes for bunkers never leave the device: the field goes with public names only.
import { iconName } from '../track/iconShape.ts';
import type { Layout } from '../lib/types';
import { checkField, packField, type WatchField } from './field.ts';
import type { Tournament } from '../track/types';

/** What a watcher's phone gets. Short keys keep the link (and its QR code) small. */
export interface WatchEvent {
  v: 1;
  /** The tournament's id, so copies sent back join the right event. */
  id: string;
  /** Event name. */
  n: string;
  /** Teams: [name, players as [jersey number, short name]] (players left out of the schedule-only link). */
  t: Array<[string, Array<[string, string]>]>;
  /** Games: [index in the schedule, team a, team b (indexes into t), day, time, field, round]. */
  g: Array<[number, number, number, string, string, string, string]>;
  /** The field, if the event has a layout. Links from before v4.15 have none. */
  f?: WatchField;
}

export type Scope = { game: number } | 'schedule' | 'full';

export function watchEvent(tour: Tournament, scope: Scope, layout?: Pick<Layout, 'bunkers' | 'zones'>): WatchEvent {
  const f = layout && packField(layout);
  const games = (tour.games ?? []).map((g, i) => ({ g, i })).filter(({ i }) => typeof scope !== 'object' || i === scope.game);
  const used = typeof scope === 'object' ? new Set(games.flatMap(({ g }) => [g.a, g.b])) : null;
  const teams = tour.teams.filter((t) => !used || used.has(t.id));
  const idx = new Map(teams.map((t, i) => [t.id, i]));
  return {
    v: 1,
    id: tour.id,
    n: tour.event ?? tour.name,
    t: teams.map((t) => [t.name, scope === 'schedule' ? [] : t.players.filter((p) => p.number || p.name).map((p): [string, string] => [p.number, iconName(p.name, p.display)])]),
    g: games.map(({ g, i }) => [i, idx.get(g.a) ?? -1, idx.get(g.b) ?? -1, g.day ?? '', g.time ?? '', g.field ?? '', g.round]),
    ...(f && { f }),
  };
}

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function squeeze(text: string, dir: 'in' | 'out'): Promise<Uint8Array> {
  const body = dir === 'in' ? new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw')) : new Blob([unb64url(text)]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(body).arrayBuffer());
}

/** Text packed with the browser's own free compression, as link-safe letters. */
export const packText = async (text: string) => b64url(await squeeze(text, 'in'));
export const unpackText = async (packed: string) => new TextDecoder().decode(await squeeze(packed, 'out'));

/** The part after the #. */
export async function packEvent(e: WatchEvent): Promise<string> {
  return 'w=' + (await packText(JSON.stringify(e)));
}

/** Reads a watcher link's # part back, checking its shape. Returns null for anything that isn't one. */
export async function unpackEvent(hash: string): Promise<WatchEvent | null> {
  const m = hash.replace(/^#/, '').match(/^w=([A-Za-z0-9_-]{8,20000})$/);
  if (!m) return null;
  try {
    const e = JSON.parse(await unpackText(m[1])) as WatchEvent;
    return checkEvent(e) ? e : null;
  } catch {
    return null;
  }
}

const str = (x: unknown, max = 80) => typeof x === 'string' && x.length <= max;
function checkEvent(e: WatchEvent): boolean {
  return (
    e?.v === 1 && str(e.id) && str(e.n, 120) && (e.f === undefined || checkField(e.f)) && Array.isArray(e.t) && e.t.length <= 64 && Array.isArray(e.g) && e.g.length <= 400 &&
    e.t.every((t) => Array.isArray(t) && str(t[0]) && Array.isArray(t[1]) && t[1].length <= 40 && t[1].every((p) => Array.isArray(p) && str(p[0], 6) && str(p[1], 40))) &&
    e.g.every((g) => Array.isArray(g) && g.length === 7 && Number.isInteger(g[0]) && Number.isInteger(g[1]) && Number.isInteger(g[2]) && g[1] < e.t.length && g[2] < e.t.length && g.slice(3).every((x) => str(x)))
  );
}

/** The watcher page's address on this site, with the event packed in. */
export const watchUrl = (site: string, packed: string) => new URL('watch.html#' + packed, site).href;
