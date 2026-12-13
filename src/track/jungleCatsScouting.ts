import type { Player, Team } from './types';

/**
 * Goldy's Jungle Cats scouting (Google Slides, Dec 12): numbers, positions, tendencies, and headwear for ten players,
 * plus team notes from Cincy. Goldy's data wins over Pro Paintball DB. Tendencies Goldy left as "????" stay blank.
 * Pure, so it can be tested; seedJungleCats.ts saves it on the device.
 */

export interface Scout {
  /** Roster spot on the 2026 World Cup roster (wc26-junglecats-p<spot>), or a new spot for players not on it. */
  spot: number;
  name: string;
  number: string;
  /** Number the Pro Paintball DB seed filled in before Goldy's, so it can be swapped out. */
  oldNumber?: string;
  position?: string;
  /** The one line shown on the roster. */
  line: string;
  tendency?: string;
  wears?: string;
}

export const SCOUTS: Scout[] = [
  { spot: 2, name: 'Joey Dipolito', number: '7', position: 'Back', line: 'Back guy', tendency: 'Minimal movement, loves to crossbody shot.', wears: 'Olive mask, black beanie.' },
  { spot: 3, name: 'Michael "Mike" McGowan', number: '5', oldNumber: '8', position: 'Back', line: 'Back/middle body. Starting five.', tendency: 'Slower back guy, does not fill often.', wears: 'Orange beanie.' },
  { spot: 9, name: 'Davis Stephens', number: '22', position: 'Snake', line: 'Back/mid snake.', tendency: 'Likes to play really tall, makes big bites without info. Good gun skills.', wears: 'Long hair, grey beanie, tan headband.' },
  { spot: 7, name: 'Aaron Rios', number: '08', oldNumber: '8', position: 'Center', line: 'Middle guy', tendency: 'Likes to play big over the top.', wears: 'Very tall, Realtree headwrap.' },
  { spot: 11, name: 'Timmy Roberts', number: '1', line: "Doesn't play, does interviews.", wears: 'Long brown hair, black beanie.' },
  { spot: 6, name: 'Alexander "Alex" Povilaitis', number: '808', line: 'Rarely plays' },
  { spot: 12, name: 'Evan Ruelas', number: '3', position: 'Dorito', line: 'Front/mid D side. Starting five.', tendency: 'Fills quick when the front guy dies, big moves to close.', wears: 'Black Sun faded beanie, tan headband.' },
  { spot: 10, name: 'Ronny Tiner', number: '32', position: 'Dorito', line: 'Front on both sides, mainly D. Starting five.', tendency: 'Best attacker, most aggressive guy on the team.', wears: 'Black beanie.' },
  { spot: 4, name: 'Joseph Oller', number: '21', position: 'Snake', line: 'Front snake. Starting five. Number not sure on the slides (21?), but the World Cup video showed 21.', tendency: 'Slower to go down field, but will make big moves to close.', wears: 'Grey #3 Earnhardt beanie.' },
  { spot: 13, name: 'John/Wesley Ward', number: '11', line: 'Rarely plays. First name not sure (John or Wesley).' },
];

/** Names the 2026 World Cup roster had before Goldy's (nicknames added). */
const SEEDED_NAME: Record<number, string> = { 3: 'Michael McGowan', 6: 'Alexander Povilaitis' };

export const TEAM_NOTE = [
  'Cincy:',
  'Played very zoned paintball.',
  'Whatever side Tiner was on had the most aggression, and was in the china quick a lot.',
  'Low off-the-break success against standard breaks. Abused reckless wide runners.',
].join('\n');

/** Each player's notes for their page: tendency first, then what they wear. Blank ones are left out. */
export function playerNotes(s: Scout): string[] {
  return [s.tendency, s.wears && 'Wears: ' + s.wears].filter((t): t is string => !!t);
}

/**
 * Puts Goldy's numbers, positions, names, and roster lines on the team, and adds the players who weren't on it.
 * Anything already typed in on the device is kept, except numbers and names the old seeds filled in.
 */
export function scoutRoster(team: Team): Team {
  const players: Player[] = team.players.map((p) => {
    const s = SCOUTS.find((x) => p.id === `${team.id}-p${x.spot}`);
    if (!s) return p;
    const name = !p.name || p.name === SEEDED_NAME[s.spot] ? s.name : p.name;
    const number = !p.number || p.number === s.oldNumber ? s.number : p.number;
    return { ...p, name, number, position: p.position || s.position, notes: p.notes || s.line };
  });
  for (const s of SCOUTS) {
    const id = `${team.id}-p${s.spot}`;
    if (players.some((p) => p.id === id || p.name === s.name)) continue;
    players.push({ id, name: s.name, number: s.number, position: s.position, notes: s.line });
  }
  return { ...team, players };
}

/** Adds the headshots from Goldy's slides (by roster spot), keeping any photo already picked on the device. */
export function withPhotos(team: Team, photos: Record<string, string>): Team {
  const spot = (id: string) => /-p(\d+)$/.exec(id)?.[1] ?? '';
  return { ...team, players: team.players.map((p) => (p.photo || !photos[spot(p.id)] ? p : { ...p, photo: photos[spot(p.id)] })) };
}
