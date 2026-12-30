import { del, get, keys, set } from 'idb-keyval';
import { FIELD_LENGTH, type Layout, type Orientation, type PlacedBunker } from './types.ts';

/**
 * Logos painted on the bunkers (Goldy, Dec 29): which ones there are, and which bunker wears which. How they're drawn
 * is in logoPaint.ts, which loads only once a field has some. Looks only: nothing here changes a bunker's size, what it
 * blocks, or its snap dots.
 */
export interface LogoPic {
  id: string;
  name: string;
  /** A picture with nothing behind it: a file of ours, or a data URL for one added on this device. */
  url: string;
  w: number;
  h: number;
  /** The team's (teamLogos.ts): who added it, and whether this person may remove it. */
  team?: { by: string; mine: boolean };
  /** It went to the team from this device, so it stays here if someone else removes it for the team. */
  sent?: boolean;
}
/** The bunkers' look: the normal clean ones, worn, or worn with DBS logos (Goldy, Dec 29). */
export const KITS = { normal: 'Normal', worn: 'Worn', dbs: 'Worn DBS' };
export type Kit = keyof typeof KITS;
/** What a field (or a whole event) wears. */
export interface LogoPicks {
  /** Checked logos: mixed across the bunkers. */
  on: string[];
  /** Bunkers with a pick of their own, by bunker id: a logo, or NO_LOGO. */
  own: Record<string, string>;
  /** The bunker kit picked for this field. With none, the theme decides. */
  kit?: Kit;
}
export const NO_LOGO = 'none';
export const NO_PICKS: LogoPicks = { on: [], own: {} };
/** Worn DBS is the DBS theme's own. Any other theme has the normal one, until a field picks. */
export const kitOf = (p: LogoPicks, look: string | undefined): Kit => p.kit ?? (look === 'dbs' ? 'dbs' : 'normal');
/** Worn DBS comes with DBS logos, unless some are checked. A bunker keeps its own pick. */
export const kitPicks = (p: LogoPicks, kit: Kit): LogoPicks => (kit === 'dbs' && !p.on.length ? { ...p, on: ['dbs'] } : p);
/** Where the kit's own DBS logos go: the cans, the Maya temples, and the giant bricks (Goldy, Dec 29). */
const KIT_WEARS = /^(can|maya|giantbrick)$/;
/** The logos share one picture, so more of them means each is less sharp. */
export const MAX_LOGOS = 16;

const pic = (id: string, name: string, w: number, h: number): LogoPic => ({ id, name, url: `./logos/${id}.webp`, w, h });
/** Ours, in Dodgy and Field Day alike. No phone numbers, and no other teams but Northern Lights (Goldy, Dec 23). */
export const SET_LOGOS: LogoPic[] = [
  pic('uprising', 'Uprising', 512, 428),
  pic('uprisingSkull', 'Uprising skull', 512, 490),
  pic('dbs', 'DBS', 512, 340),
  pic('eclipse', 'Planet Eclipse', 512, 512),
  pic('findlay', 'Findlay', 512, 144),
  pic('nwTinyHomes', 'NW Tiny Homes', 512, 170),
  pic('northernLights', 'Northern Lights', 512, 362),
  pic('moBettahs', 'Mo’ Bettahs', 512, 205),
  pic('parkerBoyes', 'Parker Boyes Media', 512, 512),
  pic('kinetic', 'Kinetic', 512, 276),
  pic('dirtyDan', 'DirtyDanPB', 512, 185),
];

// ---- Where logos go -------------------------------------------------------------------------------

/** The sides that wear one, as directions out from the bunker: [along its length, across it]. Goldy's list (Dec 29). */
export function logoSides(typeId: string, o: Orientation): Array<[number, number]> {
  if (typeId === 'snake' || typeId === 'clover') return [];
  // One side: the flat back.
  if (/dorito|cake/.test(typeId)) return [[-1, 0]];
  // The short ends of big bricks, opposite sides of cans and pins, and front and back of both temples.
  if (/^(giantbrick|temple|maya|can|pin)$/.test(typeId) || (typeId === 'brick' && o === 'lying')) return [[1, 0], [-1, 0]];
  return [[0, 1], [0, -1]];
}
/** How far up the bunker a logo's middle sits, as part of its height. */
export const logoMiddle = (typeId: string) => (typeId === 'babydorito' ? 0.38 : typeId === 'dorito' ? 0.405 : 0.555);
export const takesLogo = (b: Pick<PlacedBunker, 'typeId' | 'orientation'>) => logoSides(b.typeId, b.orientation).length > 0;

/**
 * Which logo each bunker wears. The checked ones go around in turn, each half of the field starting one further along,
 * so both ends get a fair mix. A logo that's gone from this device leaves its bunker plain.
 * With the Worn DBS kit and none checked, it's DBS on the few that wear it.
 */
