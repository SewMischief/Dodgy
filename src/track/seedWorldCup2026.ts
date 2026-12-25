import type { Bracket, Team, Tournament } from './types';
import { loadTournaments, saveTournament } from './store';
import { loadLayout, saveLayout } from '../lib/store';
import type { Layout, PlacedBunker } from '../lib/types';
import { mirrorHalf, type HalfRow } from '../lib/mirror';
import { CENTER_WEDGE, layCenterWedge } from './wc26Wedge';
import { matchBuild } from './wc26Match';
import worldCup2026Build from '../field/examples/world-cup-2026.json';

/**
 * Test case: the 2026 NXL World Cup, Pro X-Ball (Nov 11-15, 2026), filled in from the public
 * PBLeagues event (event 9322): the 24 Pro rosters as checked in, the five prelim brackets, and the
 * Sunday rounds. PBLeagues shows no jersey numbers or positions, so those are left blank. The 2026
 * field layout is traced from the NXL map (10 ft grid), so bunker spots are close but not exact.
 */

type Raw = { key: string; name: string; home: string; coaches: string[]; players: string[]; staff: string[]; ours?: boolean };

const TEAMS: Raw[] = [
  // Bracket A
  { key: 'legion', name: 'Red Legion', home: 'Moscow, Russia', coaches: ['Maxim Preobrazhenskiy', 'Alexey Soloviev'], players: ['Alexander Berdnikov', 'Corey Hall', 'Michael Johnson', 'Pavel Karsliev', 'Daniil Kuzmin', 'Kirill Prikhidni', 'Justin Rabackoff', 'Leonid Smotrov', 'Sergey Solnyshkov', 'Harrison "Big Jerry" Stanton', 'Jameson Stanton', 'Edilberto Vasquez'], staff: ['Gabe Cossio', 'Maykon Freitas', 'Kyle Gray', 'Michelle Hara', 'Darren Hara', 'Trevor Hart', 'Evgeniya Kvitman', 'Pedro Perez', 'Alexander Tarando'] },
  { key: 'damage', name: 'Tampa Bay Damage', home: 'Tampa, Florida', coaches: ['Kevin Bredthauer'], players: ['Christos Botsolas', 'Keith Brown', 'Chad Busiere', 'Jacob Edwards', 'Alex Goldman', 'Daniel Holliday', 'Christopher Horn', 'Mark Ireland', 'Marcello Margott', 'Chris Schehr', 'Bryan Smith'], staff: ['Joey Blute', 'Erica Holliday', 'Geoffrey Knapp', 'Jasper Long', 'Daniel Moore', 'Clayton Nichols', 'Michael Sola', 'Samuel Spears', 'Kevin Sullivan'] },
  { key: 'impact', name: 'Edmonton Impact', home: 'Edmonton, Alberta', coaches: ['Zane Yachimec', 'Bart Yachimec'], players: ['Brandon Cornell', 'Justin Cornell', 'Chad George', 'Tyler Harmon', 'Conner Kelley', 'Nicholas Leival', 'Tyler Panlilio', 'John Parrish', 'Timothy "Rainey" Stanczak', 'Dalton Vanderbyl', 'Zachary Yachimec'], staff: ['David Bains'] },
  { key: 'ranger', name: 'Ranger Warsaw', home: 'Warsaw, Poland', coaches: ['Slawomir Pacek'], players: ['Jakub Bielski', 'Kacper Dziedziczak', 'Franciszek Kryj', 'Michał Kuśmierczyk', 'Marek Ozog', 'Jacek Parczewski', 'Truls Parsson', 'Maciej Pasternak'], staff: ['Joanna Kryj', 'Bartosz Kryj', 'Arek Sroka', 'Dawid Żłobiński'] },
  // Bracket B
  { key: 'heat', name: 'Houston Heat', home: 'Houston, Texas', coaches: ['Christopher Jansen'], players: ['Austin Bufton', 'Ronnie Dizon', 'Mikhail Knyazev', 'Cody Mickowski', 'Ryan Moorhead', 'Connor Nelson', 'Andres Ramos Saldana'], staff: ['Jonathan Adkins', 'Alan Bufton', 'Jonathan Krenzer', 'Aldrin Mota', 'Agatha Pickett', 'Paul Pickett', 'Kayden Pike', 'Milton Rivera', 'Avery Snowden', 'Hal Spears'] },
  { key: 'aftermath', name: 'Perris ASG Aftermath', home: 'Perris, California', coaches: ['Richard Loughran'], players: ['Eric Arrieta', 'Zack Carter', 'Jeremy Doan', 'Angel Frutos', 'Grayson Gladstone', 'James Green', 'Stephen Mazurek', 'Devon Stuart', 'Julian Velazquez', 'Cody Woodruff'], staff: ['Cody Herron-Webb', 'Jacob Jones', 'Stephen Mazurek', 'Brian Stuart', 'Wayne Woodruff', 'Karen Woodruff', 'Randy Zamaria', 'Blake Zamaria'] },
  { key: 'infamous', name: 'Detroit Infamous', home: 'Chicago, Illinois', coaches: ['Travis Lemanski', 'Edward Tomao'], players: ['Nathan Aboulhosn', 'Kyle Bowen', 'Ryan Hall', 'Jonah Jamroz', 'Zack Patient', 'Trevor Resar', 'Kevin Rudulph', 'Dany Schonauer', 'Sam Silberg', 'Rob Velez'], staff: [] },
  { key: 'ltf', name: 'LTF', home: 'Marseille, France', coaches: ['Sebastien Duvivier'], players: ['Jeremy Azoulay', 'Logan Blaise', 'Charly Caillard', 'Ethan Duvivier', 'Christophe Fernandez', 'Max Guyard', 'Kevin Lecan', 'Rey Mathieu'], staff: ['Eric Blaise'] },
  { key: 'fit', name: 'PaintballFIT', home: 'Waxahachie, Texas', coaches: ['Casey Harris', 'Johnny Luckau'], players: ['Jonathan Chavez', 'Cyrus Garringer', 'Jacob Johnson', 'Tyler "Colt" Luckau', 'Trenton Mason-Salinas', 'Jacob Sebaugh', 'Scott Stewart'], staff: ['Richard Adickes', 'William Blain', 'Charles Latham', 'Amber Palmer', 'Everleigh Privett', 'Jory Privett', 'Jackson Talbert'] },
  // Bracket C
  { key: 'xfactor', name: 'San Antonio X-Factor', home: 'San Antonio, Texas', coaches: [], players: ['Cody Bayless', 'William "Billy" Bernacchia III', 'Carlos "Ceelos" Cortes', 'TJ Danner', 'Thomas Guest', 'Matt Jackson', 'Mykel Kovar', 'Alex Martinez', 'Demetrius Ninios', 'Colt Roberts'], staff: ['Oscar Acevedo', 'Ryan Brand', 'Victor Gamboa', 'Anthony Hirschfield', 'Macie Nolen', 'Sage Nolen', 'Michael Reed', 'David Rosa', 'Jeffrey Waechter', 'Kelson Walker', 'Kenny Walker', 'Dixon Yang'] },
  { key: 'junglecats', name: 'Atlanta Jungle Cats', home: 'Atlanta, Georgia', coaches: ['Michael Bianca'], players: ['Justin Bailey', 'Joey Dipolito', 'Michael McGowan', 'Joseph Oller', 'Aaron Pate', 'Alexander Povilaitis', 'Aaron Rios', 'Aaron Smith', 'Davis Stephens', 'Ronny Tiner'], staff: ['Willi Cohen', 'Nicholas Gibson', 'Cameron Heinen', 'Alex Hicks', 'Joshua Milligan', 'Chris Powers', 'Katelynn Romines', 'Kaeli Smith'] },
  { key: 'tppcrew', name: 'Puerto Rico tppcrew', home: 'Rio Grande, Puerto Rico', coaches: ['Francisco Acevedo'], players: ['Kariel Concepcion', 'Raymundo Del Rosario', 'JC Maldonado', 'Loys Rafael', 'Kaleed Ramirez García', 'Julian Reyes', 'Yaziel Rios', 'Amin Rodriguez', 'Carlos Santiago', 'Adrian Santiago Torres'], staff: ['Jose Centeno Ortiz', 'Luis Colon', 'Kevin Juarbe', 'Yivelisse Lopez', 'Omar Martinez', 'Oscar Reyes', 'David Rosario', 'Carlos Santiago Cruz'] },
  { key: 'arsenal', name: 'TonTon Arsenal', home: '', coaches: ['Pascal Hausser'], players: ['Peter Anfossi', 'Ben Carroll', 'Fabrice Colombo', 'Axel Gaudin', 'Adrien Krompholtz', 'Thomas Portier', 'Thomas Szpytma', 'Hugo Verhaeghe'], staff: ['Eric Callender', 'Matt Foreman', 'Olivier Gaudin', 'Tyler Gonzales', 'Collin Laster', 'Daniel Pelkey', 'Cameron Pelkey'] },
  { key: 'aftershock', name: 'Chicago Aftershock', home: 'Chicago, Illinois', coaches: ['Todd Adamson', 'Jason Stancel'], players: ['Mark Frans', 'Mason Hinds', 'Ryan Hoskinson', 'Jet Isidro', 'Jared Lackey', 'Michael Rojas', 'Daniela Rojas', 'Joseph Rooney', 'Maxim Stancel'], staff: ['Thomas Boyer', 'Clayton Oconnell', 'Thomas Surratt'] },
  // Bracket D
  { key: 'ala', name: 'ALA Warsaw', home: 'Warsaw, Poland', coaches: [], players: ['Quentin Duchene', 'Zbyszek Piotrowski', 'Marcin Polec', 'Michal Sokolowski', 'Marek Sokolowski', 'Dawid Staniaszek', 'Szymon Wierzbicki', 'Franek Wierzbicki'], staff: ['Wojtek Krenc', 'Adam Piotrowski'] },
  { key: 'dynasty', name: 'San Diego Dynasty', home: 'San Diego, California', coaches: ['Junior Brown', 'Kyle Spicka'], players: ['Arturo Andrade', 'Archie Barnes', 'Joe Barrett', 'Kyle Barry', 'Alex Fraige', 'Harrison Frye', 'Ryan Greenspan', 'Stephen Omara', 'Yosh Rau', 'Michael Urena', 'Eliot Weaver', 'Blake Yarber'], staff: ['Allen Beech', 'Mark Dale', 'Mark Gibbs', 'Joel Hayward', 'Joseph Konopinski', 'Sarah Lyon', 'Chris Sawtelle', 'Rob Schupp', 'Richard Weaver'] },
  { key: 'ironmen', name: 'Los Angeles Ironmen', home: 'San Diego, California', coaches: ['Michael Paxson', 'Shane Pestana'], players: ['Caleb Abuhl', 'CJ Canter', 'Patrick Kraft', 'Christopher Lennon', 'Avery Nguyen', 'Kyle Nicholaou', 'Alex Rosati', 'Henry Sentz', 'Jesse Stephens'], staff: ['Allison Cook', 'Debi Kenny', 'Cliff Peterson', 'Billy Wing'] },
  { key: 'distortion', name: 'Chicago Distortion', home: 'Crete, Illinois', coaches: ['John Iannucci'], players: ['Nikolao Asabedo', 'Matthew Askren', 'Jackson Blue', "Alex D'Acquisto", 'Lance Grewell', 'Andrew Malsam', 'Jeren Perez', 'Nate Roberts', 'Gunther Stumpf', 'Michael Unger', 'Kevin Wenck'], staff: ['Juan Bermudez', 'Daniel Cenci', 'Brian Goniwicha', 'Caitlyn Harrison', 'Chris Harrison', 'Stephen Iovino', 'Nathanael Kesteleyn', 'Theodore Mlodzik', 'Rickie Smith', 'Christel Weltzin'] },
  { key: 'collision', name: 'Los Angeles Collision', home: 'Los Angeles, California', coaches: ['Michael Hinman'], players: ['Lucas Alindajao', 'Francis Antetomaso', 'Jordan Boyum', 'Ethan Jose Castro', 'Evan Middleton', 'Daniel Park', 'Guillermo Ramirez', 'Lucas Tamura', 'Brandon Trujillo'], staff: ['Matthew Bandow', 'Nathaniel Medeiros', 'Brent Nielsen', 'Mike Tamura'] },
  // Bracket E
  { key: 'hurricanes', name: 'CK Hurricanes', home: 'Dallas, Texas', coaches: ['Justin Spencer'], players: ['Andrew "Drew" Bell', 'Sam Brinkman', 'Michael Brown', 'Logan Dyer', 'Duran Martinez', 'Jake Raffield', 'Shon Saucedo', 'Kaito Warner'], staff: ['John Brinkman', 'Gerald Garcia', 'Brian Rosenthal', 'Jel Stewart', 'Quinton Weidman'] },
  { key: 'seadogs', name: 'Royal City Seadogs', home: 'Kitchener, Ontario', coaches: ['Dave Chong', 'Devin Strickler'], players: ['Jarrett Bissonette', 'Nick Campbell', 'Ryan Chantler', 'Cody Chong', 'Austin Kaus', 'Clayton Rizzardo', 'Shayne Salmon', 'Conor Smith', 'Derrick Weltz'], staff: ['Morgan Hale', 'Dustin Holst', 'Adam Horne'] },
  { key: 'uprising', name: 'Seattle Uprising', home: 'Seattle, Washington', ours: true, coaches: ['Dustin Cort', 'Tyler Michaud'], players: ['Graham Arnold', 'Alexander Borromeo', 'Ben Challenger', 'Joel Eaton', 'Alec Holland', 'Shane Howe', 'Nathan Schroeder', 'Cole Scott', 'Austin Woodward'], staff: ['Don Buckner', 'Keith Goldsmith', 'Jimmy Hickey', 'Spencer Klein', 'Lucas Sylvester', 'Jimmy Vuong'] },
  { key: 'leverage', name: 'New Jersey Leverage', home: 'Old Bridge, New Jersey', coaches: ['Christopher Fermoselle'], players: ['Travis Baskin', 'Chris Caputo', 'Alfred De Los Santos', 'Scott Graham', 'Zach Moran', 'Ricky Moran', 'Gilbert Sakaguchi', 'Christopher Sanborn'], staff: ['Eric Callender', 'Johnny Christ', 'Gianluca Locicero', 'Massimo Locicero', 'Robert Panarella', 'Mike Sparacio', 'Kris Strazza', 'William Waines', 'Derek Weigel', 'Richard Yost'] },
  { key: 'xtreme', name: 'New York Xtreme', home: 'New York', coaches: ['Dale Erno'], players: ['Frederic Berkley', 'Ray Buco', 'Josh Calleja', 'Jared Cester', 'Shawn Demers', 'Charles Givens', 'Shahyar "Harris" Hussain', 'Sebastian Ivan Lopez', 'Jose Navarro', 'Timmy Roberts', 'Josh Taylor', 'Chris Tiru'], staff: ['Brian Demers', 'Christopher Dvorscak'] },
];

