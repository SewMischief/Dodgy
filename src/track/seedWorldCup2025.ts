import type { Bracket, Game, Team, Tournament } from './types';
import { loadTournaments, saveTournament } from './store';

/**
 * The 2025 NXL World Cup, Pro X-Ball (Nov 12-16, 2025, Kissimmee), from the public PBLeagues event 8928: the 24 Pro
 * rosters, the Sunday rounds, the final places, and our own prelim games. PBLeagues names no prelim brackets for this
 * event and shows no jersey numbers, so those are left out. Added once; its event is made by src/events/seed2025.ts.
 */

type Raw = { key: string; name: string; home: string; coaches: string[]; players: string[]; staff: string[]; ours?: boolean };

const TEAMS: Raw[] = [
  {"key": "tampa-bay-damage", "name": "Tampa Bay Damage", "home": "Tampa, Florida", "coaches": ["Kevin Bredthauer"], "players": ["Christos Botsolas", "Keith Brown", "Cj Canter", "Jason Edwards", "Jacob Edwards", "Alex Goldman", "Daniel Holliday", "Christopher Horn", "Mark Ireland", "Marcello Margott", "Chris Schehr"], "staff": ["Joey Blute", "Chad Busiere", "Erica Holliday", "Daniel Moore"]},
  {"key": "paintballfit", "name": "PaintballFIT", "home": "Waxahachie, Texas", "coaches": ["Casey Harris"], "players": ["Jonathan Chavez", "Cyrus Garringer", "Jacob Johnson", "Tyler Luckau", "Trenton Mason-Salinas", "Jacob Sebaugh", "Scott Stewart"], "staff": ["Richard Adickes", "Isaiah Harger", "Chris Isaacs", "Hadley Korsman", "J.D. Luckau", "Sarah Luckau", "Johnny Luckau", "Jory Privett", "Lacy Urban", "Jay Urban"]},
  {"key": "san-antonio-x-factor", "name": "San Antonio X-Factor", "home": "San Antonio, Texas", "coaches": ["Ryan Brand", "Dixon Yang"], "players": ["Cody Bayless", "William (Billy) Bernacchia", "Carlos Cortes", "Tj Danner", "Nico Hyde", "Matt Jackson", "Alex Martinez", "Archie Montemayor", "Demetrius Ninios", "Colt Roberts"], "staff": []},
  {"key": "tonton-fsu", "name": "TonTon FSU", "home": "Austin", "coaches": ["Pascal Hausser"], "players": ["Fabrice Colombo", "Konstantin Fedorov", "Mark Frans", "Axel Gaudin", "Jeronimo Patino Benavent", "Thomas Szpytma", "Hugo Verhaeghe"], "staff": ["Mark Frans", "Olivier Gaudin", "Dylan Geyer", "Logan Preshong", "Randy Zamaria", "Brady Zamaria", "Blake Zamaria"]},
  {"key": "red-legion", "name": "Red Legion", "home": "Moscow, Russia", "coaches": ["Maxim Preobrazhenskiy", "Alexey Soloviev"], "players": ["Alexander Berdnikov", "Michael Johnson", "Pavel Karsliev", "Daniil Kuzmin", "Sebastian Ivan Lopez", "Kirill Prikhidni", "Justin Rabackoff", "Leonid Smotrov", "Jameson Stanton", "Edilberto Vasquez"], "staff": ["Kyle Gray", "Evgeniya Kvitman"]},
  {"key": "edmonton-impact", "name": "Edmonton Impact", "home": "Edmonton, Alberta", "coaches": ["David Bains", "Zane Yachimec"], "players": ["Justin Cornell", "Brandon Cornell", "Tyler Harmon", "Nicholas Leival", "Tyler Panlilio", "Timothy Stanczak", "Michael Urena", "Dalton Vanderbyl", "Zachary Yachimec", "Mike Zuppa"], "staff": ["Bart Yachimec"]},
  {"key": "breakout-spa", "name": "Breakout Spa", "home": "Spa, Belgium", "coaches": [], "players": ["Logan Blaise", "Jonathan Clerembot", "Quentin Duchene", "Baptiste Giger", "Dylan Hendrickx", "Axel Knauf", "Adrien Krompholtz", "Tristan Scheepers", "Claudio Schoonbroodt"], "staff": ["Eric Blaise", "Sebastien Boullen", "Lea Dieudonne", "Bjorn Gielen", "Jarne Gielen", "Laurent Hendrickx", "Yannick Hendrickx", "Els Robaer"]},
  {"key": "houston-heat", "name": "Houston Heat", "home": "Houston, Texas", "coaches": ["Patrick McKenna"], "players": ["Ronnie Dizon", "Jackson \"Noodle Knees\" Frey", "Chad George", "Mikhail Knyazev", "Cody Lapapa", "Samuel Monville", "Ryan Moorhead", "Andres Ramos Saldana", "John Soap Schappaugh", "Ryan Smith"], "staff": ["John Monville", "Chris Sciarini", "Randall Smith"]},
  {"key": "seattle-uprising", "name": "Seattle Uprising", "home": "Seattle, Washington", "coaches": ["Tyler Michaud"], "players": ["Graham Arnold", "Alexander Borromeo", "Joel Eaton", "Alec Holland", "Shane Howe", "Xavier Linn", "Ilia Pankov", "Jordan Rhodes", "Jonah Rodriguez", "Nathan Schroeder", "Austin Woodward"], "staff": ["Chelsea Brooks", "Dustin Cort", "Jimmy Hickey", "Aaron Ormrod", "Lucas Sylvester"], "ours": true},
  {"key": "los-angeles-ironmen", "name": "Los Angeles Ironmen", "home": "San Diego, California", "coaches": ["Michael Paxson", "Shane Pestana"], "players": ["Francis Antetomaso", "Garrett Baldwin", "Zakery Giger", "Thomas Guest", "Patrick Kraft", "Christopher Lennon", "Kyle Nicholaou", "Henry Sentz"], "staff": []},
  {"key": "leverage", "name": "Leverage", "home": "Old Bridge, New Jersey", "coaches": ["Christopher Fermoselle"], "players": ["Travis Baskin", "Chris Caputo", "Alfred De Los Santos", "Dominic DeVivo", "Brandon Domenico", "Zach Moran", "Ricky Moran", "Frankie Pasciuta", "Christopher Sanborn", "Steve Wojnicz"], "staff": []},
  {"key": "joy-division", "name": "Joy Division", "home": "Stockholm, Sweden", "coaches": ["Goran Ahs"], "players": ["Thomas Amdal", "Fabian Berggren", "Jesper Markusson", "Truls Parsson", "Carl Reppesgård", "Isak Roenningen", "Karl-Johan Samuelsson", "Adam Skoglund"], "staff": ["James Beadle", "Simone Calvo", "Jonathan Liljeblad", "Max Wakefield"]},
  {"key": "new-orleans-hurricanes", "name": "New Orleans Hurricanes", "home": "Dallas, Texas", "coaches": ["Matty Hotard", "Justin Spencer"], "players": ["Andrew Bell", "Michael Brown", "Daniel Camp", "Charles Dowden Vii", "Justin Hodges", "Stuart Ridgel", "Nic Rippel", "Jacob Searight", "Kaito Warner", "Ryan Williamson"], "staff": ["John Brinkman", "Brian Rosenthal"]},
  {"key": "infamous", "name": "Infamous", "home": "Chicago, Illinois", "coaches": ["Travis Lemanski", "Edward Tomao"], "players": ["Nathan Aboulhosn", "Tim Brusselback", "Ryan Hall", "Jonah Jamroz", "Andy Kopcok", "Zack Patient", "Trevor Resar", "Ryan Rodarte", "Kevin Rudulph", "Sam Silberg", "Rob Velez"], "staff": ["Steve Jamroz"]},
  {"key": "san-diego-dynasty", "name": "San Diego Dynasty", "home": "San Diego, California", "coaches": ["Michael Bianca", "Junior Brown"], "players": ["Arturo Andrade", "Joe Barrett", "Kyle Barry", "Troy Ericson", "Alex Fraige", "Harrison Frye", "Ryan Greenspan", "Yosh Rau", "Dany Schonauer", "Blake Yarber"], "staff": ["Allen Beech", "Mark Gibbs", "Derrick Isaacs", "Marcus Johnson", "Rawlin Johnson", "Antonio Millan", "Chris Sawtelle", "Rob Schupp", "Steven Segovia", "Justin Suarez", "Christopher Trigg", "Paul Vincent", "Celine Woiry"]},
  {"key": "baltimore-arsenal", "name": "Baltimore Arsenal", "home": "", "coaches": ["Christopher Jansen"], "players": ["Caleb Abuhl", "Archie Barnes", "Kyle Bowen", "Ben Carroll", "Cody Mickowski", "Stephen Omara", "Kyle Spicka", "Eliot Weaver"], "staff": ["Thomas Fore", "Cody Herron-Webb", "Dan Le", "Richard Loughran", "Allen Tate", "Richard Weaver"]},
  {"key": "ac-diesel", "name": "ac DIESEL", "home": "Dallas, Texas", "coaches": ["Joshua Bouchie", "Gregory Pauley"], "players": ["Mark Baginski", "Benjamin Heningburg", "Mark Johnson", "Clint Johnson", "Jared Lackey", "Duran Martinez", "Tyler Spiece", "Jesse Stephens"], "staff": []},
  {"key": "chicago-aftershock", "name": "Chicago Aftershock", "home": "Chicago, Illinois", "coaches": ["Todd Martinez", "Nichole McEvers"], "players": ["Nick Criscione", "Corey Hall", "Ryan Hoskinson", "Clayton Hughes", "Conner Kelley", "Trent Nitta", "John Parrish", "Alex Rodriguez"], "staff": ["Todd Adamson", "Francisco Turrubiartes"]},
  {"key": "nrg-elite", "name": "NRG Elite", "home": "Virginia Beach, Virginia", "coaches": ["Chris Robbins"], "players": ["Ethan Adams", "Matthew Askren", "Luis Betancourt", "Austin Bufton", "Monty Hills", "Corey Macon Walter", "Evan Manners", "Connor Nelson", "Brandon Portman", "Ryan Stephens", "Devon Stuart"], "staff": ["Alan Bufton", "Jonathan Krenzer"]},
  {"key": "lucky-15s-staffordshire", "name": "Lucky 15s Staffordshire", "home": "Trentham, United Kingdom", "coaches": ["James Green"], "players": ["Aidan Ball", "Thomas Carroll", "Mason Hinds", "Louis Koffi", "Nathan Pitt", "Spencer Tilbury", "Guy Wakefield", "Ethan Ward"], "staff": ["Ainsley Baddeley", "Matt Carver", "Mark Dale", "Dyfri Gobourn", "Katie Gobourn", "Leon Gobourn", "Ashleigh O'Toole", "Kieran Ride", "Graeme Smith", "Glenn Ward"]},
  {"key": "new-york-xtreme", "name": "New York Xtreme", "home": "New York", "coaches": ["Christopher Dvorscak"], "players": ["Nikolao Asabedo", "Jackson Blue", "Ray Buco", "Josh Calleja", "Charles Givens", "Will Hennessy", "Shahyar Hussain", "Codi Lembo", "Timmy Roberts", "Shon Saucedo", "Josh Taylor", "Chris Tiru"], "staff": []},
  {"key": "royal-city-seadogs", "name": "Royal City Seadogs", "home": "Kitchener, Ontario", "coaches": ["Devin Strickler"], "players": ["Jarrett Bissonette", "Nick Campbell", "Ryan Chantler", "Mark Gawlikowski", "Austin Kaus", "Clayton Rizzardo", "Dillon Rizzardo", "Shayne Salmon", "Conor Smith", "Kyle Theriault", "Derrick Weltz"], "staff": []},
  {"key": "asg-aftermath", "name": "ASG Aftermath", "home": "Perris", "coaches": ["Dave Chong", "Wayne Woodruff"], "players": ["Zack Carter", "Cody Chong", "Jeremy Doan", "Grayson Gladstone", "Stephen Mazurek", "Brandon Trujillo", "Julian Velazquez", "Cody Woodruff"], "staff": []},
  {"key": "papeletto-team", "name": "Papeletto Team", "home": "Rio de Janeiro, Brazil", "coaches": ["Seokhyon Han"], "players": ["Carlos Alves Filho", "Marcelo Amaral", "Jaime Barbosa Neto", "Jose Cardoso Filho", "Vinicius De Brito", "Marcio Decat", "Thiago Languinho", "Eric Lima", "Rafael Magalhaes", "Avery Nguyen", "Marcelo Rozental", "Marcos Valente"], "staff": ["Norberto Medeiros", "Yan Oliveira", "Robert Panarella"]},
];

