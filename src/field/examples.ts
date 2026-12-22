// Field Day always has finished layouts to look at (Goldy, Dec 22). Each is Goldy's own build, saved from the app
// with Save to Files. They can be drawn on like any field; "Start over" (in place of Delete) brings the original back.
// Pure data, so it can be tested; saving is in exampleStore.ts.
import type { Layout, PlacedBunker } from '../lib/types.ts';
import worldCup2026 from './examples/world-cup-2026.json' with { type: 'json' };

/** `at`: when this version was made. Raise it when the bunkers change, so copies nobody touched get the new one. */
const EXAMPLES = [
  { id: 'example-world-cup-2026', name: 'World Cup 2026', at: Date.UTC(2026, 11, 22), bunkers: worldCup2026 as PlacedBunker[], event: { name: 'NXL World Cup', place: 'Kissimmee, FL', start: '2026-11-11', end: '2026-11-15' } },
];

export const exampleLayouts = (): Layout[] =>
  EXAMPLES.map(({ at, bunkers, event, ...e }) => ({ ...e, createdAt: at, updatedAt: at, bunkers: bunkers.map((b) => ({ ...b })), zones: [], event: { ...event } }));

/** What to do with the copy on this device: only one nobody changed is ever replaced. */
export function needsExample(mine: Pick<Layout, 'createdAt' | 'updatedAt'> | undefined, fresh: Pick<Layout, 'createdAt'>): boolean {
  return !mine || (mine.updatedAt === mine.createdAt && mine.createdAt < fresh.createdAt);
}
