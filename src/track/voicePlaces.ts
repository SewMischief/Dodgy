// Bunker and zone names on this field, for voice calls (src/track/voice.ts).
//
// Fields are mirrored, so "the snake" or "Dorito 2" means a different bunker for each team. Places are named per
// half, counted from that half's own start: the nearest snake piece is "snake 1", the next "snake 2", and so on.
// A plain "snake" only means something when that half has one snake; otherwise the call asks "which snake?".
// A bunker on the 50 is "snake 50", "dorito 50".
// Dorito numbers count the baby Dorito too, but a plain "Dorito" is still the big one (Goldy, Dec 29).
import type { BunkerType, Layout } from '../lib/types';
import { FIELD_LENGTH, FIELD_WIDTH } from '../lib/types';
import { outOf } from '../lib/startBoxes';
import { displayName, typeById } from '../lib/library';
import type { Mine } from './myNames';
import type { VoicePlace } from './voice';

/**
 * What people call each bunker type out loud. A bare "brick", "wedge", or "Dorito" means the big one (Goldy);
 * the small ones are said with mini, small, or baby.
 */
const SPOKEN: Record<string, string[]> = {
  giantbrick: ['brick', 'giant brick'],
  brick: ['mini brick', 'small brick', 'baby brick'],
  giantwedge: ['wedge', 'giant wedge'],
  wedge: ['mini wedge', 'small wedge', 'baby wedge'],
  dorito: ['dorito'],
  babydorito: ['baby dorito', 'mini dorito', 'small dorito'],
  snake: ['snake'],
  maya: ['maya', 'maya temple'],
  temple: ['temple'],
  cake: ['cake'],
  tallcake: ['tall cake'],
  can: ['can'],
  pin: ['pin'],
  miniwall: ['mini wall', 'wall'],
  clover: ['clover'],
};

/** Other names people say for the same bunker, on any layout (Goldy, Dec 29). */
const ALSO: Record<string, string[]> = {
  clover: ['plus', 'star', 'starfish', 'x', 'xbox', 'fourpoint', 'diamond', 'butthole'],
  temple: ['aztec'],
  maya: ['tall aztec', 'tall temple'],
  miniwall: ['mini w', 'mini dub'],
};

/**
 * The World Cup 2026 layout's own snake numbers (Goldy): real bunkers only, not the beams. Snake 1 is the temple, 2 the
 * mini brick, 3 the mini wall; 4 and 5 are the other team's 3 and 2. Spots are on the left half.
 */
const WC26_LAYOUT = 'worldcup-2026';
const WC26_SNAKES: Array<[string, number, number]> = [['temple', 22.4, 97.6], ['brick', 38.4, 102.4], ['miniwall', 68.5, 102.5]];

/** More names on that layout only (Goldy, Dec 29): [type, x, y, names]. The tower is the tall one near home, not the yellow one. */
const WC26_NAMES: Array<[string, number, number, string[]]> = [
  ['maya', 32.3, 50, ['tower', 'tall tower', 'dorito tower', 'alpha']],
  ['miniwall', 68.5, 102.5, ['gateway', 'snake entrance', 'snake mini w', 'snake mini wall', 'snake mini dub', 'snake wall']],
  // The beam that connects snake 1 and snake 2.
  ['snake', 30, 99.4, ['beam 1', 'snake beam 1']],
];

/** The home bunker: the one near the start box, in the middle. "BCS" and "BC alpha" are its player, shooting that way. */
const HOME = ['home', 'back center', 'bc', 'bcs', 'bcd', 'bc alpha', 'bc home'];

/** Within this many feet of the 50 counts as the middle (shared by both teams). */
const MID = 3;

/** The name to show for a bunker with several: the baby Dorito goes by its number, so the count reads the same everywhere. */
export const numbered = (names: string[]): string | undefined => names.find((n) => /^dorito \d/.test(n)) ?? names[0];

