import type { Bracket, Game, Team, Tournament } from './types';
import { loadTournaments, saveTournament } from './store';
import { loadLayout, saveLayout } from '../lib/store';
import { WORLD_CUP_ID } from '../lib/seed';

/**
 * Test case: the 2021 NXL World Cup, Pro X-Ball (Kissimmee, FL, Nov 11-14, 2021), filled in from
 * the public PBLeagues event (event 7349): the 20 Pro rosters as checked in, the four prelim groups
 * from the NXL Pro draw, and every prelim score. PBLeagues shows no jersey numbers, positions or
 * coaches for these rosters, so those are left blank rather than guessed.
 */

type Raw = { key: string; name: string; home: string; players: string[]; staff: string[]; ours?: boolean };

const TEAMS: Raw[] = [
  // Group A
  { key: 'impact', name: 'Edmonton Impact', home: 'Edmonton, Alberta', players: ['Justin Cornell', 'Brandon Cornell', 'Alex Goldman', 'Matt Jackson', 'Nicholas Leival', 'Trevor Resar', 'Alex Rodriguez', 'Kyle Spicka', 'Rob Velez', 'Zachary Yachimec'], staff: ['Luis Villota Gomez', 'Bart Yachimec'] },
  { key: 'damage', name: 'Tampa Bay Damage', home: 'Tampa, Florida', players: ['Christos Botsolas', 'Keith Brown', 'Chad Busiere', 'Jacob Edwards', 'Jason Edwards', 'Daniel Holliday', 'Christopher Horn', 'Brad McCurley', 'Michael McGowan', 'Bryan Smith'], staff: ['Joey Blute', 'Domonic Eaves', 'Bryce Evans', 'Erica Holliday', 'Samuel Spears', 'Dan Strickland', 'Aaron Tholey'] },
  { key: 'thunder', name: 'Seattle Thunder', home: 'Harrisburg, Oregon', players: ['Marc Berolo', 'Mapp Chhim', 'Corey Field', 'Paddy Gleason', 'Adam Gomez', 'John Kurzawa', 'George McClean', 'Cedric Rios', 'Gilbert Sakaguchi', 'David Smowton', 'Kaito Warner'], staff: ['Austin Beatty', 'Isaac Boyd', 'Ryan Callahan', 'John King', 'Julius Macklin', 'Corey Mesimer', 'Michael Mullenix', 'Henry Osborne', 'Norris Ross', 'Trevin Thompson', 'Gregg Thompson', 'Jaydon Warthen', 'Phoenix Warthen', 'Audrey Whiddon'] },
  { key: 'nrg', name: 'NRG Elite', home: 'Virginia Beach, Virginia', players: ['Caleb Abuhl', 'Kyle Bowen', 'Robert Bowen', 'Austin Bufton', 'Ashton Bufton', 'Eddie Daws', 'Zakery Freese', 'Zakery Giger', 'Jared Lackey', 'Travis Trawick', 'Eliot Weaver'], staff: ['Alan Bufton', 'Troy Giger', 'Christopher Jansen', 'Jonathan Krenzer'] },
  { key: 'lvl', name: 'Columbus LVL', home: 'Columbus, Ohio', players: ['Logan Arnold', 'Matthew Askren', 'Nick Carney', 'Chase Cranmer', 'Tyler Dowiak', 'Ryan Hollowell', 'Joshua Lehman', 'Justin Politi', 'Dany Schonauer', 'Sam Silberg', 'Corwin Weber'], staff: ['Chris Doll', 'James Eckman', 'Rob Goldsmith', 'Dave Pando', 'Jean Schonauer', 'Nicole Siebert', 'Grant Speakman'] },
  // Group B
  { key: 'infamous', name: 'Los Angeles Infamous', home: 'Chicago, Illinois', players: ['Harrison Frye', 'Ryan Hall', 'Jonah Jamroz', 'Dmitry Kulikov', 'Robert Messer', 'Cody Mickowski', 'Zack Patient', 'Kevin Rudulph', 'Greg Siewers', 'Thomas Taylor'], staff: ['Steve Jamroz', 'Travis Lemanski', 'Anthony Perfetto'] },
  { key: 'legion', name: 'Moscow Red Legion', home: 'Moscow, Russia', players: ['Alexander Berdnikov', 'Jason Burns', 'Diego Gallego', 'Andres Gallego', 'Henry Padilla', 'Vasiliy Panteleev', 'Timmy Roberts', 'Leonid Smotrov', 'Sergey Solnyshkov', 'Michael Waring'], staff: ['Diego Gallego'] },
  { key: 'revo', name: 'Baltimore Revo', home: 'Taneytown, Maryland', players: ['Francis Antetomaso', 'Matthew Darula', 'Jake Madden', 'Thomas Mantoni', 'Stephen Omara', 'Joshua Pike', 'Chris Schehr', 'Henry Sentz', 'Daniel Zaleski', 'Mike Zuppa'], staff: ['Christopher Alt', 'Elizabeth Billiar', 'Eric Callender', 'Anthony Cruz', 'Nathan Gobble', 'Ray Leatherman', 'Brett Madden', 'Patrick McKenna', 'David Painter', 'Michael Rataj', 'Matthew Rataj', 'Aryan Saleh', 'Elizabeth Souza', 'Vashaud Wright'] },
  { key: 'outlaws', name: 'Trademygun Outlaws', home: 'Fort Wayne, Indiana', players: ['Frederic Berkley', 'Christian Collins', 'David Haber-Mattie', 'Joe Kloeckner', 'Ricardo Quiles', 'Vidal Saldivar', 'Rickie Smith', 'Jason Stypula', 'Michael Unger', 'David Weinraub'], staff: ['Michael Chisholm', 'Jeremy Salm', 'Loren Thomson'] },
  { key: 'dmg', name: 'Sacramento DMG', home: 'Sacramento, California', players: ['Dylan Boyum', 'Jordan Boyum', 'Ryan Doss', 'Evan Fernandez', 'William Gerber', 'Ivan Gonzalez', 'Shane Howe', 'Calvin Lince', 'Tyler Panlilio', 'Schuyler Rickett', 'Mark Spiegelman', 'David Vazquez'], staff: ['Terence Fong', 'Ryan Moffitt'] },
  // Group C
  { key: 'dynasty', name: 'San Diego Dynasty', home: 'San Diego, California', players: ['Arturo Andrade', 'Alex Fraige', 'Ryan Greenspan', 'Marcello Margott', 'Yosh Rau', 'Brandon Short', 'Michael Urena', 'Dalton Vanderbyl', 'Blake Yarber'], staff: ['Kevin Bredthauer', 'Victor Gamboa', 'Dakota Gibbs', 'Mark Gibbs', 'Justin Lamb', 'Steven Segovia', 'Christopher Trigg', 'Paul Vincent'] },
  { key: 'aftermath', name: 'San Diego Aftermath', home: 'Perris, California', players: ['Joe Barrett', 'Cody Chong', 'Joshuwa Hallberg', 'Thomas Kim', 'Guillermo Ramirez', 'Robert Ruiz', 'Brandon Unger', 'Cody Woodruff'], staff: ['Michael Hinman', 'Jerry Van Cleve'] },
  { key: 'diesel', name: 'AC Diesel', home: 'Dallas, Texas', players: ['Mark Baginski', 'Ben Challenger', 'Grayson Gladstone', 'Benjamin Heningburg', 'Mark Johnson', 'Clint Johnson', 'Jared Sherman', 'Arthur Trillet'], staff: ['Joshua Bouchie', 'Austen Brown', 'Gregory Pauley', 'Matthew Sossoman', 'Jel Stewart', 'Colin Stewart'] },
  { key: 'ironmen', name: 'Los Angeles Ironmen', home: 'San Diego, California', players: ['Zack Carter', 'Carlos Cortes', 'Avelino Fernandez', 'Corey Hall', 'John Jackson', 'John Parrish', 'Nick Slowiak', 'Payton Tabada'], staff: ['Doug Fujimoto', 'Nichole McEvers', 'Francisco Turrubiartes'] },
  { key: 'dallas', name: 'AC Dallas', home: 'Dallas, Texas', players: ['Jonathan Chavez', 'Michael Diaz', 'Logan Dyer', 'Johnny Luckau', 'David Luckau', 'Tyler Luckau', 'Trenton Mason-Salinas', 'Scott Stewart'], staff: ['Alonzo Braley', 'Clifford Dyer', 'Casey Harris', 'Gregory Pauley'] },
  // Group D
  { key: 'heat', name: 'Houston Heat', home: 'Houston, Texas', players: ['Chad Bouchez', 'Ronnie Dizon', 'Konstantin Fedorov', 'Chad George', 'Tyler Harmon', 'Nico Hyde', 'Mikhail Knyazev', 'Samuel Monville', 'Ryan Moorhead', 'Ryan Smith', 'Devon Stuart'], staff: ['Eugenio S. Dizon', 'Gary Hyde', 'John Monville', 'Chris Sciarini'] },
  { key: 'xfactor', name: 'San Antonio X-Factor', home: 'San Antonio, Texas', players: ['Billy Bernacchia', 'Anthony Bowles', 'TJ Danner', 'Thomas Guest', 'Alex Martinez', 'Archie Montemayor', 'Demetrius Ninios', 'Colt Roberts', 'Shon Saucedo', 'Timothy Stanczak', 'Jesse Stephens'], staff: ['Ryan Brand', 'Jeffrey Waechter', 'Dixon Yang'] },
  { key: 'xtreme', name: 'New York Xtreme', home: 'Saratoga, New York', players: ['CJ Canter', 'Jerry Caro', 'Will Hennessy', 'Greg Hrostek', 'Shahyar Hussain', 'Nauman Hussain', 'Johnny Iannucci', 'Patrick Kraft', 'Beau Milo', 'Josh Taylor'], staff: ['Don Alger', 'Rob Altamore', 'Melissa Bell', 'Nick Criscione', 'Seokhyon Han', 'Ronald Horton', 'John Iannucci', 'Nick Irvin', 'Shane McCabe', 'Steve Ross', 'Patrick Sanelli', 'Mike Sparacio', 'Tim Stelzl', 'Jason Stockburger'] },
  { key: 'uprising', name: 'Seattle Uprising', home: 'Seattle, Washington', ours: true, players: ['Graham Arnold', 'Alexander Borromeo', 'James Creek', 'Joel Eaton', 'Alex Gray', 'Scott Knight', 'Brandon Olsen', 'Nicholas Ormrod', 'Tommy Tucker', 'Jordan Watson'], staff: ['Aaron Ormrod'] },
  { key: 'mlkings', name: 'MLKings', home: 'New York', players: ['Kyle Barry', 'Luis Betancourt', 'Jim Corcoran', 'William Donaldson', 'Charles Givens', 'Conner Kelley', 'Gregory Montalvo', 'Jose Navarro', 'John Peterson', 'Amin Rodriguez'], staff: ['Amanda Cappas', 'Zachary Conner', 'Blake Conner', 'Brett Conner', 'Austin Glover'] },
];

