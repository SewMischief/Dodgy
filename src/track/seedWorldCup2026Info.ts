import { loadTournaments, saveTournament } from './store';
import { WC26_TOUR_ID } from './seedWorldCup2026';

/**
 * Jersey numbers and positions for the 2026 World Cup Pro rosters, from Pro Paintball DB (propaintballdb.com, Dec 12):
 * team pages list World Cup jersey numbers, and the player directory tags some players Snake, Dorito, Back, or
 * Attacker (most are tagged "ALL", which is left blank). Keyed by team and roster spot (1-based, same order as the seed).
 * Numbers two players share on the site go in too (Goldy: maybe they do share). Goldy's own numbers always win.
 */
const INFO: Record<string, Record<number, [number: string, position?: string]>> = {
  legion: { 1: ['11'], 2: ['19', 'Attacker'], 4: ['92', 'Dorito'], 5: ['33'], 6: ['75'], 7: ['9', 'Snake'], 8: ['27', 'Snake'], 9: ['23', 'Attacker'], 11: ['30'], 12: ['15'] },
  damage: { 1: ['4'], 2: ['9', 'Attacker'], 3: ['7'], 4: ['31', 'Dorito'], 5: ['89', 'Snake'], 6: ['23'], 7: ['16', 'Attacker'], 8: ['22'], 9: ['33'], 10: ['10', 'Attacker'], 11: ['18'] },
  impact: { 1: ['20', 'Dorito'], 2: ['1', 'Snake'], 3: ['57', 'Snake'], 4: ['12'], 5: ['23', 'Attacker'], 6: ['13'], 8: ['28', 'Attacker'], 9: ['99'], 10: ['24'], 11: ['10'] },
  heat: { 2: ['', 'Attacker'] },
  aftermath: { 1: ['44'], 2: ['14'], 3: ['7'], 5: ['95', 'Attacker'], 6: ['42'], 7: ['51'], 8: ['34'], 10: ['8'] },
  infamous: { 1: ['53'], 2: ['69'], 3: ['41', 'Attacker'], 4: ['3'], 5: ['88'], 6: ['31', 'Attacker'], 7: ['7', 'Back'], 8: ['4'], 9: ['18'], 10: ['77', 'Snake'] },
  fit: { 1: ['4'], 2: ['10'], 3: ['81'], 4: ['45'], 5: ['34'], 6: ['12'], 7: ['00'] },
  xfactor: { 2: ['', 'Snake'], 5: ['7'], 8: ['2'], 9: ['', 'Attacker'], 10: ['45', 'Attacker'] },
  junglecats: { 3: ['8'], 6: ['808'], 7: ['8'] },
  arsenal: { 1: ['7'], 2: ['02'], 4: ['91', 'Attacker'], 6: ['10'], 7: ['89'], 8: ['15'] },
  aftershock: { 7: ['30'] },
  dynasty: { 1: ['13', 'Snake'], 2: ['', 'Attacker'], 3: ['50'], 4: ['3'], 5: ['7'], 6: ['8'], 7: ['18'], 9: ['32'], 10: ['79'] },
  ironmen: { 1: ['7', 'Snake'], 2: ['12', 'Attacker'], 3: ['17', 'Attacker'], 5: ['2'], 6: ['2', 'Attacker'], 7: ['9'], 8: ['5'], 9: ['29', 'Attacker'] },
  distortion: { 2: ['7'], 3: ['22'], 4: ['27'], 8: ['47'], 9: ['36'], 10: ['67'], 11: ['23'] },
  collision: { 1: ['85'], 4: ['5'], 9: ['23'] },
  hurricanes: { 3: ['56'], 4: ['15'], 5: ['18'], 6: ['26'], 7: ['99', 'Snake'] },
  seadogs: { 2: ['08'], 3: ['54'], 5: ['17'], 6: ['09'], 7: ['40'], 8: ['11'], 9: ['19'] },
  uprising: { 1: ['5'], 4: ['00'], 5: ['23'], 7: ['4'], 8: ['21'], 9: ['2'] },
  leverage: { 1: ['7'], 2: ['1'], 3: ['5'], 4: ['18'], 5: ['4'], 7: ['33'], 8: ['8'] },
  xtreme: { 1: ['26'], 3: ['88'], 7: ['3'], 9: ['10'], 11: ['13'], 12: ['26'] },
};

/** Goldy's answers to the Pro Paintball DB review (Dec 12, D1-D9): [roster spot id, name as seeded, name to show]. */
const RENAMES: Array<[string, string, string]> = [
  // D1: same player; "Rainey" is his nickname (Pro Paintball DB spells it Raney).
  ['wc26-impact-p9', 'Timothy Stanczak', 'Timothy "Rainey" Stanczak'],
  // D2-D9: nicknames shown with the legal name, spelling fixes, and Ethan Duvivier's names put in order.
  ['wc26-fit-p4', 'Tyler Luckau', 'Tyler "Colt" Luckau'],
  ['wc26-xtreme-p7', 'Shahyar Hussain', 'Shahyar "Harris" Hussain'],
  ['wc26-hurricanes-p1', 'Andrew Bell', 'Andrew "Drew" Bell'],
  ['wc26-ltf-p4', 'Duvivier Ethan', 'Ethan Duvivier'],
  ['wc26-ranger-p4', 'Micha Kumierczyk', 'Michał Kuśmierczyk'],
  ['wc26-xfactor-p3', 'Carlos Cortes', 'Carlos "Ceelos" Cortes'],
  ['wc26-xfactor-p2', 'Billy Bernacchia', 'William "Billy" Bernacchia III'],
];

/** Fills blank numbers and positions only, and renames only names nobody edited: anything typed in on the device is kept. */
export async function addWorldCup2026PlayerInfo(): Promise<void> {
  const tour = (await loadTournaments()).find((t) => t.id === WC26_TOUR_ID);
  if (!tour) return;
  let changed = false;
  const teams = tour.teams.map((t) => {
    const info = INFO[t.id.replace(/^wc26-/, '')] ?? {};
    const players = t.players.map((p) => {
      const m = /-p(\d+)$/.exec(p.id);
      const [number, position] = (m && info[Number(m[1])]) || [];
      const rename = RENAMES.find(([id, from]) => id === p.id && from === p.name);
      const next = { ...p, name: rename ? rename[2] : p.name, number: p.number || number || '', position: p.position || position };
      if (next.name === p.name && next.number === p.number && next.position === p.position) return p;
      changed = true;
      return next;
    });
    return { ...t, players };
  });
  if (changed) await saveTournament({ ...tour, teams, updatedAt: Date.now() });
}
