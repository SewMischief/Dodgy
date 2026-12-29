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

/** Only letters and numbers, so spaces, marks, and accents can't hide a code: "V-ipér" reads as "viper". */
const flat = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const wordsOf = (s: string) => s.split(/[\s\p{P}\p{S}]+/u).map(flat).filter(Boolean);
/** Words anyone would use for a bunker. They give nothing away by themselves. */
const COMMON = new Set([...Object.values(PLAIN).flatMap(wordsOf), ...wordsOf('the a an of back front center corner side left right big small baby giant tall')]);
const secret = (w: string) => !COMMON.has(w) && !/^\p{N}+$/u.test(w);

/** Our codes on a layout: every bunker and zone name, from both ends. */
export const codesOn = (l: Pick<Layout, 'bunkers' | 'zones'>): string[] =>
  [...new Set([...l.bunkers, ...l.zones].flatMap((n) => [n.name?.trim(), n.name2?.trim()]).filter((n): n is string => !!n))];

/** Whether a name gives one of our codes away: all of it, a word of it, or something close, like "Vipers" for "Viper". */
export function hasCode(name: string, codes: string[]): boolean {
  const all = flat(name);
  if (!all) return false;
  const mine = wordsOf(name).filter(secret);
  const joined = mine.join('');
  return codes.some((code) => {
    const whole = flat(code);
    const parts = wordsOf(code);
    if (all === whole || (parts.length > 1 && all.includes(whole))) return true;
    // Very short ones only count as a word of their own, or "D1" would block half of all names.
    const inside = (big: string, small: string) => small.length > 2 && big.includes(small);
    return parts.filter(secret).some((w) => mine.includes(w) || inside(all, w) || mine.some((m) => inside(w, m))) || inside(whole, joined);
  });
}

/** Takes off public names that give a code away, before the codes themselves are left out of something. */
export const dropCoded = (bunkers: PlacedBunker[], codes: string[]): PlacedBunker[] =>
  bunkers.map((b) => {
    if (!b.pub || !hasCode(b.pub, codes)) return b;
    const { pub: _p, ...rest } = b;
    return rest;
  });

/** The public name picked for a bunker, if it's safe to show. */
export function pickedName(b: Pick<PlacedBunker, 'pub'>, codes: string[]): string | undefined {
  const n = b.pub?.trim().slice(0, PUB_MAX);
  return n && !hasCode(n, codes) ? n : undefined;
}

/** Sets a bunker's public name on it and on its mirrored twin. One that gives a code away is never saved. */
export const setPub = <T extends Pick<Layout, 'bunkers' | 'zones'>>(l: T, id: string, name: string): T => {
  const pub = hasCode(name, codesOn(l)) ? '' : name;
  const twin = l.bunkers.find((b) => b.id === id)?.twinId;
  return { ...l, bunkers: l.bunkers.map((b) => (b.id === id || b.id === twin ? { ...b, pub: pub.slice(0, PUB_MAX) || undefined } : b)) };
};

/** A name on two lines where it can be, so it stays near its bunker. */
export const twoLines = (s: string) => {
  const at = s.lastIndexOf(' ');
  return at < 0 ? s : `${s.slice(0, at)}\n${s.slice(at + 1)}`;
};