const GROUPS: Array<[string, string[]]> = [
  ['Bracket A', ['impact', 'damage', 'thunder', 'nrg', 'lvl']],
  ['Bracket B', ['infamous', 'legion', 'revo', 'outlaws', 'dmg']],
  ['Bracket C', ['dynasty', 'aftermath', 'diesel', 'ironmen', 'dallas']],
  ['Bracket D', ['heat', 'xfactor', 'xtreme', 'uprising', 'mlkings']],
];

/** Prelim scores from PBLeagues: [team, score, opponent, score]. */
const PRELIMS: Array<[string, number, string, number]> = [
  ['impact', 6, 'thunder', 0], ['impact', 7, 'lvl', 1], ['impact', 6, 'nrg', 0], ['impact', 5, 'damage', 3],
  ['damage', 7, 'nrg', 1], ['damage', 5, 'lvl', 4], ['damage', 6, 'thunder', 5],
  ['lvl', 7, 'nrg', 3], ['lvl', 5, 'thunder', 4], ['nrg', 6, 'thunder', 4],
  ['infamous', 4, 'revo', 5], ['infamous', 8, 'outlaws', 5], ['infamous', 4, 'dmg', 3], ['infamous', 3, 'legion', 5],
  ['legion', 7, 'outlaws', 3], ['legion', 7, 'dmg', 1], ['legion', 6, 'revo', 3],
  ['revo', 9, 'outlaws', 4], ['revo', 6, 'dmg', 5], ['dmg', 7, 'outlaws', 1],
  ['dynasty', 7, 'diesel', 4], ['dynasty', 6, 'ironmen', 5], ['dynasty', 8, 'dallas', 2], ['dynasty', 5, 'aftermath', 3],
  ['aftermath', 5, 'dallas', 4], ['aftermath', 4, 'ironmen', 3], ['aftermath', 7, 'diesel', 3],
  ['diesel', 8, 'dallas', 3], ['diesel', 5, 'ironmen', 2], ['ironmen', 6, 'dallas', 5],
  ['heat', 7, 'mlkings', 1], ['heat', 7, 'xtreme', 3], ['heat', 8, 'uprising', 4], ['heat', 7, 'xfactor', 8],
  ['xfactor', 9, 'uprising', 3], ['xfactor', 4, 'mlkings', 5], ['xfactor', 6, 'xtreme', 0],
  ['mlkings', 5, 'uprising', 4], ['mlkings', 9, 'xtreme', 5], ['uprising', 9, 'xtreme', 6],
];