/** [round, team, score, opponent, score, day, time]. Sunday rounds for everyone; prelims only for us. */
const GAMES: Array<[string, string, number, string, number, string, string]> = [
  ['Prelims', 'seattle-uprising', 5, 'infamous', 2, 'Thu 13 Nov', '9:00 AM'],
  ['Prelims', 'seattle-uprising', 3, 'nrg-elite', 2, 'Thu 13 Nov', '11:00 AM'],
  ['Prelims', 'seattle-uprising', 6, 'new-york-xtreme', 0, 'Fri 14 Nov', '8:00 AM'],
  ['Prelims', 'houston-heat', 3, 'seattle-uprising', 2, 'Sat 15 Nov', '9:55 AM'],
  ['Ocho-finals', 'tonton-fsu', 5, 'los-angeles-ironmen', 2, 'Sun 16 Nov', '7:00 AM'],
  ['Ocho-finals', 'tampa-bay-damage', 6, 'leverage', 0, 'Sun 16 Nov', '7:00 AM'],
  ['Ocho-finals', 'houston-heat', 3, 'seattle-uprising', 1, 'Sun 16 Nov', '8:00 AM'],
  ['Ocho-finals', 'san-antonio-x-factor', 8, 'joy-division', 2, 'Sun 16 Nov', '8:00 AM'],
  ['Quarterfinals', 'tonton-fsu', 5, 'red-legion', 4, 'Sun 16 Nov', '9:00 AM'],
  ['Quarterfinals', 'tampa-bay-damage', 3, 'edmonton-impact', 2, 'Sun 16 Nov', '9:00 AM'],
  ['Quarterfinals', 'paintballfit', 5, 'houston-heat', 4, 'Sun 16 Nov', '10:00 AM'],
  ['Quarterfinals', 'san-antonio-x-factor', 6, 'breakout-spa', 0, 'Sun 16 Nov', '10:00 AM'],
  ['Semifinals', 'paintballfit', 5, 'san-antonio-x-factor', 2, 'Sun 16 Nov', '11:45 AM'],
  ['Semifinals', 'tampa-bay-damage', 5, 'tonton-fsu', 4, 'Sun 16 Nov', '11:45 AM'],
  ['Final', 'tampa-bay-damage', 4, 'paintballfit', 2, 'Sun 16 Nov', '2:40 PM'],
];