const GROUPS: Array<[string, string[]]> = [
  ['Bracket A', ['legion', 'damage', 'impact', 'ranger']],
  ['Bracket B', ['heat', 'aftermath', 'infamous', 'ltf', 'fit']],
  ['Bracket C', ['xfactor', 'junglecats', 'tppcrew', 'arsenal', 'aftershock']],
  ['Bracket D', ['ala', 'dynasty', 'ironmen', 'distortion', 'collision']],
  ['Bracket E', ['hurricanes', 'seadogs', 'uprising', 'leverage', 'xtreme']],
];

/** Sunday rounds from PBLeagues: [round, team, score, opponent, score]. */
const PLAYOFFS: Array<[string, string, number, string, number]> = [
  ['Ocho-finals', 'dynasty', 6, 'hurricanes', 4],
  ['Ocho-finals', 'xfactor', 6, 'junglecats', 0],
  ['Ocho-finals', 'heat', 5, 'aftermath', 4],
  ['Ocho-finals', 'seadogs', 5, 'ala', 2],
  ['Quarterfinals', 'legion', 6, 'dynasty', 4],
  ['Quarterfinals', 'xfactor', 3, 'ranger', 2],
  ['Quarterfinals', 'damage', 3, 'heat', 1],
  ['Quarterfinals', 'impact', 6, 'seadogs', 0],
  ['Semifinals', 'legion', 5, 'xfactor', 4],
  ['Semifinals', 'impact', 6, 'damage', 5],
  ['Final', 'impact', 8, 'legion', 2],
];