export const WC21_TOUR_ID = 'worldcup-2021-pro';
const tid = (key: string) => 'wc21-' + key;
const nameOf = (key: string) => TEAMS.find((t) => t.key === key)!.name;

function record(key: string): string {
  let w = 0;
  let l = 0;
  for (const [a, sa, b, sb] of PRELIMS) {
    if (a === key) sa > sb ? w++ : l++;
    if (b === key) sb > sa ? w++ : l++;
  }
  return `${w}-${l}`;
}

/** Every known score: the prelims plus the Final. */
export function worldCup2021Games(): Game[] {
  const bracketOf = (k: string) => GROUPS.find(([, keys]) => keys.includes(k))?.[0] ?? 'Prelims';
  return [
    ...PRELIMS.map(([a, sa, b, sb]): Game => ({ round: bracketOf(a), a: tid(a), b: tid(b), sa, sb })),
    { round: 'Final', a: tid('dynasty'), b: tid('xfactor'), sa: 7, sb: 6 },
  ];
}

/** Puts the scores on the 2021 tournament that's already on the iPad. */
export async function addWorldCup2021Games(): Promise<void> {
  const tour = (await loadTournaments()).find((t) => t.id === WC21_TOUR_ID);
  if (tour && !tour.games?.length) await saveTournament({ ...tour, games: worldCup2021Games() });
}

