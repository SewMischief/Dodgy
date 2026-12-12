import type { Match, Phase, Point, TeamKey, TrackEvent } from './types';
import { loadMatch, loadTournaments, saveMatch, saveTournament } from './store';
import { WC26_LAYOUT_ID, WC26_TOUR_ID } from './seedWorldCup2026';

/**
 * The first point of both early Sunday wild card matches at the 2026 World Cup, logged from the
 * MLPB broadcast commentary (Goldy, Dec 12). Spots are approximate. Players the commentators never
 * named are "Unknown": their ids aren't on the roster, so Track shows them as Unknown. The Jungle Cat who
 * traded with Guest wore #32 (Goldy, from the video), so he's on the roster as "Unknown" #32 until
 * someone knows his name (Build › Rosters).
 */

type Ev = Omit<TrackEvent, 'id'>;
const P = (team: string, i: number) => `wc26-${team}-p${i}`;
const UNKNOWN = (team: string, i: number) => `wc26-${team}-unknown${i}`;

const move = (phase: Phase, beat: number, team: TeamKey, player: string, path: number[]): Ev => ({
  phase,
  beat,
  kind: 'move',
  team,
  player,
  x: path[path.length - 2],
  y: path[path.length - 1],
  path,
});
const out = (phase: Phase, beat: number, team: TeamKey, player: string, x: number, y: number, by?: string): Ev => ({
  phase,
  beat,
  kind: 'out',
  team,
  player,
  x,
  y,
  ...(by ? { by: { team: team === 'A' ? 'B' : 'A', player: by }, cause: 'Shot' } : {}),
});
const aim = (phase: Phase, beat: number, team: TeamKey, player: string, x: number, y: number, tx: number, ty: number): Ev => ({ phase, beat, kind: 'aim', team, player, x, y, tx, ty });

/** The same point seen from the other end: every spot mirrored across the 50. */
const mirrored = (evs: Ev[]): Ev[] =>
  evs.map((e) => ({
    ...e,
    x: 150 - e.x,
    ...(e.path ? { path: e.path.map((v, i) => (i % 2 ? v : 150 - v)) } : {}),
    ...(e.tx !== undefined ? { tx: 150 - e.tx } : {}),
  }));

function point(id: string, lineupA: string[], lineupB: string[], beats: Point['beats'], evs: Ev[], sideA: 'left' | 'right' = 'left'): Point {
  return {
    id,
    sideA,
    lineupA,
    lineupB,
    beats,
    started: true,
    done: true,
    winner: 'A',
    cause: 'Buzzer',
    events: (sideA === 'right' ? mirrored(evs) : evs).map((e, i) => ({ ...e, id: `${id}-e${i}` })),
  };
}

function dynastyHurricanes(): Point {
  const FRYE = P('dynasty', 6), YARBER = P('dynasty', 12), GREENSPAN = P('dynasty', 7), OMARA = P('dynasty', 8), URENA = P('dynasty', 10);
  const RAFFIELD = P('hurricanes', 6), BELL = P('hurricanes', 1), UNK = UNKNOWN('hurricanes', 1), DYER = P('hurricanes', 4), BRINKMAN = P('hurricanes', 2);
  // Players sit behind their bunker (their own side). Facing is only set (by an aim) where the commentary says.
  return point('wc26-bc-dyn-p1', [FRYE, YARBER, GREENSPAN, OMARA, URENA], [RAFFIELD, BELL, UNK, DYER, BRINKMAN], [2, 2, 1], [
    // Breakout: Urena to Snake 4 with Omara behind him in Snake 3, Greenspan back center, Yarber up to the middle brick, Frye wide Dorito.
    move(0, 1, 'A', FRYE, [3.2, 46, 12, 34, 20, 24]),
    move(0, 1, 'A', YARBER, [3.2, 53, 30, 60, 55, 64, 71.5, 67]),
    // Yarber attacks the big Dorito brick from the middle brick.
    aim(0, 1, 'A', YARBER, 71.5, 67, 82, 52),
    move(0, 1, 'A', GREENSPAN, [3.2, 60, 8.5, 60]),
    move(0, 1, 'A', OMARA, [3.2, 67, 16, 90, 34, 101.5]),
    move(0, 1, 'A', URENA, [3.2, 74, 20, 94, 44, 101.5]),
    move(0, 1, 'B', RAFFIELD, [146.8, 74, 138, 34, 130, 24]),
    move(0, 1, 'B', BELL, [146.8, 67, 134, 52, 123, 50]),
    move(0, 1, 'B', UNK, [146.8, 60, 141.5, 60]),
    move(0, 1, 'B', DYER, [146.8, 53, 130, 94, 106, 101.5]),
    move(0, 1, 'B', BRINKMAN, [146.8, 46, 134, 90, 114, 101.5]),
    // The Hurricanes go heavy guns from the back center at the snake; Bell looks Dorito way.
    aim(0, 1, 'B', UNK, 141.5, 60, 44, 100),
    aim(0, 1, 'B', BELL, 123, 50, 113, 38),
    // Urena pops the top from Snake 4 and shoots Brinkman in their Snake 3 (Goldy, from the video).
    out(0, 2, 'B', BRINKMAN, 114, 101.5, URENA),
    // Urena comes past the 50, kills Bell (#20) at the tower, then Raffield on the D side.
    move(1, 1, 'A', URENA, [44, 101.5, 60, 101, 74, 102, 84, 101.5]),
    aim(1, 1, 'A', URENA, 84, 101.5, 96, 90),
    out(1, 2, 'B', BELL, 123, 50, URENA),
    out(1, 2, 'B', RAFFIELD, 130, 24, URENA),
    // Urena comes over the top of Dyer in the snake, then gets the last player: all five are his.
    move(2, 1, 'A', URENA, [84, 101.5, 96, 101.5, 103, 101.5]),
    out(2, 1, 'B', DYER, 106, 101.5, URENA),
    out(2, 1, 'B', UNK, 141.5, 60, URENA),
    // Drawn as if Dynasty started on the left; they actually started on the right (Goldy, from the video).
  ], 'right');
}

