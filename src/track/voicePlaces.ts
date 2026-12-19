// Bunker and zone names on this field, for voice calls (src/track/voice.ts).
//
// Fields are mirrored, so "the snake" or "Dorito 2" means a different bunker for each team. Places are named per
// half, counted from that half's own start: the nearest snake piece is "snake 1", the next "snake 2", and so on.
// A plain "snake" only means something when that half has one snake; otherwise the call asks "which snake?".
// A bunker on the 50 is "snake 50", "dorito 50".
import type { BunkerType, Layout } from '../lib/types';
import { FIELD_LENGTH } from '../lib/types';
import { displayName, typeById } from '../lib/library';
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

/** Within this many feet of the 50 counts as the middle (shared by both teams). */
const MID = 3;

export function placesFrom(layout: Layout | null | undefined, library: BunkerType[]): VoicePlace[] {
  if (!layout) return [];
  const half = (x: number): VoicePlace['side'] => (Math.abs(x - FIELD_LENGTH / 2) <= MID ? 'mid' : x < FIELD_LENGTH / 2 ? 'left' : 'right');
  const groups = new Map<string, Array<{ x: number; y: number }>>();
  for (const b of layout.bunkers) {
    const t = typeById(library, b.typeId);
    if (!t || t.shape === 'startbase') continue;
    // A bunker's own name ("God", "Dallas") wins; otherwise the names people say for its type.
    // Both ends' names count (Goldy: a bunker can have one name per side).
    const own = [...new Set([b.name, b.name2].map((n) => n?.trim().toLowerCase()).filter((n): n is string => !!n))];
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
    list.sort((a, b) => (side === 'right' ? b.x - a.x : a.x - b.x));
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