const PLACES = ['impact', 'legion', 'damage', 'xfactor', 'ranger', 'heat', 'dynasty', 'seadogs', 'ala', 'hurricanes', 'aftermath', 'junglecats'];

export const WC26_TOUR_ID = 'worldcup-2026-pro';
export const WC26_LAYOUT_ID = 'worldcup-2026';
const tid = (key: string) => 'wc26-' + key;
const nameOf = (key: string) => TEAMS.find((t) => t.key === key)!.name;
const ordinal = (n: number) => n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');

export function worldCup2026Notes(): string {
  const lines = [
    'Pro X-Ball, 24 teams, 5 prelim brackets (from PBLeagues event 9322). ' + LAYOUT_NOTE,
    'Champion: Edmonton Impact. Final: Edmonton Impact 8, Red Legion 2.',
    '',
    'Places: ' + PLACES.map((k, i) => `${ordinal(i + 1)} ${nameOf(k)}`).join(', ') + '.',
    '',
    'Brackets:',
    ...GROUPS.map(([name, keys]) => `${name}: ${keys.map(nameOf).join(', ')}`),
    '',
    'Sunday rounds:',
    ...PLAYOFFS.map(([round, a, sa, b, sb]) => `${round}: ${nameOf(a)} ${sa}, ${nameOf(b)} ${sb}`),
  ];
  return lines.join('\n');
}

