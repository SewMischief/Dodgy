// Combines saved games with the bunkers of the layout each was played on, so two scouts who name the same bunker agree.
// Every screen that shows games goes through here, so they all show the same combined game.
import { footprintRadius, typeById } from '../lib/library';
import { loadLayout, loadLibrary } from '../lib/store';
import type { BunkerType, Layout } from '../lib/types';
import { type BunkerSpot, bunkerFor } from './bunkerSpots';
import { type Combined, type Field, combineAll } from './merge';
import { listMatches, loadMatches, loadTournaments } from './store';
import type { Match, Tournament } from './types';
import { placesFrom } from './voicePlaces';

/** A layout's bunkers, without the start boxes. */
export const spotsOn = (layout: Layout, library: BunkerType[]): BunkerSpot[] =>
  layout.bunkers.flatMap((b) => {
    const t = typeById(library, b.typeId);
    return t && t.shape !== 'startbase' ? [{ id: b.id, x: b.x, y: b.y, r: footprintRadius(t, b.orientation) }] : [];
  });

export function fieldOn(layout: Layout, library: BunkerType[]): Field {
  const spots = spotsOn(layout, library);
  let places: ReturnType<typeof placesFrom> | undefined;
  return {
    spots,
    name: (x, y) => {
      const id = bunkerFor(x, y, spots);
      const b = layout.bunkers.find((q) => q.id === id);
      places ??= placesFrom(layout, library);
      return b && places.find((q) => q.x === b.x && q.y === b.y)?.name;
    },
  };
}

/** One game's copies, and what they're about. */
export async function loadCopies(key: string): Promise<{ copies: Match[]; tour?: Tournament; layout?: Layout }> {
  const [tours, list] = await Promise.all([loadTournaments(), listMatches()]);
  const copies = await loadMatches(list.filter((m) => m.key === key).map((m) => m.id));
  const tour = tours.find((t) => t.id === copies[0]?.tournamentId);
  const id = copies[0]?.layoutId ?? tour?.layoutId;
  return { copies, tour, layout: id ? await loadLayout(id) : undefined };
}

/** Layouts are loaded only for games that more than one scout has. */
export async function combineSaved(matches: Match[], tours: Tournament[]): Promise<Combined[]> {
  const copies = new Map<string, number>();
  for (const m of matches) copies.set(m.key, (copies.get(m.key) ?? 0) + 1);
  const layoutOf = (m: Match) => m.layoutId ?? tours.find((t) => t.id === m.tournamentId)?.layoutId;
  const ids = [...new Set(matches.filter((m) => copies.get(m.key)! > 1).map(layoutOf))].filter((id): id is string => !!id);
  if (!ids.length) return combineAll(matches);
  const [library, ...layouts] = await Promise.all([loadLibrary(), ...ids.map(loadLayout)] as const);
  const fields = new Map(layouts.flatMap((l, i) => (l ? [[ids[i], fieldOn(l, library)] as const] : [])));
  return combineAll(matches, (m) => fields.get(layoutOf(m) ?? ''));
}
