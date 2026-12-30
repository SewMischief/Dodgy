// Combines saved games with the bunkers of the layout each was played on, so two scouts who name the same bunker agree.
// Every screen that shows games goes through here, so they all show the same combined game.
import { footprintRadius, typeById } from '../lib/library';
import { loadLayout, loadLibrary } from '../lib/store';
import type { BunkerType, Layout } from '../lib/types';
import { type BunkerSpot, bunkerFor } from './bunkerSpots';
import { type Combined, type Field, combineAll } from './merge';
import { listMatches, loadMatches, loadTournaments } from './store';
import { gameParts, matchParts } from './sameGame';
import { withNames } from './takenOff';
import type { Match, Tournament } from './types';
import { numbered, placesFrom } from './voicePlaces';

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
      const names = places.filter((q) => q.x === b?.x && q.y === b?.y).map((q) => q.name);
      return numbered(names);
    },
  };
}

/** One game's copies, and what they're about. */
export async function loadCopies(key: string): Promise<{ copies: Match[]; tour?: Tournament; layout?: Layout }> {
  const [tours, list] = await Promise.all([loadTournaments(false, true), listMatches()]);
  const game = gameParts(list).map((parts) => parts.flat()).find((logs) => logs.some((m) => m.key === key));
  const copies = await loadMatches((game ?? []).map((m) => m.id));
  const tour = tours.find((t) => t.id === copies[0]?.tournamentId);
  const id = copies[0]?.layoutId ?? tour?.layoutId;
  return { copies, tour: tour && withNames(tour, copies), layout: id ? await loadLayout(id) : undefined };
}

/** Layouts are loaded only for games that more than one scout has. */
export async function combineSaved(matches: Match[], tours: Tournament[]): Promise<Combined[]> {
  const games = matchParts(matches).map((parts) => parts.flat());
  const layoutOf = (m: Match) => m.layoutId ?? tours.find((t) => t.id === m.tournamentId)?.layoutId;
  const ids = [...new Set(games.filter((g) => g.length > 1).map((g) => layoutOf(g[0])))].filter((id): id is string => !!id);
  if (!ids.length) return combineAll(games);
  const [library, ...layouts] = await Promise.all([loadLibrary(), ...ids.map(loadLayout)] as const);
  const fields = new Map(layouts.flatMap((l, i) => (l ? [[ids[i], fieldOn(l, library)] as const] : [])));
  return combineAll(games, (m) => fields.get(layoutOf(m) ?? ''));
}

interface Played {
  match: Match;
  tour?: Tournament;
}
let last: { of: string; games: Promise<Played[]> } | undefined;

/** Every real game played on a layout, for the bunker cards. Worked out again only once a game or tournament has changed. */
export async function gamesOn(layoutId: string): Promise<Played[]> {
  const [tours, list] = await Promise.all([loadTournaments(false, true), listMatches()]);
  const of = JSON.stringify([layoutId, tours.map((t) => [t.id, t.updatedAt]), list.map((m) => [m.id, m.updatedAt])]);
  if (last?.of !== of) {
    const load = async () => {
      const all = await loadMatches(list.map((m) => m.id));
      const named = tours.map((t) => withNames(t, all));
      return (await combineSaved(all, named))
        .map(({ match }) => ({ match, tour: named.find((t) => t.id === match.tournamentId) }))
        .filter(({ match, tour }) => (match.layoutId ?? tour?.layoutId) === layoutId);
    };
    last = { of, games: load() };
  }
  return last.games;
}