export function worldCup2026Tournament(): Tournament {
  const teams: Team[] = TEAMS.map((t) => ({
    id: tid(t.key),
    name: t.name,
    home: t.home || undefined,
    ours: t.ours || undefined,
    players: t.players.map((name, i) => ({ id: `${tid(t.key)}-p${i + 1}`, number: '', name })),
    coaches: t.coaches,
    staff: t.staff,
  }));
  const round = (name: string): Bracket => ({
    id: 'wc26-' + name.toLowerCase().replace(/[^a-z]/g, ''),
    name,
    kind: 'sunday',
    teamIds: [...new Set(PLAYOFFS.filter((p) => p[0] === name).flatMap((p) => [tid(p[1]), tid(p[3])]))],
  });
  const brackets: Bracket[] = [
    ...GROUPS.map(([name, keys], i): Bracket => ({ id: 'wc26-b' + i, name, kind: 'prelim', teamIds: keys.map(tid) })),
    round('Ocho-finals'),
    round('Quarterfinals'),
    round('Semifinals'),
    round('Final'),
  ];
  const now = Date.now();
  return { id: WC26_TOUR_ID, name: 'World Cup 2026', division: 'Pro X-Ball', layoutId: WC26_LAYOUT_ID, teams, brackets, createdAt: now, updatedAt: now };
}

