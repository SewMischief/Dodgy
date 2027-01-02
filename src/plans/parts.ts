// What someone can leave out of a plan they send: a whole part (every lane), or single things in it (one lane). The
// bunkers always go.
import type { LayoutNote, Mark, PlacedBunker, Zone } from '../lib/types';
import { listText } from '../lib/names.ts';
import type { StartBoxes } from '../lib/startBoxes';
import { codesOn, dropCoded } from '../lib/publicNames.ts';
import { routeOf } from '../track/breakoutPlay.ts';
import type { SentBreakout } from '../track/breakoutFile';

export interface Content {
  bunkers: PlacedBunker[];
  startBoxes?: StartBoxes;
  zones: Zone[];
  marks: Mark[];
  notes: LayoutNote[];
  breakouts: SentBreakout[];
}

export const PARTS = ['breakouts', 'lanes', 'bounces', 'zones', 'notes', 'names'] as const;
export type Part = (typeof PARTS)[number];
/** Something left out: a whole part ("lanes"), or one thing in it ("lanes:" and its id). */
export type Skip = Part | `${Part}:${string}`;
export const PART_NAME: Record<Part, string> = { breakouts: 'Breakouts', lanes: 'Shooting lanes', bounces: 'Bounce shots', zones: 'Zones', notes: 'Team notes', names: 'Bunker names' };

/** In a sentence: "2 shooting lanes, zones, and 1 team note". */
export function skipText(skips: Skip[]): string {
  const said = PARTS.flatMap((p) => {
    const name = PART_NAME[p].toLowerCase();
    if (skips.includes(p)) return [name];
    const n = skips.filter((s) => s.startsWith(p + ':')).length;
    return n ? [`${n} ${n === 1 ? name.slice(0, -1) : name}`] : [];
  });
  return listText(said);
}
export const cleanSkips = (v: unknown): Skip[] =>
  Array.isArray(v) ? v.slice(0, 2000).filter((s): s is Skip => typeof s === 'string' && s.length < 150 && (PARTS as readonly string[]).includes(s.split(':')[0])) : [];

const LAYER = { breakouts: 'breakout', lanes: 'lane', bounces: 'bounce' } as const;
const isNamed = (b: PlacedBunker) => !!(b.name || b.name2);

/** The ids of what's in a part. Bunker names go together, so theirs are the named bunkers. */
export function idsIn(c: Content, p: Part): string[] {
  const list = p === 'zones' ? c.zones : p === 'notes' ? c.notes : p === 'names' ? c.bunkers.filter(isNamed) : [...c.marks.filter((m) => m.layer === LAYER[p]), ...(p === 'breakouts' ? c.breakouts : [])];
  return list.map((x) => x.id);
}
export function hasSkip(c: Content, s: Skip): boolean {
  const at = s.indexOf(':');
  return at < 0 ? idsIn(c, s as Part).length > 0 : idsIn(c, s.slice(0, at) as Part).includes(s.slice(at + 1));
}

/**
 * What a save of the Game plan leaves as the team has it. A part with everything in it switched off is the whole part, and
 * so is one your own layout has nothing in (`fromOwn`), so replacing the Game plan never erases a part you didn't draw.
 */
export function gameSkips(c: Content, out: Skip[], fromOwn: boolean): Skip[] {
  return PARTS.flatMap((p): Skip[] => {
    const ids = idsIn(c, p);
    const each = out.filter((s) => s.startsWith(p + ':'));
    if (out.includes(p) || (fromOwn && !ids.length) || (ids.length && ids.every((id) => each.includes(`${p}:${id}`)))) return [p];
    return each;
  });
}

/** A plan without some things, or with those as another plan has them. */
export function without<T extends Content>(c: T, out: Skip[], keep?: Content): T {
  const next = { ...c };
  // With the codes gone, the other end couldn't tell that a public name gives one away.
  if (out.length) next.bunkers = dropCoded(c.bunkers, codesOn({ bunkers: [...c.bunkers, ...(keep?.bunkers ?? [])], zones: [...c.zones, ...(keep?.zones ?? [])] }));
  for (const p of PARTS) {
    const whole = out.includes(p);
    const ids = new Set(out.filter((s) => s.startsWith(p + ':')).map((s) => s.slice(p.length + 1)));
    if (!whole && !ids.size) continue;
    /** `mine` tells this part's things from others in the same list. */
    const swap = <X extends { id: string }>(list: X[], kept: X[] = [], mine: (x: X) => boolean = () => true): X[] =>
      whole ? [...list.filter((x) => !mine(x)), ...kept.filter(mine)] : list.flatMap((x) => (mine(x) && ids.has(x.id) ? kept.filter((k) => k.id === x.id && mine(k)) : [x]));
    if (p === 'zones') next.zones = swap(next.zones, keep?.zones);
    else if (p === 'notes') next.notes = swap(next.notes, keep?.notes);
    else if (p === 'names')
      next.bunkers = next.bunkers.map(({ name: _a, name2: _b, nameAt: _c, ...b }) => {
        const k = keep?.bunkers.find((x) => x.id === b.id) ?? keep?.bunkers.find((x) => x.typeId === b.typeId && x.x === b.x && x.y === b.y);
        return { ...b, ...(k?.name !== undefined && { name: k.name }), ...(k?.name2 !== undefined && { name2: k.name2 }), ...(k?.nameAt && { nameAt: k.nameAt }) };
      });
    else {
      next.marks = swap(next.marks, keep?.marks, (m) => m.layer === LAYER[p]);
      if (p === 'breakouts') next.breakouts = swap(next.breakouts, keep?.breakouts);
    }
  }
  return next;
}

/** One thing to pick, and where it is on the field. */
export interface Pick {
  skip: Skip;
  part: Part;
  name: string;
  /** Its lines, flat x, y in feet. None for a note. */
  lines: number[][];
  color?: string;
}

/** Everything that can be picked one by one. A line with no name of its own says where it ends. */
export function picksIn(c: Content, typeName: (typeId: string) => string | undefined): Pick[] {
  const near = (pts: number[]) => {
    const [x, y] = pts.slice(-2);
    const d = (b: PlacedBunker) => Math.hypot(b.x - x, b.y - y);
    const b = c.bunkers.reduce<PlacedBunker | undefined>((a, n) => (d(n) < (a ? d(a) : 10) ? n : a), undefined);
    // Names can differ by end: the one seen from where the line starts.
    return b && ((pts[0] > 75 && b.name2) || b.name || typeName(b.typeId));
  };
  const marks = (part: 'breakouts' | 'lanes' | 'bounces', one: string) =>
    c.marks.filter((m) => m.layer === LAYER[part]).map((m): Pick => {
      const to = near(m.points);
      return { skip: `${part}:${m.id}`, part, name: m.name?.trim() || (to ? `To ${to}` : one), lines: [m.points] };
    });
  return [
    ...marks('breakouts', 'Breakout'),
    ...c.breakouts.map((b): Pick => ({ skip: `breakouts:${b.id}`, part: 'breakouts', name: b.name, lines: b.slots.map((s) => s.steps.flatMap((t) => routeOf(t) ?? [t.x, t.y])).filter((l) => l.length > 2) })),
    ...marks('lanes', 'Lane'),
    ...marks('bounces', 'Bounce'),
    ...c.zones.map((z): Pick => ({ skip: `zones:${z.id}`, part: 'zones', name: z.name || 'Zone', lines: [z.points], color: z.color })),
    ...c.notes.map((n): Pick => ({ skip: `notes:${n.id}`, part: 'notes', name: n.text, lines: [] })),
  ];
}