/** Results for the layout's Tournament details notes. */
export function worldCup2021Notes(): string {
  const lines = [
    'Pro X-Ball, 20 teams, 4 prelim brackets of 5 (from the NXL Pro draw and PBLeagues event 7349).',
    'Champion: San Diego Dynasty. Final: San Diego Dynasty 7, San Antonio X-Factor 6.',
    'Known places: 1st San Diego Dynasty, 2nd San Antonio X-Factor, 5th Edmonton Impact, 15th Seattle Uprising.',
    '',
    'Prelim records (W-L):',
  ];
  for (const [name, keys] of GROUPS) lines.push(`${name}: ${keys.map((k) => `${nameOf(k)} ${record(k)}`).join(', ')}`);
  lines.push('', 'Prelim scores:');
  for (const [a, sa, b, sb] of PRELIMS) lines.push(`${nameOf(a)} ${sa}, ${nameOf(b)} ${sb}`);
  return lines.join('\n');
}

export function worldCup2021Tournament(layoutId?: string): Tournament {
  const teams: Team[] = TEAMS.map((t) => ({
    id: tid(t.key),
    name: t.name,
    home: t.home,
    ours: t.ours || undefined,
    players: t.players.map((name, i) => ({ id: `${tid(t.key)}-p${i + 1}`, number: '', name })),
    coaches: [],
    staff: t.staff,
  }));
  const brackets: Bracket[] = [
    ...GROUPS.map(([name, keys], i): Bracket => ({ id: 'wc21-b' + i, name, kind: 'prelim', teamIds: keys.map(tid) })),
    { id: 'wc21-final', name: 'Final', kind: 'sunday', teamIds: [tid('dynasty'), tid('xfactor')] },
  ];
  const now = Date.now();
  return { id: WC21_TOUR_ID, name: 'World Cup 2021', division: 'Pro X-Ball', layoutId, teams, brackets, games: worldCup2021Games(), createdAt: now, updatedAt: now };
}

/** Adds the filled-in 2021 World Cup tournament once, and puts the results into the World Cup layout's notes if they're empty. */
export async function seedWorldCup2021(): Promise<void> {
  const layout = await loadLayout(WORLD_CUP_ID);
  const tours = await loadTournaments();
  if (!tours.some((t) => t.id === WC21_TOUR_ID)) await saveTournament(worldCup2021Tournament(layout ? WORLD_CUP_ID : undefined));
  if (layout && !layout.event?.notes) {
    await saveLayout({ ...layout, event: { ...layout.event, notes: worldCup2021Notes() } });
  }
}