/**
 * One half of the 2026 World Cup field, traced from the NXL map (Dec 12): [type, x, y, rot, orientation, name].
 * Names are Goldy's (Dec 12): the yellow tower is the Maya near the Doritos; the Dorito brick is the brick on
 * the 50 with pins beside it; the middle brick (also called the snake brick) is the other brick on the 50;
 * the center wedge is the big wedge near the snake and the middle brick.
 * The other half is its mirror across the 50; bunkers on the 50 (x = 75) aren't mirrored.
 */
const HALF: HalfRow[] = [
  // Dorito side
  ['dorito', 22, 24, 0], ['babydorito', 37.5, 19, 270], ['dorito', 50, 14.5, 270], ['dorito', 66.5, 14.5, 270],
  ['maya', 51, 29, 0, 'upright', 'Yellow tower'], ['maya', 32, 50, 0], ['can', 12, 35, 0, 'upright', 'Dallas'], ['can', 60, 47.5, 0], ['pin', 72, 50, 0],
  // Back of the field
  ['brick', 12, 60, 90, 'upright'], ['temple', 12, 81, 0, 'upright', 'God'], ['temple', 22, 97.5, 0],
  // Middle and the angled snake beams
  ['miniwall', 40.5, 70, 90], ['giantwedge', CENTER_WEDGE.x, CENTER_WEDGE.y, CENTER_WEDGE.rot, CENTER_WEDGE.orientation, 'Center wedge'],
  ['snake', 44, 77.5, 56], ['snake', 50, 86.5, 56], ['wedge', 55, 92, 0, 'lying'], ['snake', 64.5, 95, 33], ['miniwall', 69.5, 101, 90],
  // Snake side
  ['snake', 30, 99.5, 0], ['snake', 40, 99.5, 0], ['brick', 38.5, 103, 90, 'upright'], ['clover', 54, 103.5, 0],
  // On the 50
  ['pin', 75, 28, 0], ['giantbrick', 75, 42, 90, 'upright', 'Dorito brick'], ['giantbrick', 75, 67, 90, 'upright', 'Middle brick'], ['pin', 75, 88, 0], ['snake', 75, 99.5, 0],
];

const LAYOUT_NOTE = 'Field layout traced from the NXL map, so bunker spots are close but not exact.';

/** The layout as first traced: what older copies hold, and where the ids and names come from. */
const TRACED = (): PlacedBunker[] => mirrorHalf(HALF, 'wc26b');
/** Goldy's own build of it, the same one Field Day has as its example (Goldy, Dec 24: one World Cup 2026 in both). */
const BUILT = worldCup2026Build as PlacedBunker[];

export function wc26Bunkers(): PlacedBunker[] {
  return matchBuild(TRACED(), TRACED(), BUILT);
}

