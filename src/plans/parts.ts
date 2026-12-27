// The parts of a layout someone can leave out of a plan they send. The bunkers always go.
import type { LayoutNote, Mark, PlacedBunker, Zone } from '../lib/types';
import type { Breakout } from '../track/types';

export interface Content {
  bunkers: PlacedBunker[];
  zones: Zone[];
  marks: Mark[];
  notes: LayoutNote[];
  breakouts: Array<Omit<Breakout, 'layoutId' | 'updatedAt'>>;
}

export const PARTS = ['breakouts', 'lanes', 'bounces', 'zones', 'names', 'notes'] as const;
export type Part = (typeof PARTS)[number];
export const PART_NAME: Record<Part, string> = { breakouts: 'Breakouts', lanes: 'Shooting lanes', bounces: 'Bounce shots', zones: 'Zones', names: 'Bunker names', notes: 'Team notes' };
/** The parts in a sentence: "zones, and team notes". */
export const partsText = (parts: Part[]) => {
  const names = parts.map((p) => PART_NAME[p].toLowerCase());
  return names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')}, and ${names.at(-1)}`;
};
export const cleanParts = (v: unknown): Part[] => (Array.isArray(v) ? PARTS.filter((p) => v.includes(p)) : []);

const LAYER = { breakouts: 'breakout', lanes: 'lane', bounces: 'bounce' } as const;
const isNamed = (b: PlacedBunker) => !!(b.name || b.name2);

/** How many of each part there are, only the parts there are any of. */
export function partsIn(c: Content): Partial<Record<Part, number>> {
  const marks = (p: keyof typeof LAYER) => c.marks.filter((m) => m.layer === LAYER[p]).length;
  const all: Record<Part, number> = {
    breakouts: marks('breakouts') + c.breakouts.length,
    lanes: marks('lanes'),
    bounces: marks('bounces'),
    zones: c.zones.length,
    names: c.bunkers.filter(isNamed).length,
    notes: c.notes.length,
  };
  return Object.fromEntries(Object.entries(all).filter(([, n]) => n));
}

/** A plan without some parts, or with those parts as another plan has them. */
export function without<T extends Content>(c: T, out: Part[], keep?: Content): T {
  const next = { ...c };
  for (const p of out) {
    if (p === 'zones') next.zones = keep?.zones ?? [];
    else if (p === 'notes') next.notes = keep?.notes ?? [];
    else if (p === 'names')
      next.bunkers = next.bunkers.map(({ name: _a, name2: _b, nameAt: _c, ...b }) => {
        const k = keep?.bunkers.find((x) => x.id === b.id) ?? keep?.bunkers.find((x) => x.typeId === b.typeId && x.x === b.x && x.y === b.y);
        return { ...b, ...(k?.name !== undefined && { name: k.name }), ...(k?.name2 !== undefined && { name2: k.name2 }), ...(k?.nameAt && { nameAt: k.nameAt }) };
      });
    else {
      next.marks = [...next.marks.filter((m) => m.layer !== LAYER[p]), ...(keep?.marks ?? []).filter((m) => m.layer === LAYER[p])];
      if (p === 'breakouts') next.breakouts = keep?.breakouts ?? [];
    }
  }
  return next;
}