export function wornLogos(bunkers: PlacedBunker[], picks: LogoPicks, has: (id: string) => boolean, kit: Kit = 'normal'): Record<string, string> {
  const on = kitPicks(picks, kit).on.filter(has).slice(0, MAX_LOGOS);
  const few = kit === 'dbs' && !picks.on.length;
  const out: Record<string, string> = {};
  const seen = new Set<string>();
  const wear = (b: PlacedBunker, id: string) => {
    if (!seen.has(id) && seen.size >= MAX_LOGOS) return;
    seen.add(id);
    out[b.id] = id;
  };
  const turn = [0, 1];
  for (const b of bunkers) {
    if (!takesLogo(b)) continue;
    // Counted even when it has its own pick, so picking one never reshuffles the rest.
    const n = turn[b.x > FIELD_LENGTH / 2 ? 1 : 0]++;
    const own = picks.own[b.id];
    if (own) {
      if (own !== NO_LOGO && has(own)) wear(b, own);
    } else if (on.length && (!few || KIT_WEARS.test(b.typeId))) wear(b, on[n % on.length]);
  }
  return out;
}

// ---- Changing the picks ---------------------------------------------------------------------------

/** As many as fit are checked. One that's been removed from this device doesn't count, here or in the other events that had it. */
export const logosFull = (p: LogoPicks, has: (id: string) => boolean) => p.on.filter(has).length >= MAX_LOGOS;
export function toggleLogo(p: LogoPicks, id: string, has: (id: string) => boolean): LogoPicks {
  if (p.on.includes(id)) return { ...p, on: p.on.filter((x) => x !== id) };
  return logosFull(p, has) ? p : { ...p, on: [...p.on, id] };
}
/** A bunker's own logo, NO_LOGO, or null to go back to the mix. */
export function pickLogo(p: LogoPicks, bunkerId: string, id: string | null): LogoPicks {
  const { [bunkerId]: _old, ...own } = p.own;
  return { ...p, own: id ? { ...own, [bunkerId]: id } : own };
}

// ---- Saved on this device -------------------------------------------------------------------------
// Picks have a record of their own, never in the layout: a shared or copied layout doesn't carry them.

const picksKey = (l: Pick<Layout, 'id' | 'eventId'>) => (l.eventId ? `logos:event:${l.eventId}` : `logos:layout:${l.id}`);

export async function loadPicks(l: Pick<Layout, 'id' | 'eventId'>): Promise<LogoPicks> {
  const p = (await get(picksKey(l))) as Partial<LogoPicks> | undefined;
  return { on: p?.on ?? [], own: p?.own ?? {}, ...(p?.kit && { kit: p.kit }) };
}
export async function savePicks(l: Pick<Layout, 'id' | 'eventId'>, p: LogoPicks): Promise<void> {
  if (!p.on.length && !Object.keys(p.own).length && !p.kit) await del(picksKey(l));
  else await set(picksKey(l), p);
}
/** A change to the picks, whatever they are by then. */
export type ChangePicks = (now: LogoPicks) => LogoPicks;
type Where = Pick<Layout, 'id' | 'eventId'>;
interface OpenField {
  /** Its saved picks have been read. */
  ready: Promise<unknown>;
  pick: (to: ChangePicks) => void;
}
/** The field on screen, by where its picks are saved. */
const fields = new Map<string, OpenField>();
export function openPicks(l: Where, field: OpenField): () => void {
  const key = picksKey(l);
  fields.set(key, field);
  return () => {
    if (fields.get(key) === field) fields.delete(key);
  };
}

/**
 * Changes a field's picks after a wait, when it may have been left, or left and opened again: through the open field if
 * there is one, else straight in what's saved. A change may run twice, so doing it again must change nothing.
 */
export async function pickLater(l: Where, to: ChangePicks): Promise<void> {
  const key = picksKey(l);
  for (;;) {
    const field = fields.get(key);
    if (field) {
      await field.ready;
      if (fields.get(key) === field) return field.pick(to);
    } else {
      const was = await loadPicks(l);
      const p = to(was);
      if (p !== was) await savePicks(l, p);
      // Opened just now, it may have read them from before.
      if (!fields.has(key)) return;
    }
  }
}
export const dropPicks = (kind: 'event' | 'layout', id: string) => del(`logos:${kind}:${id}`);

/** Logos added on this device, one record each, so a backup takes them along as they are. */
const LOGO = 'logo:';
export async function loadOwnLogos(): Promise<LogoPic[]> {
  const mine = (await keys()).filter((k): k is string => typeof k === 'string' && k.startsWith(LOGO));
  const all = (await Promise.all(mine.map((k) => get(k)))) as Array<(LogoPic & { at: number }) | undefined>;
  return all.filter((l) => !!l).sort((a, b) => a.at - b.at);
}
export const saveOwnLogo = (l: LogoPic & { at?: number }, at = l.at ?? Date.now()) => set(LOGO + l.id, { ...l, at });
export const dropOwnLogo = (id: string) => del(LOGO + id);

// No "dodgy:" in front, so it stays out of backups: it's about who is signed in here.
export const LOGO_LEVEL = 'team-logos';
/** Whether this person may add logos for the team, as last heard (teamLogos.ts). */
export const canShareLogos = () => localStorage.getItem(LOGO_LEVEL) === 'game';