function newLayout(): Layout {
  const now = Date.now();
  return {
    id: WC26_LAYOUT_ID,
    name: 'World Cup 2026',
    createdAt: now,
    updatedAt: now,
    savedAt: now,
    bunkers: wc26Bunkers(),
    zones: [],
    event: { name: 'NXL World Cup', place: 'Kissimmee, FL', start: '2026-11-11', end: '2026-11-15', notes: worldCup2026Notes() },
  };
}

/** Fills in the World Cup 2026 layout on devices that got the empty one. A layout someone already drew on is left alone. */
export async function fillWorldCup2026Layout(): Promise<void> {
  const l = await loadLayout(WC26_LAYOUT_ID);
  if (!l || l.bunkers.length) return;
  const notes = l.event?.notes?.replace('Field layout not drawn yet.', LAYOUT_NOTE);
  await saveLayout({ ...l, bunkers: wc26Bunkers(), event: l.event ? { ...l.event, notes } : l.event, updatedAt: Date.now() });
}

/** Goldy's names for bunkers (Dec 12), added to a layout that's already there. A bunker someone named is left alone. */
export async function nameWorldCup2026Bunkers(): Promise<void> {
  const l = await loadLayout(WC26_LAYOUT_ID);
  if (!l?.bunkers.length) return;
  const named = TRACED().filter((b) => b.name);
  let changed = false;
  const bunkers = l.bunkers.map((b) => {
    const n = !b.name && named.find((x) => x.typeId === b.typeId && Math.abs(x.x - b.x) < 0.5 && Math.abs(x.y - b.y) < 0.5);
    if (!n) return b;
    changed = true;
    return { ...b, name: n.name };
  });
  if (changed) await saveLayout({ ...l, bunkers, updatedAt: Date.now() });
}

/**
 * The Doritos moved to fit the NXL map after the Dorito (6'0") and baby Dorito (4'8") were resized
 * (Goldy, Dec 12): the old spots, as [type, x, y], and where each now sits (the same order as HALF).
 */
const OLD_DORITOS: Array<[string, number, number]> = [['dorito', 25, 23], ['babydorito', 38, 18.5], ['dorito', 50, 14], ['dorito', 66, 14]];

/** Moves the Doritos of a World Cup 2026 layout already on the device to their refitted spots. One someone moved is left alone. */
export async function fitWorldCup2026Doritos(): Promise<void> {
  const l = await loadLayout(WC26_LAYOUT_ID);
  if (!l?.bunkers.length) return;
  const spots = HALF.slice(0, OLD_DORITOS.length).map(([, x, y]) => [x, y] as const);
  let changed = false;
  const bunkers = l.bunkers.map((b) => {
    const i = OLD_DORITOS.findIndex(([t, x, y]) => t === b.typeId && Math.abs(y - b.y) < 0.01 && (Math.abs(x - b.x) < 0.01 || Math.abs(150 - x - b.x) < 0.01));
    if (i < 0) return b;
    changed = true;
    const [x, y] = spots[i];
    return { ...b, x: b.x > 75 ? 150 - x : x, y };
  });
  if (changed) await saveLayout({ ...l, bunkers, updatedAt: Date.now() });
}

/** Moves a World Cup 2026 layout already on the device onto Goldy's own build (Dec 24). Names, plans, and every id stay; a bunker someone moved stays where they put it. */
export async function matchWorldCup2026(): Promise<void> {
  const l = await loadLayout(WC26_LAYOUT_ID);
  if (!l?.bunkers.length) return;
  const bunkers = matchBuild(l.bunkers, TRACED(), BUILT);
  if (bunkers !== l.bunkers) await saveLayout({ ...l, bunkers, updatedAt: Date.now() });
}

/** Lays the Center wedge down on a World Cup 2026 layout already on the device (Goldy, Dec 20). One someone changed is left alone. */
export async function layWorldCup2026CenterWedge(): Promise<void> {
  const l = await loadLayout(WC26_LAYOUT_ID);
  if (!l?.bunkers.length) return;
  const bunkers = layCenterWedge(l.bunkers);
  if (bunkers !== l.bunkers) await saveLayout({ ...l, bunkers, updatedAt: Date.now() });
}

/** Adds the filled-in 2026 World Cup tournament and its (not yet drawn) layout, once. */
export async function seedWorldCup2026(): Promise<void> {
  if (!(await loadLayout(WC26_LAYOUT_ID))) await saveLayout(newLayout());
  const tours = await loadTournaments();
  if (!tours.some((t) => t.id === WC26_TOUR_ID)) await saveTournament(worldCup2026Tournament());
}
