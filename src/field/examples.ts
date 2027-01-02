// Field Day always has finished layouts to look at (Goldy, Dec 22): every 2026 NXL event's (Goldy, Jan 1), the newest
// first. Each is Goldy's own build (src/lib/trueLayouts.ts).
// They can be drawn on like any field; "Start over" (in place of Delete) brings the original back.
// Pure data, so it can be tested; saving is in exampleStore.ts.
import type { Layout, PlacedBunker } from '../lib/types.ts';
import { hormesis2023 } from '../lib/duelLayouts.ts';
import { firstBunkers, NXL_2026_LAYOUTS } from '../lib/nxlLayouts.ts';
import { trueBunkers } from '../lib/trueLayouts.ts';
import worldCup2026 from './examples/world-cup-2026.json' with { type: 'json' };

/** `at`: when this version was made. Raise it when the bunkers change, so copies nobody touched get the new one. */
const FIRST_AT = Date.UTC(2027, 0, 2);
const AT: Record<string, number> = {};

const EXAMPLES = [
  { id: 'example-world-cup-2026', name: 'World Cup 2026', at: AT['worldcup-2026'] ?? FIRST_AT, bunkers: trueBunkers('worldcup-2026', worldCup2026 as PlacedBunker[]), event: { name: 'NXL World Cup', place: 'Kissimmee, FL', start: '2026-11-11', end: '2026-11-15' } },
  ...[...NXL_2026_LAYOUTS].reverse().map((n) => ({ ...n, first: firstBunkers(n) })).map(({ id, name, first, event: { notes: _n, ...event } }) => ({
    id: 'example-' + id,
    name,
    at: AT[id] ?? FIRST_AT,
    bunkers: trueBunkers(id, first).map((b) => ({ ...b, set: true })),
    event,
  })),
];

export const exampleLayouts = (): Layout[] => [
  ...EXAMPLES.map(({ at, bunkers, event, ...e }) => ({ ...e, createdAt: at, updatedAt: at, bunkers: bunkers.map((b) => ({ ...b })), zones: [], event: { ...event } })),
  // The 1v1 one, after the tournaments (Goldy, Jan 1).
  hormesis2023(),
];

/** A name that fits under a small picture: "Lonestar" for Lonestar Open 2026. A field somebody named keeps its name. */
export const shortName = ({ id, name }: Pick<Layout, 'id' | 'name'>): string =>
  EXAMPLES.some((e) => e.id === id && e.name === name) ? name.replace(/( Open)? 2026$/, '').replace('European Championships', 'Europe') : name;

/** What to do with the copy on this device: only one nobody changed is ever replaced. */
export function needsExample(mine: Pick<Layout, 'createdAt' | 'updatedAt'> | undefined, fresh: Pick<Layout, 'createdAt'>): boolean {
  return !mine || (mine.updatedAt === mine.createdAt && mine.createdAt < fresh.createdAt);
}
