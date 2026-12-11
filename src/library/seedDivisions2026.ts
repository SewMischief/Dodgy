// World Cup 2026 (PBLeagues event 9322): the Semi-Pro and WNXL teams, added to the Library once.
// PBLeagues only shows these rosters to signed-in users, so the players are left for the coaches to paste in.
import { get, set } from 'idb-keyval';
import { norm } from '../track/badges';
import { K_TEAMS, newId } from './store';
import type { LibraryTeam } from './types';

const SEMI = 'Semi-Pro X-Ball';
const WNXL = 'WNXL Pro X-Ball';

// [name, country when it isn't the US]
const TEAMS: Record<string, [string, string?][]> = {
  [WNXL]: [
    ['The Heroines'], ['Dallas Vibe'], ['Baltimore Nevermores'], ['Femmes Fatale'], ['Drakaina', 'Norway'], ['Bear Ridge Saints'],
    ['The Royals', 'Colombia'], ['Thunder Valley Voltage'], ['New Jersey High Rollers'], ['San Francisco Sirens'], ['The Immortal Angels'],
    ['Northern Lights', 'Canada'],
  ],
  [SEMI]: [
    ['New York Wrecking Crew'], ['Rejects'], ['Oregon IKONIK'], ['Clutch City Oilers'], ['Blast Camp'], ['Preferred mob'], ['Noobies'],
    ['KC Missouri Allstars'], ['BEEFY BOYS'], ['Legacy Factory'], ['Trash Pandas', 'United Kingdom'], ['Las Vegas Shock'],
    ['Thunder Valley Blackout'], ['New Jersey Jesters'], ['Pittsburgh Mastodon'], ['Texas Demolition'], ['Denver Altitude'],
    ['Toulouse Purple', 'France'], ['Brooklyn Wolfpack'], ['CEP'], ['Malicious'], ['Miami Effect'], ['Collision II'], ['PA Hawks 2'],
    ["Shut up we're trying"], ['WILD DOGS LATINOAMERICA', 'Colombia'], ['Nasty'], ['Project x'], ['FUSION TEAM', 'Brazil'],
    ['ARMADA', 'Mexico'], ['EAVL'], ['Sykaryos', 'Mexico'], ['Pennsylvania Hawks'],
  ],
};

/** Adds the teams that aren't in the Library yet (same name and division). Returns how many were added. */
export async function addDivisions2026(): Promise<number> {
  const all = ((await get(K_TEAMS)) as LibraryTeam[] | undefined) ?? [];
  const have = new Set(all.map((t) => `${t.division ?? 'Pro X-Ball'}|${t.key}`));
  const add: LibraryTeam[] = [];
  for (const [division, list] of Object.entries(TEAMS)) {
    for (const [name, home] of list) {
      const key = norm(name);
      if (have.has(`${division}|${key}`)) continue;
      add.push({ id: newId(), key, name, division, home, players: [], updatedAt: Date.now() });
    }
  }
  if (add.length) await set(K_TEAMS, [...all, ...add]);
  return add.length;
}
