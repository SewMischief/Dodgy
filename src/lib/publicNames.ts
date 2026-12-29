// Bunker names for people outside the team (Goldy, Dec 29: "a custom set of names for public display, so it keeps
// things sterile"). A bunker's public name is its `pub`; without one it goes by a plain name, like "Temple 2". Our own
// codes (the names on the bunkers and zones) must never reach a stranger, so a public name with one in it isn't used.
import type { Layout, PlacedBunker } from './types';

/** The longest public name, so links stay short and names fit on a phone. */
export const PUB_MAX = 24;

/** Plain names by type. A bare brick, wedge, or Dorito is the big one, but Dorito numbers count the baby one (Goldy). */
const PLAIN: Record<string, string> = {
  giantbrick: 'Brick', brick: 'Mini brick', giantwedge: 'Wedge', wedge: 'Mini wedge', dorito: 'Dorito', babydorito: 'Dorito', snake: 'Snake',
  maya: 'Maya', temple: 'Temple', cake: 'Cake', tallcake: 'Tall cake', can: 'Can', pin: 'Pin', miniwall: 'Mini wall', clover: 'Clover',
};
/** Within this many feet of the 50 counts as the middle, as in Scout's voice (src/track/voicePlaces.ts). */
const MID = 3;

type Spot = Pick<PlacedBunker, 'id' | 'typeId' | 'x' | 'y'>;

/** Every bunker's plain name, counted from its own end: "Dorito 1", "Temple 2", and "Brick 50" in the middle. */
export function plainNames(bunkers: Spot[]): Map<string, string> {
  const groups = new Map<string, Spot[]>();
  for (const b of bunkers) {
    if (!PLAIN[b.typeId]) continue;
    const key = `${PLAIN[b.typeId]}|${Math.abs(b.x - 75) <= MID ? 'mid' : b.x < 75 ? 'left' : 'right'}`;
    groups.set(key, [...(groups.get(key) ?? []), b]);
  }
  const out = new Map<string, string>();
  for (const [key, list] of groups) {
    const [name, side] = key.split('|');
    list.sort((a, b) => (side === 'right' ? b.x - a.x : a.x - b.x) || a.y - b.y);
    list.forEach((b, i) => out.set(b.id, side === 'mid' ? `${name} 50` : list.length > 1 ? `${name} ${i + 1}` : name));
  }
  return out;
}

const words = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;

/** Our codes on a layout: every bunker and zone name, from both ends. */
export const codesOn = (l: Pick<Layout, 'bunkers' | 'zones'>): string[] =>
  [...new Set([...l.bunkers, ...l.zones].flatMap((n) => [n.name, n.name2]).map((n) => words(n ?? '')).filter((n) => n.trim()))];

/** Whether a name has one of our codes in it. */
export const hasCode = (name: string, codes: string[]) => codes.some((c) => words(name).includes(c));

/** The public name picked for a bunker, if it's safe to show. */
export function pickedName(b: Pick<PlacedBunker, 'pub'>, codes: string[]): string | undefined {
  const n = b.pub?.trim().slice(0, PUB_MAX);
  return n && !hasCode(n, codes) ? n : undefined;
}

/** Sets a bunker's public name on it and on its mirrored twin. */
export const setPub = <T extends { bunkers: PlacedBunker[] }>(l: T, id: string, pub: string): T => {
  const twin = l.bunkers.find((b) => b.id === id)?.twinId;
  return { ...l, bunkers: l.bunkers.map((b) => (b.id === id || b.id === twin ? { ...b, pub: pub.slice(0, PUB_MAX) || undefined } : b)) };
};

/** A name on two lines where it can be, so it stays near its bunker. */
export const twoLines = (s: string) => {
  const at = s.lastIndexOf(' ');
  return at < 0 ? s : `${s.slice(0, at)}\n${s.slice(at + 1)}`;
};
