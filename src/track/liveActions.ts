// The Live page's one-tap actions (Plan B step 3). Loaded only when tapped.
import { listLayouts, newId } from '../lib/store';
import { eventOfTour } from '../events/store';
import { defaultIn } from '../lib/defaultLayout';
import { matchKey, newPoint } from './logic';
import { PRACTICE_ID, gameMatch, ownLog, practiceMatch, practiceTour } from './liveGame';
import { deleteMatch, deleteTournament, listMatches, loadPrefs, loadTournaments, saveMatch, saveTournament } from './store';
import type { Game, Match } from './types';

/** Opens this device's copy of a scheduled game, or starts it with both teams filled in. Returns the match id. */
export async function trackGame(tourId: string, g: Game): Promise<string | undefined> {
  const tour = (await loadTournaments()).find((t) => t.id === tourId);
  const gm = tour && gameMatch(tour, g);
  if (!tour || !gm) return undefined;
  const key = matchKey(tour.id, gm.teamA, gm.teamB, gm.label);
  const have = ownLog(await listMatches(), tour, g);
  if (have) return have.id;
  const prefs = await loadPrefs();
  const now = Date.now();
  const m: Match = {
    id: newId(),
    key,
    tournamentId: tour.id,
    // A tournament with no layout of its own plays on the default one (Goldy, Dec 22). An event's waits for the event's
    // layout instead: a game with none takes it once it's there.
    layoutId: tour.layoutId ?? ((await eventOfTour(tour.id)) ? undefined : defaultIn(await listLayouts())?.id),
    teamA: gm.teamA,
    teamB: gm.teamB,
    pitA: 'left',
    points: [],
    timeoutsA: 0,
    timeoutsB: 0,
    staff: prefs.me,
    staffName: prefs.staff.find((s) => s.id === prefs.me)?.name,
    watching: 'both',
    label: gm.label || undefined,
    createdAt: now,
    updatedAt: now,
  };
  m.points.push(newPoint(m));
  await saveMatch(m);
  return m.id;
}

/** A fresh practice game on the given layout: any earlier practice game is cleared first. */
export async function startPractice(layoutId?: string): Promise<string> {
  await endPractice();
  const tours = await loadTournaments();
  const ours = tours.flatMap((t) => t.teams).find((t) => t.ours);
  // Track's own Practice button has no event: use the default layout, else the newest tournament's.
  layoutId ??= defaultIn(await listLayouts())?.id ?? tours.find((t) => t.layoutId)?.layoutId;
  const now = Date.now();
  const tour = { ...practiceTour(ours, now), layoutId };
  await saveTournament(tour);
  const m = practiceMatch(tour, newId(), now);
  m.layoutId = layoutId;
  m.points.push(newPoint(m));
  await saveMatch(m);
  return m.id;
}

/** Clears every practice game and its notes. Real games are never touched. */
export async function endPractice(): Promise<void> {
  const gone = new Set((await listMatches(true)).filter((m) => m.tournamentId === PRACTICE_ID).map((m) => m.id));
  for (const id of gone) await deleteMatch(id);
  // Its talk and notes go too.
  const notes = await import('./gameNotesStore');
  for (const n of await notes.listNotes()) if (gone.has(n.matchId)) await notes.deleteNote(n.id);
  await deleteTournament(PRACTICE_ID);
}
