import { loadTournaments, saveTournament } from './store';
import { loadTeamFile, saveTeamFile, type TeamNote } from './teams';
import { norm } from '../lib/names';
import { newId } from '../library/store';
import { WC26_TOUR_ID } from './seedWorldCup2026';
import { SCOUTS, TEAM_NOTE, playerNotes, scoutRoster, withPhotos } from './jungleCatsScouting';

const NAME = 'Atlanta Jungle Cats';

/** Adds Goldy's Jungle Cats scouting once: the 2026 World Cup roster, the team note, and each player's notes. */
export async function addJungleCatsScouting(): Promise<void> {
  const tour = (await loadTournaments()).find((t) => t.id === WC26_TOUR_ID);
  if (tour?.teams.some((t) => t.id === 'wc26-junglecats')) {
    await saveTournament({ ...tour, teams: tour.teams.map((t) => (t.id === 'wc26-junglecats' ? scoutRoster(t) : t)), updatedAt: Date.now() });
  }
  const file = await loadTeamFile(norm(NAME));
  const note = (text: string): TeamNote => ({ id: newId(), text, at: Date.now(), by: 'Goldy' });
  const add = (notes: TeamNote[], texts: string[]) => [...notes, ...texts.filter((t) => !notes.some((n) => n.text === t)).map(note)];
  const players = { ...(file.players ?? {}) };
  for (const s of SCOUTS) {
    const k = norm(s.name);
    players[k] = { notes: add(players[k]?.notes ?? [], playerNotes(s)) };
  }
  await saveTeamFile({ ...file, notes: add(file.notes, [TEAM_NOTE]), players });
}

/** Adds the players' headshots from Goldy's slides once (192 px, like photos picked in the app). */
export async function addJungleCatsPhotos(): Promise<void> {
  const tour = (await loadTournaments()).find((t) => t.id === WC26_TOUR_ID);
  if (!tour?.teams.some((t) => t.id === 'wc26-junglecats')) return;
  // Loaded only here, so the pictures never slow down a normal launch.
  const photos = (await import('./data/jungleCatsPhotos.json')).default as Record<string, string>;
  await saveTournament({ ...tour, teams: tour.teams.map((t) => (t.id === 'wc26-junglecats' ? withPhotos(t, photos) : t)), updatedAt: Date.now() });
}