function xFactorJungleCats(): Point {
  const KOVAR = P('xfactor', 7), GUEST = P('xfactor', 5), DANNER = P('xfactor', 4), NINIOS = P('xfactor', 9), BERNACCHIA = P('xfactor', 2);
  const DIPOLITO = P('junglecats', 2), UNK1 = UNKNOWN('junglecats', 1), UNK2 = UNKNOWN('junglecats', 2), OLLER = P('junglecats', 4), SMITH = P('junglecats', 8);
  return point('wc26-bc-xf-p1', [KOVAR, GUEST, DANNER, NINIOS, BERNACCHIA], [DIPOLITO, UNK1, UNK2, OLLER, SMITH], [2, 2, 2], [
    // X Factor started on the left and the Jungle Cats on the right (Goldy, from the video).
    // Breakout: Bernacchia to Snake 4 with Kovar and Ninios behind him, Guest launches up to the middle brick, Danner back center.
    // Jungle Cats: Dipolito Dorito side, #32 in the middle, an unnamed back player, Oller and Smith snake side.
    move(0, 1, 'A', KOVAR, [3.2, 46, 14, 88, 36, 101.5]),
    move(0, 1, 'A', GUEST, [3.2, 53, 30, 62, 55, 64, 71.5, 67]),
    move(0, 1, 'A', DANNER, [3.2, 60, 8.5, 60]),
    move(0, 1, 'A', NINIOS, [3.2, 67, 14, 92, 27, 101.5]),
    move(0, 1, 'A', BERNACCHIA, [3.2, 74, 20, 94, 44, 101.5]),
    move(0, 1, 'B', DIPOLITO, [146.8, 74, 138, 34, 130, 24]),
    move(0, 1, 'B', UNK1, [146.8, 67, 134, 52, 123, 50]),
    move(0, 1, 'B', UNK2, [146.8, 60, 141.5, 60]),
    move(0, 1, 'B', OLLER, [146.8, 53, 134, 90, 114, 101.5]),
    move(0, 1, 'B', SMITH, [146.8, 46, 130, 94, 106, 101.5]),
    // Ninios, in the snake, sends paint over toward the Dorito side.
    aim(0, 1, 'A', NINIOS, 27, 101.5, 41, 89),
    // Guest shoots Smith out of Snake 4.
    out(0, 2, 'B', SMITH, 106, 101.5, GUEST),
    // A kill from the Aloha tower takes Dipolito (shooter not named).
    out(1, 1, 'B', DIPOLITO, 130, 24),
    // #32 counters up the middle at Guest; Guest comes around the other way and they trade. The back player shifts to the Dorito side (Goldy's best guess).
    move(1, 2, 'B', UNK1, [123, 50, 104, 58, 88, 62]),
    move(1, 2, 'A', GUEST, [71.5, 67, 72, 61, 76, 61]),
    move(1, 2, 'B', UNK2, [141.5, 60, 140, 46, 141.5, 35]),
    out(1, 2, 'B', UNK1, 88, 62, GUEST),
    out(1, 2, 'A', GUEST, 76, 61, UNK1),
    // Bernacchia runs the snake, shoots Oller, then hits the back player, now Dorito side, cross-field (Goldy, from the video).
    move(2, 1, 'A', BERNACCHIA, [44, 101.5, 70, 101.5, 96, 101.5, 110, 101.5]),
    out(2, 1, 'B', OLLER, 114, 101.5, BERNACCHIA),
    out(2, 2, 'B', UNK2, 141.5, 35, BERNACCHIA),
  ]);
}

function match(id: string, a: string, b: string, p: Point): Match {
  const now = Date.now();
  return {
    id,
    key: id,
    tournamentId: WC26_TOUR_ID,
    layoutId: WC26_LAYOUT_ID,
    teamA: 'wc26-' + a,
    teamB: 'wc26-' + b,
    pitA: p.sideA,
    points: [p],
    timeoutsA: 0,
    timeoutsB: 0,
    label: 'Wild card, point 1 (from the broadcast)',
    createdAt: now,
    updatedAt: now,
  };
}

/** Adds the two broadcast points once. A copy that's already there (maybe edited) is left alone. */
const JC32 = { id: UNKNOWN('junglecats', 1), number: '32', name: 'Unknown' };

export async function seedWorldCup2026Points(): Promise<void> {
  // Jersey numbers Goldy read off the video (Dec 12): Drew Bell wore #20. Numbers typed in already are kept.
  const tour = (await loadTournaments()).find((t) => t.id === WC26_TOUR_ID);
  if (tour) {
    const teams = tour.teams.map((t) => {
      if (t.id === 'wc26-junglecats' && !t.players.some((p) => p.id === JC32.id)) return { ...t, players: [...t.players, JC32] };
      if (t.id === 'wc26-hurricanes') return { ...t, players: t.players.map((p) => (p.id === P('hurricanes', 1) && !p.number ? { ...p, number: '20' } : p)) };
      return t;
    });
    await saveTournament({ ...tour, teams, updatedAt: Date.now() });
  }
  const list = [match('wc26-bc-dyn-hur', 'dynasty', 'hurricanes', dynastyHurricanes()), match('wc26-bc-xf-jc', 'xfactor', 'junglecats', xFactorJungleCats())];
  for (const m of list) if (!(await loadMatch(m.id))) await saveMatch(m);
}