export function placesFrom(layout: Layout | null | undefined, library: BunkerType[]): VoicePlace[] {
  if (!layout) return [];
  const half = (x: number): VoicePlace['side'] => (Math.abs(x - FIELD_LENGTH / 2) <= MID ? 'mid' : x < FIELD_LENGTH / 2 ? 'left' : 'right');
  const groups = new Map<string, Array<{ x: number; y: number }>>();
  const babies = new Set<(typeof layout.bunkers)[number]>();
  for (const b of layout.bunkers) {
    const t = typeById(library, b.typeId);
    if (!t || t.shape === 'startbase') continue;
    // A bunker's own name ("God", "Dallas") wins; otherwise the names people say for its type.
    // Both ends' names count (Goldy: a bunker can have one name per side).
    const own = [...new Set([b.name, b.name2].map((n) => n?.trim().toLowerCase()).filter((n): n is string => !!n))];
    if (t.id === 'babydorito' && !own.length) babies.add(b);
    const names = own.length ? own : (SPOKEN[t.id] ?? [displayName(b, t).trim().toLowerCase()]);
    for (const n of names) {
      const k = n + '|' + half(b.x);
      groups.set(k, [...(groups.get(k) ?? []), { x: b.x, y: b.y }]);
    }
  }
  for (const z of layout.zones) {
    if (!z.name.trim()) continue;
    let x = 0;
    let y = 0;
    const n = z.points.length / 2;
    for (let i = 0; i < z.points.length; i += 2) {
      x += z.points[i];
      y += z.points[i + 1];
    }
    for (const name of new Set([z.name, z.name2].map((v) => v?.trim().toLowerCase()).filter((v): v is string => !!v))) {
      const k = name + '|' + half(x / n);
      groups.set(k, [...(groups.get(k) ?? []), { x: x / n, y: y / n }]);
    }
  }
  const out: VoicePlace[] = [];
  for (const [k, list] of groups) {
    const [base, side] = k.split('|') as [string, VoicePlace['side']];
    // Count from that half's own start line.
    const fromStart = (a: { x: number }, b: { x: number }) => (side === 'right' ? b.x - a.x : a.x - b.x);
    list.sort(fromStart);
    const small = base === 'dorito' && side !== 'mid' ? [...babies].filter((b) => half(b.x) === side) : [];
    if (small.length) {
      if (list.length === 1) out.push({ name: base, base, side, ...list[0] });
      [...list, ...small].sort(fromStart).forEach((p, i) => out.push({ name: `${base} ${i + 1}`, base, side, x: p.x, y: p.y }));
      continue;
    }
    // On the 50 it's "snake 50" (and plain "snake" only when neither half has one).
    if (side === 'mid') {
      const halves = groups.has(base + '|left') || groups.has(base + '|right');
      list.forEach((p) => out.push({ name: base + ' 50', base, side, ...p }));
      if (!halves && list.length === 1) out.push({ name: base, base, side, ...list[0] });
    } else if (list.length === 1) out.push({ name: base, base, side, ...list[0] }, { name: base + ' 1', base, side, ...list[0] });
    else list.forEach((p, i) => out.push({ name: `${base} ${i + 1}`, base, side, ...p }));
  }
  return out;
}

/**
 * Every name a call can use: the places above, plus the other names people say ("plus", "aztec", "snake wedge",
 * "50 brick"). The extra ones are marked `as` with the bunker's usual name, so screens never show the slang.
 */
