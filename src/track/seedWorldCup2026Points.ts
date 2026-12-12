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

function point(id: string, lineupA: string[], lineupB: string[], beats: Point['beats'], evs: Ev[]): Point {
  return {
    id,
    sideA: 'left',
    lineupA,
    lineupB,
    beats,
    started: true,
    done: true,
    winner: 'A',
    cause: 'Buzzer',
    events: evs.map((e, i) => ({ ...e, id: `${id}-e${i}` })),
  };
}

function dynastyHurricanes(): Point {
  const FRYE = P('dynasty', 6), YARBER = P('dynasty', 12), GREENSPAN = P('dynasty', 7), OMARA = P('dynasty', 8), URENA = P('dynasty', 10);
  const RAFFIELD = P('hurricanes', 6), BELL = P('hurricanes', 1), UNK = UNKNOWN('hurricanes', 1), DYER = P('hurricanes', 4), BRINKMAN = P('hurricanes', 2);
  return point('wc26-bc-dyn-p1', [FRYE, YARBER, GREENSPAN, OMARA, URENA], [RAFFIELD, BELL, UNK, DYER, BRINKMAN], [2, 2, 1], [
    // Breakout: Urena to the snake with Omara behind him, Greenspan back center, Yarber up the middle, Frye wide Dorito.
    move(0, 1, 'A', FRYE, [3.2, 46, 14, 34, 24, 26]),
    move(0, 1, 'A', YARBER, [3.2, 53, 20, 50, 29, 52]),
    move(0, 1, 'A', GREENSPAN, [3.2, 60, 14, 60]),
    move(0, 1, 'A', OMARA, [3.2, 67, 16, 88, 34, 98]),
    move(0, 1, 'A', URENA, [3.2, 74, 20, 92, 44, 98]),
    move(0, 1, 'B', RAFFIELD, [146.8, 74, 135, 40, 125, 26]),
    move(0, 1, 'B', BELL, [146.8, 67, 130, 55, 118, 52]),
    move(0, 1, 'B', UNK, [146.8, 60, 136, 62]),
    move(0, 1, 'B', DYER, [146.8, 53, 128, 92, 106, 98]),
    move(0, 1, 'B', BRINKMAN, [146.8, 46, 132, 88, 114, 98]),
    aim(0, 1, 'B', UNK, 136, 62, 40, 98),
    // Urena pops the top from Snake 4 and shoots Brinkman in their Snake 3 (Goldy, from the video).
    out(0, 2, 'B', BRINKMAN, 114, 98, URENA),
    // Urena comes past the 50, kills Bell (#20) at the tower, then Raffield on the D side.
    move(1, 1, 'A', URENA, [44, 98, 60, 98, 74, 97, 84, 97]),
    out(1, 2, 'B', RAFFIELD, 125, 26, URENA),
    out(1, 2, 'B', BELL, 118, 52, URENA),
    // Urena runs Dyer down in the snake; the commentators credit him with all five.
    move(2, 1, 'A', URENA, [84, 97, 96, 96, 104, 96]),
    out(2, 1, 'B', DYER, 106, 98, URENA),
    out(2, 1, 'B', UNK, 136, 62, URENA),
  ]);
}

function xFactorJungleCats(): Point {
  const KOVAR = P('xfactor', 7), GUEST = P('xfactor', 5), DANNER = P('xfactor', 4), NINIOS = P('xfactor', 9), BERNACCHIA = P('xfactor', 2);
  const DIPOLITO = P('junglecats', 2), UNK1 = UNKNOWN('junglecats', 1), UNK2 = UNKNOWN('junglecats', 2), OLLER = P('junglecats', 4), SMITH = P('junglecats', 8);
  return point('wc26-bc-xf-p1', [KOVAR, GUEST, DANNER, NINIOS, BERNACCHIA], [DIPOLITO, UNK1, UNK2, OLLER, SMITH], [2, 2, 2], [
    // Breakout: Guest up the middle into the brick, Bernacchia and Ninios snake side, Danner back center.
    // Jungle Cats: Dipolito Dorito side, #32 in the middle, an unnamed back player, Oller and Smith snake side.
    move(0, 1, 'A', KOVAR, [3.2, 46, 14, 40, 24, 34]),
    move(0, 1, 'A', GUEST, [3.2, 53, 24, 62, 38, 70]),
    move(0, 1, 'A', DANNER, [3.2, 60, 14, 60]),
    move(0, 1, 'A', NINIOS, [3.2, 67, 16, 90, 30, 98]),
    move(0, 1, 'A', BERNACCHIA, [3.2, 74, 20, 92, 44, 98]),
    move(0, 1, 'B', DIPOLITO, [146.8, 74, 135, 40, 125, 26]),
    move(0, 1, 'B', UNK1, [146.8, 67, 130, 55, 118, 52]),
    move(0, 1, 'B', UNK2, [146.8, 60, 136, 60]),
    move(0, 1, 'B', OLLER, [146.8, 53, 132, 88, 114, 98]),
    move(0, 1, 'B', SMITH, [146.8, 46, 128, 92, 106, 98]),
    // Guest shoots Smith out of Snake 4.
    out(0, 2, 'B', SMITH, 106, 98, GUEST),
    // A kill from the Aloha tower takes Dipolito (shooter not named).
    aim(1, 1, 'A', NINIOS, 30, 98, 125, 26),
    out(1, 1, 'B', DIPOLITO, 125, 26),
    // #32 counters up the middle; Guest comes around and they trade.
    move(1, 2, 'B', UNK1, [118, 52, 100, 62, 90, 68]),
    // The back player shifts over to the Dorito side (Goldy's best guess from the video).
    move(1, 2, 'B', UNK2, [136, 60, 134, 42, 128, 30]),
    move(1, 2, 'A', GUEST, [38, 70, 52, 64, 62, 60]),
    out(1, 2, 'B', UNK1, 90, 68, GUEST),
    out(1, 2, 'A', GUEST, 62, 60, UNK1),
    // Bernacchia runs the snake, shoots Oller, then hits the back player, now Dorito side, cross-field (Goldy, from the video).
    move(2, 1, 'A', BERNACCHIA, [44, 98, 70, 98, 96, 98, 108, 96]),
    out(2, 1, 'B', OLLER, 114, 98, BERNACCHIA),
    out(2, 2, 'B', UNK2, 128, 30, BERNACCHIA),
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
    pitA: 'left',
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