const PLACES = ['tampa-bay-damage', 'paintballfit', 'san-antonio-x-factor', 'tonton-fsu', 'red-legion', 'edmonton-impact', 'breakout-spa', 'houston-heat', 'seattle-uprising', 'los-angeles-ironmen', 'leverage', 'joy-division'];

export const WC25_TOUR_ID = 'worldcup-2025-pro';
const tid = (key: string) => 'wc25-' + key;
const nameOf = (key: string) => TEAMS.find((t) => t.key === key)!.name;
const ordinal = (n: number) => n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');

export function worldCup2025Notes(): string {
  return [
    'Pro X-Ball, 24 teams (from PBLeagues event 8928). No field layout drawn.',
    'Champion: Tampa Bay Damage. Final: Tampa Bay Damage 4, PaintballFIT 2.',
    'Us: 3 and 1 in prelims (seed 9), lost the ocho-final to Houston Heat 3 to 1. Finished 9th.',
    '',
    'Places: ' + PLACES.map((k, i) => `${ordinal(i + 1)} ${nameOf(k)}`).join(', ') + '.',
  ].join('\n');
}

export function worldCup2025Tournament(): Tournament {
  const teams: Team[] = TEAMS.map((t) => ({
    id: tid(t.key),
    name: t.name,
    home: t.home || undefined,
    ours: t.ours || undefined,
    players: t.players.map((name, i) => ({ id: `${tid(t.key)}-p${i + 1}`, number: '', name })),
    coaches: t.coaches,
    staff: t.staff,
  }));
  const games: Game[] = GAMES.map(([round, a, sa, b, sb, day, time]) => ({ round, a: tid(a), b: tid(b), sa, sb, day, time }));
  const round = (name: string): Bracket => ({
    id: 'wc25-' + name.toLowerCase().replace(/[^a-z]/g, ''),
    name,
    kind: 'sunday',
    teamIds: [...new Set(GAMES.filter((g) => g[0] === name).flatMap((g) => [tid(g[1]), tid(g[3])]))],
  });
  const brackets: Bracket[] = [round('Ocho-finals'), round('Quarterfinals'), round('Semifinals'), round('Final')];
  // Made a little before 2026's, so "newest first" lists keep 2026 on top.
  const at = Date.UTC(2025, 10, 16);
  return { id: WC25_TOUR_ID, name: 'World Cup 2025', event: 'World Cup 2025', division: 'Pro X-Ball', teams, brackets, games, createdAt: at, updatedAt: at };
}

/** Adds the 2025 World Cup Pro tournament once. */
export async function seedWorldCup2025(): Promise<void> {
  const tours = await loadTournaments();
  if (!tours.some((t) => t.id === WC25_TOUR_ID)) await saveTournament(worldCup2025Tournament());
}