export function spokenPlaces(layout: Layout | null | undefined, library: BunkerType[]): VoicePlace[] {
  if (!layout) return [];
  const out = placesFrom(layout, library);
  const half = (x: number): VoicePlace['side'] => (Math.abs(x - FIELD_LENGTH / 2) <= MID ? 'mid' : x < FIELD_LENGTH / 2 ? 'left' : 'right');
  const known = new Set(out.map((p) => p.name + '|' + p.side));
  const beams = layout.bunkers.filter((b) => b.typeId === 'snake');
  // Which side of the field the snake is on: above or below the middle.
  const snakeSide = beams.length ? Math.sign(beams.reduce((n, b) => n + b.y, 0) / beams.length - FIELD_WIDTH / 2) : 0;
  const groups = new Map<string, Array<{ x: number; y: number; named: boolean; as: string; typeId: string }>>();
  for (const b of layout.bunkers) {
    const t = typeById(library, b.typeId);
    if (!t || t.shape === 'startbase' || !SPOKEN[t.id]) continue;
    const named = !!(b.name?.trim() || b.name2?.trim());
    const as = (b.name?.trim() || b.name2?.trim() || SPOKEN[t.id][0]).toLowerCase();
    const said = [...SPOKEN[t.id], ...(ALSO[t.id] ?? [])];
    const off = b.y - FIELD_WIDTH / 2;
    const pre = !snakeSide || Math.abs(off) <= MID || ['snake', 'dorito', 'babydorito'].includes(t.id) ? '' : Math.sign(off) === snakeSide ? 'snake ' : 'dorito ';
    for (const n of pre ? [...said, ...said.map((w) => pre + w)] : said) {
      const k = n + '|' + half(b.x);
      groups.set(k, [...(groups.get(k) ?? []), { x: b.x, y: b.y, named, as, typeId: t.id }]);
    }
  }
  for (const [k, all] of groups) {
    if (known.has(k) || known.has(k.replace('|', ' 1|'))) continue;
    const [base, side] = k.split('|') as [string, VoicePlace['side']];
    // A bunker with its own name ("God") only answers to its type's name when no plain one does.
    const plain = all.filter((p) => !p.named);
    const list = (plain.length ? plain : all).sort((a, b) => (side === 'right' ? b.x - a.x : a.x - b.x));
    const add = (name: string, p: (typeof list)[number]) =>
      // "50 brick" is usually the Dorito side one (Goldy), so it's suggested and not decided.
      out.push({ name, base, side, x: p.x, y: p.y, as: p.as, ...(list.length > 1 && p.typeId === 'giantbrick' && Math.sign(p.y - FIELD_WIDTH / 2) === -snakeSide ? { usual: true } : {}) });
    if (side === 'mid') {
      for (const p of list) add(base + ' 50', p), add('50 ' + base, p);
      if (list.length === 1 && !groups.has(base + '|left') && !groups.has(base + '|right')) add(base, list[0]);
    } else if (list.length === 1) add(base, list[0]), add(base + ' 1', list[0]);
    else list.forEach((p, i) => add(`${base} ${i + 1}`, p));
  }
  // "The 50 brick" also works for bunkers on the 50 that already had a name there.
  for (const p of out.filter((q) => q.side === 'mid' && !q.as && q.name.endsWith(' 50'))) out.push({ ...p, name: '50 ' + p.base, as: p.name });
  for (const side of ['left', 'right'] as const) {
    const { x: start, y: mid } = outOf(layout, side, 0);
    const [b] = layout.bunkers
      .filter((q) => Math.abs(q.x - start) > 5 && Math.abs(q.x - start) < 20 && Math.abs(q.y - mid) < 10 && typeById(library, q.typeId)?.shape !== 'startbase')
      .sort((p, q) => Math.abs(p.x - start) - Math.abs(q.x - start));
    if (b) out.push(...HOME.map((name) => ({ name, base: name, side, x: b.x, y: b.y, as: 'home' })));
  }
  if (layout.id !== WC26_LAYOUT) return out;
  const near = (typeId: string, x: number, y: number) => layout.bunkers.find((b) => b.typeId === typeId && Math.hypot(b.x - x, b.y - y) < 5);
  const left = WC26_SNAKES.map(([t, x, y]) => near(t, x, y));
  const right = WC26_SNAKES.map(([t, x, y]) => near(t, FIELD_LENGTH - x, y));
  if ([...left, ...right].some((b) => !b)) return out;
  const five = (own: typeof left, other: typeof left, side: 'left' | 'right') =>
    [...own, other[2], other[1]].flatMap((b, i) => [`snake ${i + 1}`, `s${i + 1}`].map((name) => ({ name, base: 'snake', side, x: b!.x, y: b!.y, ...(name[1] === 'n' ? {} : { as: `snake ${i + 1}` }) })));
  const own = (side: 'left' | 'right') =>
    WC26_NAMES.flatMap(([t, x, y, names]) => {
      const b = near(t, side === 'left' ? x : FIELD_LENGTH - x, y);
      const as = b && (out.find((p) => !p.as && p.x === b.x && p.y === b.y && p.base !== 'snake')?.name ?? names[0]);
      return b ? names.map((name) => ({ name, base: name.replace(/ 1$/, ''), side, x: b.x, y: b.y, as })) : [];
    });
  const special = [...own('left'), ...own('right')];
  const replaced = new Set(special.map((p) => p.base));
  return [...out.filter((p) => (p.base !== 'snake' || p.side === 'mid') && !(p.as && replaced.has(p.base ?? ''))), ...five(left, right, 'left'), ...five(right, left, 'right'), ...special];
}

/**
 * The scout's own names for bunkers, on top of every other one. Theirs win: if "tower" is what they call another bunker,
 * that's the one they mean. Screens still show the bunker's usual name.
 */
export function withMine(places: VoicePlace[], layout: Layout | null | undefined, mine: Mine): VoicePlace[] {
  const own = (layout?.bunkers ?? []).flatMap((b): VoicePlace[] => {
    const name = (mine[b.id] ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    if (!name) return [];
    const here = places.filter((p) => p.x === b.x && p.y === b.y);
    const side = Math.abs(b.x - FIELD_LENGTH / 2) <= MID ? 'mid' : b.x < FIELD_LENGTH / 2 ? 'left' : 'right';
    return [{ name, base: name, side, x: b.x, y: b.y, as: numbered(here.filter((p) => !p.as).map((p) => p.name)) ?? here[0]?.as ?? name, own: true }];
  });
  const taken = new Set(own.map((p) => `${p.name}|${p.side}`));
  return own.length ? [...places.filter((p) => !taken.has(`${p.name.replace(/ 1$/, '')}|${p.side}`) && !taken.has(`${p.name}|${p.side}`)), ...own] : places;
}
