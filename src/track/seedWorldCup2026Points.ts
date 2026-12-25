import type { Match, Phase, Point, TeamKey, TrackEvent } from './types';
import { loadMatch, loadTournaments, saveMatch, saveTournament } from './store';
import { WC26_LAYOUT_ID, WC26_TOUR_ID } from './seedWorldCup2026';
import { WC26_BROADCAST, withPlayedDay } from './wc26Dates';

/**
 * Both early Sunday wild card matches (set 1) at the 2026 World Cup, logged from the
 * MLPB broadcast commentary (Goldy, Dec 12). Spots are approximate. Players the commentators never
 * named are "Unknown": their ids aren't on the roster, so Track shows them as Unknown. The Jungle Cat who
 * traded with Guest wore #32, which is Tiner (Goldy, from the video).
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

function point(id: string, lineupA: string[], lineupB: string[], beats: Point['beats'], evs: Ev[], sideA: 'left' | 'right' = 'left', winner: Point['winner'] = 'A', cause = 'Buzzer'): Point {
  return {
    id,
    sideA,
    lineupA,
    lineupB,
    beats,
    started: true,
    done: true,
    winner,
    cause,
    events: (sideA === 'right' ? mirrored(evs) : evs).map((e, i) => ({ ...e, id: `${id}-e${i}` })),
  };
}

/**
 * Named spots on a team's own half, drawn as if that team starts on the left. Each is just behind its bunker
 * (toward the team's own back line). "their X" is the same bunker on the other half, on the side toward the 50.
 * Numbering (Goldy): only real bunkers count, not the snake beams or the baby Dorito, from the back toward the 50.
 * Snake 1 is the temple, 2 the brick behind the clover, 3 the mini wall (the clover is just the clover).
 * On this layout the broadcast counts the baby Dorito: D1, D2 (baby), D3, and D4 (Goldy).
 * Snake 4 is the other team's Snake 3 seen from this side (Goldy), and Snake 5 their Snake 2. The snake insert
 * (the back corner temple) is a best guess. Doritos work the same way: D5 and D6 are their D4 and D3.
 */
const SPOT: Record<string, [number, number]> = {
  D1: [22, 23], D2: [35, 18.5], D3: [47, 14], D4: [63, 14], D5: [81, 14], D6: [97, 14],
  can: [9, 35], Dallas: [9, 35], aloha: [29, 50], tower: [48, 29], bc: [8.5, 60], miniwall: [37.5, 70], wedge: [56.5, 75.5], insert: [9, 81], God: [9, 81],
  S1: [19, 97.5], S2: [35.5, 103], clover: [51, 103.5], 'clover outside': [54, 108.5], S3: [66.5, 101.5], 'S3 outside': [69.5, 106.5], S4: [77.5, 101.5], S5: [108.5, 103],
  dbrick: [71.5, 42], mbrick: [71.5, 67],
  // Only used as "their buzzer": the other team's back line.
  buzzer: [-2.8, 60],
};

/** Builds one point move by move, keeping track of where everyone is. */
class Logger {
  evs: Ev[] = [];
  private pos = new Map<string, [number, number]>();
  private team = new Map<string, TeamKey>();
  constructor(readonly a: string[], readonly b: string[]) {
    a.forEach((p, i) => (this.team.set(p, 'A'), this.pos.set(p, [3.2, 46 + 7 * i])));
    b.forEach((p, i) => (this.team.set(p, 'B'), this.pos.set(p, [146.8, 74 - 7 * i])));
  }
  private at(p: string, name: string): [number, number] {
    const theirs = name.startsWith('their ');
    const [x, y] = SPOT[theirs ? name.slice(6) : name];
    const ax = theirs ? 144 - x : x;
    return this.team.get(p) === 'A' ? [ax, y] : [150 - ax, y];
  }
  go(phase: Phase, beat: number, p: string, name: string): this {
    const from = this.pos.get(p)!;
    const to = this.at(p, name);
    const path = [...from];
    // Off the start box, snake and Dorito runs swing wide around the back bunkers.
    const fromStart = from[0] < 4 || from[0] > 146;
    if (fromStart && to[1] > 95) path.push(this.team.get(p) === 'A' ? 16 : 134, 92);
    if (fromStart && to[1] < 30) path.push(this.team.get(p) === 'A' ? 16 : 134, 34);
    path.push(...to);
    this.evs.push(move(phase, beat, this.team.get(p)!, p, path));
    this.pos.set(p, to);
    return this;
  }
  out(phase: Phase, beat: number, p: string, by?: string, cause?: string): this {
    const [x, y] = this.pos.get(p)!;
    const e = out(phase, beat, this.team.get(p)!, p, x, y, by);
    // Nobody said where they went, so they're still in the start box: count the out, but keep it off the heat maps.
    const unknown = x < 4 || x > 146;
    this.evs.push({ ...e, ...(cause ? { cause } : {}), ...(unknown ? { spotUnknown: true } : {}) });
    return this;
  }
  look(phase: Phase, beat: number, p: string, target: string): this {
    const [x, y] = this.pos.get(p)!;
    const [tx, ty] = this.pos.get(target) ?? this.at(p, target);
    this.evs.push(aim(phase, beat, this.team.get(p)!, p, x, y, tx, ty));
    return this;
  }
  penalty(phase: Phase, beat: number, p: string, level: 'minor' | 'major'): this {
    const [x, y] = this.pos.get(p)!;
    this.evs.push({ phase, beat, kind: 'penalty', team: this.team.get(p)!, player: p, x, y, level, pulled: [] });
    return this;
  }
  note(phase: Phase, beat: number, p: string, text: string): this {
    const [x, y] = this.pos.get(p)!;
    this.evs.push({ phase, beat, kind: 'note', team: this.team.get(p)!, player: p, x, y, text });
    return this;
  }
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
    move(0, 1, 'A', OMARA, [3.2, 67, 16, 92, 50, 104, 66.5, 101.5]),
    move(0, 1, 'A', URENA, [3.2, 74, 20, 94, 52, 106, 77.5, 101.5]),
    move(0, 1, 'B', RAFFIELD, [146.8, 74, 138, 34, 130, 24]),
    move(0, 1, 'B', BELL, [146.8, 67, 134, 52, 123, 50]),
    move(0, 1, 'B', UNK, [146.8, 60, 141.5, 60]),
    move(0, 1, 'B', DYER, [146.8, 53, 134, 92, 99, 103.5]),
    move(0, 1, 'B', BRINKMAN, [146.8, 46, 130, 94, 98, 106, 83.5, 101.5]),
    // The Hurricanes go heavy guns from the back center at the snake; Bell looks Dorito way.
    aim(0, 1, 'B', UNK, 141.5, 60, 77.5, 100),
    aim(0, 1, 'B', BELL, 123, 50, 113, 38),
    // Urena pops the top from Snake 4 and shoots Brinkman in their Snake 3 (Goldy, from the video).
    out(0, 2, 'B', BRINKMAN, 83.5, 101.5, URENA),
    // Urena comes past the 50, kills Bell (#20) at the tower, then Raffield on the D side.
    move(1, 1, 'A', URENA, [77.5, 101.5, 80, 106, 88, 104]),
    aim(1, 1, 'A', URENA, 88, 104, 100, 90),
    out(1, 2, 'B', BELL, 123, 50, URENA),
    out(1, 2, 'B', RAFFIELD, 130, 24, URENA),
    // Urena comes over the top of Dyer in the snake, then gets the last player: all five are his.
    move(2, 1, 'A', URENA, [88, 104, 95, 104]),
    out(2, 1, 'B', DYER, 99, 103.5, URENA),
    out(2, 1, 'B', UNK, 141.5, 60, URENA),
    // Drawn as if Dynasty started on the left; they actually started on the right (Goldy, from the video).
  ], 'right');
}

function xFactorJungleCats(): Point {
  const KOVAR = P('xfactor', 7), GUEST = P('xfactor', 5), DANNER = P('xfactor', 4), NINIOS = P('xfactor', 9), BERNACCHIA = P('xfactor', 2);
  const DIPOLITO = P('junglecats', 2), TINER = P('junglecats', 10), UNK2 = UNKNOWN('junglecats', 2), OLLER = P('junglecats', 4), SMITH = P('junglecats', 8);
  return point('wc26-bc-xf-p1', [KOVAR, GUEST, DANNER, NINIOS, BERNACCHIA], [DIPOLITO, TINER, UNK2, OLLER, SMITH], [2, 2, 2], [
    // X Factor started on the left and the Jungle Cats on the right (Goldy, from the video).
    // Breakout: Bernacchia to Snake 4 with Kovar and Ninios behind him, Guest launches up to the middle brick, Danner back center.
    // Jungle Cats: Dipolito Dorito side, Tiner (#32) in the middle, an unnamed back player, Oller and Smith snake side.
    move(0, 1, 'A', KOVAR, [3.2, 46, 16, 92, 51, 103.5]),
    move(0, 1, 'A', GUEST, [3.2, 53, 30, 62, 55, 64, 71.5, 67]),
    move(0, 1, 'A', DANNER, [3.2, 60, 8.5, 60]),
    move(0, 1, 'A', NINIOS, [3.2, 67, 16, 92, 35.5, 103]),
    move(0, 1, 'A', BERNACCHIA, [3.2, 74, 20, 94, 52, 106, 66.5, 101.5]),
    move(0, 1, 'B', DIPOLITO, [146.8, 74, 138, 34, 130, 24]),
    move(0, 1, 'B', TINER, [146.8, 67, 134, 52, 123, 50]),
    move(0, 1, 'B', UNK2, [146.8, 60, 141.5, 60]),
    move(0, 1, 'B', OLLER, [146.8, 53, 134, 92, 99, 103.5]),
    move(0, 1, 'B', SMITH, [146.8, 46, 130, 94, 98, 106, 83.5, 101.5]),
    // Ninios, in the snake, sends paint over toward the Dorito side.
    aim(0, 1, 'A', NINIOS, 35.5, 103, 49, 89),
    // Guest shoots Smith out of Snake 4.
    out(0, 2, 'B', SMITH, 83.5, 101.5, GUEST),
    // A kill from the Aloha tower takes Dipolito (shooter not named).
    out(1, 1, 'B', DIPOLITO, 130, 24),
    // Tiner (#32) counters up the middle at Guest; Guest comes around the other way and they trade. The back player shifts to the Dorito side (Goldy's best guess).
    move(1, 2, 'B', TINER, [123, 50, 104, 58, 88, 62]),
    move(1, 2, 'A', GUEST, [71.5, 67, 72, 61, 76, 61]),
    move(1, 2, 'B', UNK2, [141.5, 60, 140, 46, 141.5, 35]),
    out(1, 2, 'B', TINER, 88, 62, GUEST),
    out(1, 2, 'A', GUEST, 76, 61, TINER),
    // Bernacchia runs the snake, shoots Oller, then hits the back player, now Dorito side, cross-field (Goldy, from the video).
    move(2, 1, 'A', BERNACCHIA, [66.5, 101.5, 72, 106, 88, 104, 95, 104]),
    out(2, 1, 'B', OLLER, 99, 103.5, BERNACCHIA),
    out(2, 2, 'B', UNK2, 141.5, 35, BERNACCHIA),
  ]);
}

/** Where Dynasty started: right on odd points, left on even ones (teams switch ends every point). */
const dynSide = (n: number) => (n % 2 ? 'right' : 'left');

/**
 * Dynasty vs CK Hurricanes, points 2 to 10, from the broadcast. Players the commentators never placed stay
 * in the start box, and unnamed players are Unknown. Goldy has a list of what to check in the video.
 */
function dynastyHurricanesRest(): Point[] {
  const ABJ = P('dynasty', 2), FRYE = P('dynasty', 6), GREENSPAN = P('dynasty', 7), OMARA = P('dynasty', 8), YOSH = P('dynasty', 9);
  const URENA = P('dynasty', 10), WEAVER = P('dynasty', 11), YARBER = P('dynasty', 12);
  const BELL = P('hurricanes', 1), BRINKMAN = P('hurricanes', 2), BROWN = P('hurricanes', 3), DYER = P('hurricanes', 4);
  const RAFFIELD = P('hurricanes', 6), WARNER = P('hurricanes', 8);
  const ud = (i: number) => UNKNOWN('dynasty', i), uh = (i: number) => UNKNOWN('hurricanes', i);
  const pts: Point[] = [];
  const add = (n: number, l: Logger, beats: Point['beats'], winner: 'A' | 'B', cause = 'Buzzer') =>
    pts.push(point(`wc26-bc-dyn-p${n}`, l.a, l.b, beats, l.evs, dynSide(n), winner, cause));

  // Point 2: Greenspan in for Yosh. Yarber is pulled for a false start, and Dyer is shot off the break. Warner (#53)
  // goes to his Snake 3 (the mini wall), comes around the outside, and moves up to Dynasty's Snake 3 to
  // bunker the Dynasty player there, maybe Urena. They trade, and the Dynasty player gets a penalty (Goldy, from the video).
  let l = new Logger([GREENSPAN, YARBER, URENA, ud(1), ud(2)], [DYER, WARNER, uh(1), uh(2), uh(3)]);
  l.out(0, 1, YARBER, undefined, 'Pulled on penalty').note(0, 1, YARBER, 'False start')
    .go(0, 1, URENA, 'S3').go(0, 1, GREENSPAN, 'bc').go(0, 1, WARNER, 'S3').note(0, 1, URENA, 'Maybe Urena')
    .out(0, 2, DYER)
    .go(1, 1, WARNER, 'S3 outside').go(1, 2, WARNER, 'their S3').out(1, 2, URENA, WARNER).out(1, 2, WARNER, URENA).penalty(1, 2, URENA, 'major');
  add(2, l, [2, 2, 1], 'B');

  // Point 3: a Dynasty player is shot running to D3, then Warner crosses into Dynasty's half and gets three, including
  // Urena on the outside of the clover and the Dynasty player in the back center, "home" (Goldy).
  l = new Logger([URENA, ud(1), ud(2), ud(3), ud(4)], [WARNER, uh(1), uh(2), uh(3), uh(4)]);
  l.go(0, 1, ud(1), 'D3').go(0, 1, ud(2), 'bc').go(0, 1, URENA, 'clover outside').go(0, 1, WARNER, 'S3').out(0, 2, ud(1))
    .go(1, 1, WARNER, 'their S4').out(1, 2, URENA, WARNER).out(2, 1, ud(2), WARNER).out(2, 1, ud(3), WARNER);
  add(3, l, [2, 2, 1], 'B');

  // Point 4: Frye is shot off the Dorito side. Urena to Snake 3, Omara to the insert then the mini wall, Weaver in the Aloha tower.
  // ABJ's big move gets two before he goes. Urena runs to Snake 5 and trades with Bell, Weaver beats Raffield in D3, Omara finishes.
  l = new Logger([FRYE, URENA, OMARA, WEAVER, ABJ], [RAFFIELD, BELL, uh(1), uh(2), uh(3)]);
  l.go(0, 1, FRYE, 'D2').go(0, 1, URENA, 'S3').go(0, 1, OMARA, 'insert').go(0, 1, WEAVER, 'aloha').go(0, 1, ABJ, 'bc')
    .go(0, 1, RAFFIELD, 'D3').go(0, 1, uh(1), 'S2').go(0, 1, uh(2), 'S4').go(0, 1, uh(3), 'insert')
    .out(0, 2, FRYE).go(0, 2, OMARA, 'miniwall')
    .go(1, 1, URENA, 'S2').go(1, 1, ABJ, 'mbrick').out(1, 1, uh(1), ABJ).out(1, 2, uh(2), ABJ).out(1, 2, ABJ).out(1, 2, uh(3))
    .go(2, 1, URENA, 'S5').out(2, 1, RAFFIELD, WEAVER).out(2, 2, BELL, URENA).out(2, 2, URENA, BELL);
  add(4, l, [2, 2, 2], 'A');

  // Point 5: Frye is shot going up the middle, Dyer is shot, Warner bunkers ABJ and shoots Omara, then takes one in the goggles.
  // Urena (back center) goes into the snake and is shot, with Weaver in the can.
  l = new Logger([FRYE, ABJ, OMARA, URENA, WEAVER], [DYER, WARNER, uh(1), uh(2), uh(3)]);
  l.go(0, 1, FRYE, 'miniwall').go(0, 1, URENA, 'bc').go(0, 1, WEAVER, 'can').go(0, 1, ABJ, 'S4').go(0, 1, WARNER, 'S3')
    .out(0, 1, FRYE).out(0, 2, DYER)
    .go(1, 1, WARNER, 'their S4').out(1, 1, ABJ, WARNER).out(1, 2, OMARA, WARNER).out(1, 2, WARNER)
    .go(2, 1, URENA, 'S1').out(2, 2, URENA);
  add(5, l, [2, 2, 2], 'B');

  // Point 6: two Hurricanes are caught jumping the beam up the middle. Raffield in D1, Brown in the insert, Bell back center.
  // ABJ (Snake 5) kills Brown, Omara gets into their wedge, Urena shoots Raffield, Frye hits the buzzer.
  l = new Logger([URENA, OMARA, ABJ, FRYE, ud(1)], [RAFFIELD, BROWN, BELL, uh(1), uh(2)]);
  l.go(0, 1, URENA, 'S3').go(0, 1, OMARA, 'bc').go(0, 1, ABJ, 'S5')
    .go(0, 1, RAFFIELD, 'D1').go(0, 1, BROWN, 'insert').go(0, 1, BELL, 'bc').go(0, 1, uh(1), 'miniwall').go(0, 1, uh(2), 'mbrick')
    .out(0, 2, uh(1)).out(0, 2, uh(2))
    .out(1, 1, BROWN, ABJ).go(1, 2, OMARA, 'their wedge').out(1, 2, RAFFIELD, URENA)
    .out(2, 1, BELL).go(2, 2, FRYE, 'their buzzer');
  add(6, l, [2, 2, 2], 'A');

  // Point 7: Warner in Snake 4. Frye is shot filling from the can to D1. Brown and Raffield come off the Dorito side.
  // ABJ trades with Warner, Weaver and Yosh hold Bell, and Dyer in Snake 3 is the last one, 3 on 1.
  l = new Logger([FRYE, ABJ, WEAVER, YOSH, ud(1)], [WARNER, BROWN, RAFFIELD, BELL, DYER]);
  l.go(0, 1, FRYE, 'can').go(0, 1, ABJ, 'S3').go(0, 1, WARNER, 'S4').go(0, 1, DYER, 'S3').go(0, 1, BROWN, 'D1').go(0, 1, RAFFIELD, 'D2')
    .go(0, 2, FRYE, 'D1').out(0, 2, FRYE)
    .out(1, 1, BROWN).out(1, 1, RAFFIELD).out(1, 2, ABJ, WARNER).out(1, 2, WARNER, ABJ)
    .look(2, 1, WEAVER, BELL).look(2, 1, YOSH, BELL).out(2, 1, BELL).out(2, 2, DYER);
  add(7, l, [2, 2, 2], 'A');

  // Point 8: the Hurricanes run D3, put Brinkman in their wedge, and stack guns in the back center. Omara in Snake 2,
  // Yosh back center on the snake, Urena to Snake 4. Brown fills to the Aloha tower, Bell is in D1 (Goldy). Frye pops up on the brick and is shot,
  // then Urena. Omara runs dry and goes back to Snake 1. Bell takes the big brick, Dyer crosses the 50 and pinches Yosh. Dynasty concede.
  l = new Logger([OMARA, YOSH, URENA, FRYE, WEAVER], [BRINKMAN, BROWN, BELL, DYER, uh(1)]);
  l.go(0, 1, OMARA, 'S2').go(0, 1, YOSH, 'bc').go(0, 1, URENA, 'S4').go(0, 1, FRYE, 'dbrick')
    .go(0, 1, uh(1), 'D3').go(0, 1, BELL, 'D1').go(0, 1, BRINKMAN, 'wedge').go(0, 1, BROWN, 'bc').go(0, 1, DYER, 'S3')
    .look(0, 2, YOSH, 'S4').out(0, 2, FRYE).go(0, 2, BROWN, 'aloha')
    .out(1, 1, URENA).go(1, 2, OMARA, 'S1')
    .go(2, 1, BELL, 'mbrick').go(2, 1, DYER, 'their S5').out(2, 2, YOSH, DYER);
  add(8, l, [2, 2, 2], 'B', 'Concede');

  // Point 9: Weaver Dorito side, ABJ runs out and around, Omara to the middle. Brinkman (their wedge) catches Urena filling.
  // Brown is out on a bouncer. Omara goes up to the middle brick (Goldy) and kills Dyer, then Yarber and Weaver shoot the two Dorito-side fills.
  l = new Logger([WEAVER, ABJ, OMARA, URENA, YARBER], [BRINKMAN, BROWN, DYER, uh(1), uh(2)]);
  l.go(0, 1, WEAVER, 'D2').go(0, 1, OMARA, 'miniwall').go(0, 1, YARBER, 'can').go(0, 1, URENA, 'bc')
    .go(0, 1, BRINKMAN, 'wedge').go(0, 1, DYER, 'S3')
    .go(0, 2, URENA, 'aloha').out(0, 2, URENA, BRINKMAN).go(0, 2, ABJ, 'S2').out(0, 2, BROWN).note(0, 2, BROWN, 'Out on a bouncer')
    .go(1, 1, OMARA, 'mbrick').out(1, 2, DYER, OMARA)
    .go(2, 1, uh(1), 'D1').go(2, 1, uh(2), 'D2').out(2, 2, uh(1), YARBER).out(2, 2, uh(2), WEAVER);
  add(9, l, [2, 2, 2], 'A');

  // Point 10: D3 is smoked and Warner is eaten up. Dyer is out at Snake 1. Raffield and Brown run down the Dorito side.
  // Frye goes up the middle to the yellow tower and is shot. ABJ, inside Snake 3, catches Bell last with under 10 seconds left.
  l = new Logger([FRYE, ABJ, ud(1), ud(2), ud(3)], [WARNER, RAFFIELD, DYER, BROWN, BELL]);
  l.go(0, 1, WARNER, 'D3').go(0, 1, RAFFIELD, 'D1').go(0, 1, DYER, 'S1').go(0, 1, FRYE, 'miniwall')
    .out(0, 1, WARNER).out(0, 2, DYER)
    .go(1, 1, RAFFIELD, 'D3').go(1, 1, BROWN, 'D2').go(1, 1, FRYE, 'tower').out(1, 2, FRYE)
    .out(2, 1, RAFFIELD).out(2, 1, BROWN).go(2, 1, ABJ, 'S3').look(2, 1, ABJ, BELL).out(2, 2, BELL, ABJ);
  add(10, l, [2, 2, 2], 'A');
  return pts;
}

/** Where X Factor started: left on odd points, right on even ones. */
const xfSide = (n: number) => (n % 2 ? 'left' : 'right');

/** X Factor vs Atlanta Jungle Cats, points 2 to 6 (a 6-0 mercy), from the broadcast. */
function xFactorJungleCatsRest(): Point[] {
  const BAYLESS = P('xfactor', 1), BILLY = P('xfactor', 2), DANNER = P('xfactor', 4), GUEST = P('xfactor', 5), JACKSON = P('xfactor', 6);
  const KOVAR = P('xfactor', 7), NINIOS = P('xfactor', 9), ROBERTS = P('xfactor', 10);
  const DIPOLITO = P('junglecats', 2), MCGOWAN = P('junglecats', 3), OLLER = P('junglecats', 4), SMITH = P('junglecats', 8), STEPHENS = P('junglecats', 9), TINER = P('junglecats', 10);
  // Unknown Jungle Cats start at 2: "unknown1" was #32 (now known to be Tiner).
  const ux = (i: number) => UNKNOWN('xfactor', i), uj = (i: number) => UNKNOWN('junglecats', i + 1);
  const pts: Point[] = [];
  const add = (n: number, l: Logger, beats: Point['beats']) => pts.push(point(`wc26-bc-xf-p${n}`, l.a, l.b, beats, l.evs, xfSide(n)));

  // Point 2: X Factor doubles the back center, and Billy is shot going to Snake 4. Jackson counters, bunkers Stephens
  // at the Dorito brick, sits in their can, and is shot by their Dorito player. Roberts D3 then D4, Danner D1, Kovar Snake 3.
  // Smith (#1) goes to the clover off the break (Goldy). Roberts runs Tiner down and they trade. Kovar shoots Smith.
  let l = new Logger([BILLY, JACKSON, KOVAR, ROBERTS, DANNER], [STEPHENS, SMITH, TINER, uj(1), uj(2)]);
  l.go(0, 1, JACKSON, 'bc').go(0, 1, DANNER, 'D1').go(0, 1, ROBERTS, 'D3').go(0, 1, KOVAR, 'S3').go(0, 1, BILLY, 'S2')
    .go(0, 1, STEPHENS, 'dbrick').go(0, 1, SMITH, 'clover').go(0, 1, TINER, 'D3').go(0, 1, uj(1), 'D1').out(0, 2, BILLY)
    .go(1, 1, JACKSON, 'dbrick').out(1, 1, STEPHENS, JACKSON).go(1, 2, JACKSON, 'their can').out(1, 2, JACKSON, uj(1))
    .go(1, 2, ROBERTS, 'D4')
    .out(2, 1, TINER, ROBERTS).out(2, 1, ROBERTS, TINER)
    .look(2, 2, KOVAR, SMITH).out(2, 2, SMITH, KOVAR);
  add(2, l, [2, 2, 2]);

  // Point 3: McGowan comes in and goes up the middle to the center wedge, then the big brick. Oller is shot filling from
  // the insert, Smith at the back of Snake 3. Tiner (D3) is out and Stephens backfills. The commentary has Bayless walking
  // D2, D3, D4. X Factor's box was Ninios #3, Bernacchia #21, Jackson #12, #15, and Bayless #22 (Goldy).
  l = new Logger([NINIOS, BILLY, JACKSON, XF15.id, BAYLESS], [MCGOWAN, OLLER, TINER, STEPHENS, SMITH]);
  l.go(0, 1, BAYLESS, 'D2').go(0, 1, MCGOWAN, 'wedge').go(0, 1, OLLER, 'insert').go(0, 1, TINER, 'D3').go(0, 1, STEPHENS, 'D2').go(0, 1, SMITH, 'S3')
    .go(0, 2, OLLER, 'S1').out(0, 2, OLLER).out(0, 2, SMITH)
    .go(1, 1, MCGOWAN, 'mbrick').go(1, 1, BAYLESS, 'D3').out(1, 1, TINER).go(1, 2, STEPHENS, 'D1').go(1, 2, BAYLESS, 'D4')
    .out(2, 1, MCGOWAN).out(2, 2, STEPHENS);
  add(3, l, [2, 2, 2]);

  // Point 4: Billy gets the first kill, on Smith. Bayless is shot off the Dorito side. Roberts in the
  // yellow tower and Danner in the back center brick are both shot from the Doritos (Goldy).
  // Billy launches and gets an inside kill at the wedge, then trades with Stephens. Kovar goes to Snake 3, then
  // back toward his own end, and shoots Tiner as the last one alive (Goldy).
  l = new Logger([BILLY, BAYLESS, ROBERTS, DANNER, KOVAR], [SMITH, STEPHENS, TINER, uj(1), uj(2)]);
  l.go(0, 1, BILLY, 'S2').go(0, 1, BAYLESS, 'D1').go(0, 1, ROBERTS, 'tower').go(0, 1, DANNER, 'bc').go(0, 1, KOVAR, 'S3')
    .go(0, 1, SMITH, 'S3').go(0, 1, STEPHENS, 'D3').go(0, 1, TINER, 'D4').go(0, 1, uj(1), 'wedge')
    .out(0, 2, SMITH, BILLY).out(0, 2, BAYLESS)
    .out(1, 2, ROBERTS).out(1, 2, DANNER)
    .go(2, 1, BILLY, 'S5').out(2, 1, uj(1), BILLY).out(2, 2, BILLY, STEPHENS).out(2, 2, STEPHENS, BILLY)
    .go(2, 2, KOVAR, 'S2').out(2, 2, TINER, KOVAR);
  add(4, l, [2, 2, 2]);

  // Point 5: the Jungle Cats lose McGowan and a Dorito-side player. Smith gets onto X Factor's half and shoots Kovar, then
  // trades with Guest. Another Dorito-side player is out, and Roberts shoots Oller from the Dorito side.
  l = new Logger([KOVAR, GUEST, ROBERTS, ux(1), ux(2)], [MCGOWAN, SMITH, OLLER, uj(1), uj(2)]);
  l.go(0, 1, KOVAR, 'S2').go(0, 1, ROBERTS, 'D2').go(0, 1, SMITH, 'S3').go(0, 1, uj(1), 'D1').go(0, 1, uj(2), 'D2')
    .out(0, 2, MCGOWAN).out(0, 2, uj(1))
    .go(1, 1, SMITH, 'their S3').out(1, 1, KOVAR, SMITH).out(1, 2, SMITH, GUEST).out(1, 2, GUEST, SMITH).out(1, 2, uj(2))
    .out(2, 1, OLLER, ROBERTS);
  add(5, l, [2, 2, 2]);

  // Point 6: Jackson shoots Dorito way and Danner snake way off the break. The Jungle Cats take a minor and lose one on the fill.
  // Danner goes up the middle, Ninios and Billy go down the snake, Ninios gets the inside kill, and Danner gets the last one.
  // The Jungle Cats included Tiner #32, Dipolito #7, and Stephens #22 (Goldy). Everyone was out by the end, so deaths are right, but who went
  // which way (and the other two) isn't known yet.
  l = new Logger([JACKSON, DANNER, NINIOS, BILLY, ux(1)], [TINER, DIPOLITO, STEPHENS, uj(2), uj(3)]);
  l.go(0, 1, JACKSON, 'can').go(0, 1, DANNER, 'insert').look(0, 1, JACKSON, 'their D3').look(0, 1, DANNER, 'their S3')
    .go(0, 1, STEPHENS, 'wedge').go(0, 1, TINER, 'D1')
    .penalty(0, 2, uj(2), 'minor').out(0, 2, uj(2), undefined, 'Pulled on penalty').out(0, 2, uj(3)).out(0, 2, DIPOLITO)
    .go(1, 1, DANNER, 'wedge').go(1, 1, NINIOS, 'S3').go(1, 1, BILLY, 'S4')
    .go(2, 1, NINIOS, 'S5').out(2, 1, STEPHENS, NINIOS).note(2, 1, STEPHENS, 'Which Jungle Cat? Not known')
    .out(2, 2, TINER, DANNER).note(2, 2, TINER, 'Which Jungle Cat? Not known');
  add(6, l, [2, 2, 2]);
  return pts;
}

/**
 * Plays a match's points in order: team A starts on `first`, and sides switch after every point someone wins.
 * Each entry is [the point's Logger, beats, winner, cause, players team A is short].
 */
type Spec = [Logger, Point['beats'], Point['winner'], string?, number?];
function series(prefix: string, first: 'left' | 'right', specs: Spec[]): Point[] {
  let side = first;
  return specs.map(([l, beats, winner, cause = 'Buzzer', shortA], i) => {
    const p = point(`${prefix}${i + 1}`, l.a, l.b, beats, l.evs, side, winner, cause);
    if (winner !== 'none') side = side === 'left' ? 'right' : 'left';
    return shortA ? { ...p, shortA } : p;
  });
}

/**
 * Houston Heat vs Aftermath, wild card set 2 (Heat 5-4 in overtime), from the broadcast. Only what Goldy and the
 * commentary make clear is logged; the rest stays Unknown or in the start box. Heat started on the left (Goldy).
 */
function heatAftermath(): Point[] {
  const BUFTON = P('heat', 1), DIZON = P('heat', 2), KNYAZEV = P('heat', 3), MICKOWSKI = P('heat', 4), MOORHEAD = P('heat', 5), SALDANA = P('heat', 7);
  const DOAN = P('aftermath', 3), GLADSTONE = P('aftermath', 5), GREEN = P('aftermath', 6), MAZUREK = P('aftermath', 7), STUART = P('aftermath', 8);
  const VELAZQUEZ = P('aftermath', 9), WOODRUFF = P('aftermath', 10);
  const uh = (i: number) => UNKNOWN('heat', i), ua = (i: number) => UNKNOWN('aftermath', i);
  const L = (a: string[], b: string[]) => new Logger(a, b);
  const HEAT = [BUFTON, DIZON, MICKOWSKI, MOORHEAD, SALDANA];

  // 1 (Heat start left, Goldy): two at home (the back center, one shooting each way), one to the snake-side Aztec
  // (the back temple, not Snake 1), one to the closer tall tower, and Moorhead up to the mini wall (Snake 3).
  // Mickowski is one of the two at home. Saldana fights in the snake, Dizon filters toward the D side, so he's put in
  // the tower and Bufton at home (who's who there is a best guess). Mazurek is shot off the D side, then Saldana shoots Green.
  const p1 = L(HEAT, [MAZUREK, GREEN, ua(1), ua(2), ua(3)]);
  p1.go(0, 1, MICKOWSKI, 'bc').go(0, 1, BUFTON, 'bc').go(0, 1, SALDANA, 'insert').go(0, 1, DIZON, 'aloha').go(0, 1, MOORHEAD, 'S3')
    .look(0, 1, MICKOWSKI, 'their D3').look(0, 1, BUFTON, 'their S3').note(0, 1, BUFTON, 'Best guess: Bufton at home, Dizon in the tower')
    .out(0, 1, MAZUREK).out(0, 2, GREEN, SALDANA);

  // 2 (Heat on the right, Goldy from the video): Heat break to the baby Dorito (Dizon), the middle Maya, home, God (Moorhead,
  // shot off the break), and through the gateway toward Snake 3 (Saldana). Aftermath break to D1 (Velazquez), the middle Maya
  // (Woodruff, shot as he gets there), home and God (both shooting snake side), and the gateway toward Snake 3 (Gladstone).
  // Heat fill the clover (Saldana, best guess) and God again (Mickowski, who "filled out snake side"); Aftermath's God
  // player goes to Snake 1, Snake 2, then the outside of the clover. At 12:50: Heat's D4 (Dizon) looks inside, the Maya player
  // (Heat's fifth, not named) looks snake side, God looks inside toward the Dorito side, and the clover plays both ways.
  // Aftermath's D3 (Velazquez) looks down the wire, and Gladstone moves from Snake 3 to Snake 4, staying low under the beam.
  // Dizon shoots across at him. Aftermath's home (Doan) shoots Dorito side. Heat lose their clover player (Saldana); the snake
  // side player (Mickowski, best guess) fills the clover, then Snake 4. Doan fills out to Snake 1.
  const p2 = L(HEAT, [WOODRUFF, VELAZQUEZ, DOAN, GLADSTONE, ua(1)]);
  p2.go(0, 1, DIZON, 'D2').go(0, 1, MOORHEAD, 'God').go(0, 1, SALDANA, 'S1').go(0, 1, MICKOWSKI, 'bc').go(0, 1, BUFTON, 'aloha')
    .go(0, 1, VELAZQUEZ, 'D1').go(0, 1, WOODRUFF, 'aloha').go(0, 1, GLADSTONE, 'S3').go(0, 1, ua(1), 'God').go(0, 1, DOAN, 'bc')
    .out(0, 1, MOORHEAD).out(0, 1, WOODRUFF)
    .go(0, 2, SALDANA, 'clover').go(0, 2, MICKOWSKI, 'God').go(0, 2, ua(1), 'S1')
    .go(1, 1, DIZON, 'D4').look(1, 1, DIZON, 'their mbrick').look(1, 1, BUFTON, 'their S3').look(1, 1, MICKOWSKI, 'their aloha')
    .go(1, 1, VELAZQUEZ, 'D3').look(1, 1, VELAZQUEZ, 'their D2').go(1, 1, GLADSTONE, 'S4').go(1, 1, ua(1), 'clover outside')
    .look(1, 1, DOAN, 'their D4')
    .note(1, 1, BUFTON, "Heat's fifth player, not named")
    .look(1, 2, DIZON, GLADSTONE)
    .out(1, 3, SALDANA).note(1, 3, SALDANA, 'Goldy thinks the clover player shot here wore #27').go(1, 3, MICKOWSKI, 'clover').go(1, 3, DOAN, 'S1')
    .go(1, 4, MICKOWSKI, 'S4');

  // 3 (Aftermath): Aftermath break to God, the gateway, home, the Alpha (tall middle Maya), and D1 (Goldy). At 11:00 the D1
  // player moves to the baby Dorito and a snake player (Stuart) into Snake 3; the God player goes Snake 1, 2, then the outside
  // of the clover. Moorhead is in the snake-side 50 brick; Stuart moves up to their brick and shoots him at 10:35. Heat then
  // have the Alpha (#18), D1, home, and the clover. Around 10:00 Green moves into Snake 4, wraps,
  // and bunkers Heat's clover (Saldana, playing 50-50); they trade. Green (#42) went in the snake first; Gladstone takes over,
  // follows into Heat's clover and shoots Heat's God (Mickowski) and D1 (Dizon); Stuart is shot too. Bufton (#18)
  // survives in the Alpha, goes back home shooting both ways, then runs for God and is the last kill (buzzer at 8:46).
  const p3 = L(HEAT, [GREEN, STUART, GLADSTONE, ua(1), ua(2)]);
  p3.go(0, 1, BUFTON, 'aloha').go(0, 1, DIZON, 'D1').go(0, 1, MICKOWSKI, 'bc').go(0, 1, GLADSTONE, 'God').go(0, 1, STUART, 'S1').go(0, 1, ua(2), 'bc').go(0, 2, MOORHEAD, 'mbrick')
    .go(0, 2, GLADSTONE, 'S1').go(0, 2, STUART, 'S3').go(1, 1, GLADSTONE, 'S2').go(1, 1, STUART, 'mbrick').look(1, 1, MOORHEAD, STUART)
    .out(1, 1, MOORHEAD, STUART).go(1, 1, GLADSTONE, 'clover outside')
    .go(0, 2, SALDANA, 'clover').go(1, 2, GREEN, 'S4').go(1, 2, GREEN, 'their clover outside')
    .out(1, 2, SALDANA, GREEN).out(1, 2, GREEN, SALDANA).go(1, 2, MICKOWSKI, 'God')
    .go(2, 1, GLADSTONE, 'their clover').out(2, 1, MICKOWSKI, GLADSTONE).out(2, 1, DIZON, GLADSTONE).out(2, 1, STUART)
    .go(2, 2, BUFTON, 'bc').look(2, 2, BUFTON, 'their D3').look(2, 2, BUFTON, 'their S3')
    .go(2, 3, BUFTON, 'God').out(2, 3, BUFTON);

  // 4: Mickowski in the back center shoots Velazquez running wide Dorito side; Stuart fills the can. Saldana shoots
  // Green trying to wrap the inside, Gladstone shoots Saldana, Stuart is out on the D side, and Moorhead gets Gladstone.
  const p4 = L(HEAT, [VELAZQUEZ, STUART, GREEN, GLADSTONE, MAZUREK]);
  p4.go(0, 1, MICKOWSKI, 'bc').look(0, 1, MICKOWSKI, 'D1').out(0, 2, VELAZQUEZ, MICKOWSKI).go(0, 2, STUART, 'can')
    .out(1, 1, GREEN, SALDANA).out(1, 2, SALDANA, GLADSTONE).out(2, 1, STUART).out(2, 2, GLADSTONE, MOORHEAD);

  // 5 (Aftermath): Knyazev is shot out of the can on the break; Doan dives into Snake 4. Gladstone comes to Snake 5,
  // wraps, and shoots Mickowski, then Dizon. Gladstone and Stuart walk it in.
  const p5 = L([KNYAZEV, DIZON, MICKOWSKI, MOORHEAD, SALDANA], [DOAN, GLADSTONE, STUART, VELAZQUEZ, ua(1)]);
  p5.go(0, 1, KNYAZEV, 'can').go(0, 1, DOAN, 'S4').out(0, 1, KNYAZEV)
    .go(1, 1, GLADSTONE, 'S5').out(1, 2, MICKOWSKI, GLADSTONE).out(2, 1, DIZON, GLADSTONE);

  // 6 (Aftermath, Heat concede): Stuart goes up the middle to the tower and shoots Saldana; Bufton is out.
  // Doan wraps and shoots Moorhead; Dizon is caught filling late.
  const p6 = L(HEAT, [STUART, DOAN, ua(1), ua(2), ua(3)]);
  p6.out(0, 2, SALDANA, STUART).out(1, 1, BUFTON).out(1, 2, MOORHEAD, DOAN).out(2, 1, DIZON);

  // 7 (Aftermath, Heat concede): Moorhead is shot on the break crawling into the snake, and Knyazev going up.
  // Dizon gets into D3 and beats Mazurek; Woodruff is in D3. Doan shoots Saldana.
  const p7 = L([KNYAZEV, DIZON, MOORHEAD, SALDANA, uh(1)], [MAZUREK, WOODRUFF, DOAN, ua(1), ua(2)]);
  p7.go(0, 1, DIZON, 'D3').go(0, 1, WOODRUFF, 'D3').out(0, 1, MOORHEAD).out(0, 2, KNYAZEV)
    .out(1, 1, MAZUREK, DIZON).out(2, 1, SALDANA, DOAN);

  // 8: Moorhead gets into Snake 4 off the break and gets one before he's shot. Stuart moves to the Aztec (Snake 1).
  // Dizon pushes up to D4; Mickowski runs into several guns. Dizon shoots Woodruff, who takes a minor for a hit on his pack.
  const p8 = L(HEAT, [STUART, WOODRUFF, GLADSTONE, ua(1), ua(2)]);
  p8.go(0, 1, MOORHEAD, 'S4').out(0, 2, ua(1), MOORHEAD).out(1, 1, MOORHEAD).go(1, 1, STUART, 'S1')
    .go(1, 2, DIZON, 'D4').out(1, 2, MICKOWSKI).out(2, 2, WOODRUFF, DIZON).penalty(2, 2, WOODRUFF, 'minor');

  // Overtime: Dizon gets to D1, Moorhead to the snake, Green to Snake 4, Woodruff in the tower. Saldana is first out,
  // Stuart is picked off filling inside, Green is clipped coming around, and Moorhead shoots Gladstone. Mickowski hits the buzzer.
  const p9 = L(HEAT, [GREEN, WOODRUFF, STUART, GLADSTONE, ua(1)]);
  p9.go(0, 1, DIZON, 'D1').go(0, 1, GREEN, 'S4').go(0, 1, WOODRUFF, 'tower').out(0, 2, SALDANA)
    .out(1, 1, STUART).go(1, 2, MOORHEAD, 'S3').out(1, 2, GREEN).out(2, 1, GLADSTONE, MOORHEAD);

  return series('wc26-bc-heat-p', 'left', [
    [p1, [2, 1, 1], 'A'], [p2, [2, 4, 1], 'A'], [p3, [2, 2, 3], 'B'], [p4, [2, 2, 2], 'A'], [p5, [1, 2, 1], 'B'],
    [p6, [2, 2, 1], 'B', 'Concede'], [p7, [2, 1, 1], 'B', 'Concede'], [p8, [2, 2, 2], 'A'], [p9, [2, 2, 1], 'A'],
  ]);
}

/**
 * Royal City Sea Dogs vs ALA Warsaw, wild card set 2 (Sea Dogs 5-2), from the broadcast. ALA players stay Unknown
 * (Goldy doesn't track them).
 */
function seaDogsAla(): Point[] {
  const CAMPBELL = P('seadogs', 2), CHANTLER = P('seadogs', 3), CHONG = P('seadogs', 4), KAUS = P('seadogs', 5);
  const RIZZARDO = P('seadogs', 6), SALMON = P('seadogs', 7), WELTZ = P('seadogs', 9);
  const us = (i: number) => UNKNOWN('seadogs', i), ua = (i: number) => UNKNOWN('ala', i);
  const ALA = [ua(1), ua(2), ua(3), ua(4), ua(5)];
  const L = (a: string[]) => new Logger(a, ALA);

  // 1: Chong is shot early off the snake side, and the Sea Dogs get one of ALA's Dorito side. Salmon is shot out of the middle,
  // the Sea Dogs shoot ALA's middle player, then Campbell takes over the snake side and gets the last two.
  // Sea Dogs start right (Goldy). Breakout: two at home (one shooting each way), and one each to the mini wall (Snake 3),
  // God (the close snake-side Aztec), and Dallas (the close Dorito-side can). Who went where isn't known, except that
  // the two at home weren't Chong, Salmon, or Campbell.
  const p1 = L([CHONG, SALMON, CAMPBELL, us(1), us(2)]);
  p1.go(0, 1, us(1), 'bc').go(0, 1, us(2), 'bc').look(0, 1, us(1), 'their D3').look(0, 1, us(2), 'their S3')
    .out(0, 1, CHONG).out(0, 1, ua(1)).out(0, 2, SALMON).out(1, 1, ua(2)).out(1, 2, ua(3), CAMPBELL).out(2, 1, ua(4), CAMPBELL);

  // 2 (ALA): Campbell fights it out on top, and Salmon is the other body to drop inside.
  // Sea Dogs start left (Goldy, 13:07): two at home, one each through the gateway, to the middle mini wall, and Dallas
  // (the fifth maybe God). Who went where isn't known, so only the home pair is placed. ALA: the tall middle Maya, home,
  // God, and the gateway, then the middle mini wall looking Dorito side. A Sea Dog in Snake 3 crawls back to the clover,
  // and Salmon comes up the middle. Both teams get a player to the center wedge looking snake side, ALA fills D4 after
  // losing a brick player, and at 12:22 the Sea Dogs' clover player goes inside to Snake 3. ALA clear the D side and the
  // middle and hit the buzzer.
  // #8 (Campbell) is the snake player; #54 (Chantler) is shot later (spot unknown).
  const p2 = L([CAMPBELL, SALMON, CHANTLER, us(1), us(2)]);
  p2.go(0, 1, us(1), 'bc').look(0, 1, us(1), 'their D3')
    .go(0, 1, ua(1), 'aloha').go(0, 1, ua(2), 'bc').go(0, 1, ua(3), 'God')
    .go(0, 1, CAMPBELL, 'S3').go(0, 2, ua(4), 'miniwall').look(0, 2, ua(4), 'their D3')
    .go(1, 1, CAMPBELL, 'clover').go(1, 1, SALMON, 'miniwall')
    .go(1, 1, ua(2), 'wedge').look(1, 1, ua(2), 'S4').go(1, 1, ua(3), 'clover outside').go(1, 1, us(1), 'wedge').look(1, 1, us(1), 'S4')
    .out(1, 2, SALMON).out(1, 2, ua(4)).go(1, 2, ua(5), 'D4')
    .go(1, 3, CAMPBELL, 'S3').out(1, 4, CHANTLER)
    .out(2, 1, us(1)).out(2, 2, CAMPBELL);

  // 3 (captions): Rizzardo is shot out of D1, and Campbell fights ALA's first snake attacker. Goldy's watch-along wins below.
  const p3 = L([RIZZARDO, CAMPBELL, SALMON, us(1), us(2)]);
  // Sea Dogs start right (Goldy, 11:30): Salmon and another at home (Salmon shooting snake side), Campbell (#8) through
  // the gateway, up the inside of the snake, then to the clover, and one each to the Alpha (tall middle Maya) shooting
  // inside and D1. ALA have Dallas and home shooting D side, God shooting snake side, and the Alpha shooting D side, and
  // lose their snake runner off the break. Then the other home player goes to Dallas and Salmon to God; at 11:18 the Alpha
  // player goes through the gateway into the snake. Campbell moves up to Snake 3 and Snake 4, where he's shot (Goldy thinks).
  // The Dallas player goes to the snake wedge, then the brick shooting snake side. ALA move up to D3 then D4; their God
  // player dies running to Snake 1. Rizzardo is shot in D1 right after Salmon moves into the snake.
  // Sea Dogs win at 10:38.
  p3.go(0, 1, RIZZARDO, 'D1').go(0, 1, CAMPBELL, 'S1').go(0, 1, us(2), 'aloha').go(0, 1, us(1), 'bc').go(0, 1, SALMON, 'bc')
    .look(0, 1, us(2), 'their aloha').look(0, 1, us(1), 'their D3').look(0, 1, SALMON, 'their S3')
    .go(0, 1, ua(1), 'God').go(0, 1, ua(2), 'Dallas').go(0, 1, ua(3), 'bc').go(0, 1, ua(4), 'aloha').go(0, 1, ua(5), 'S1')
    .look(0, 1, ua(1), 'their S3').look(0, 1, ua(2), 'their D3').look(0, 1, ua(3), 'their D3').look(0, 1, ua(4), 'their D3')
    .out(0, 1, ua(5)).go(0, 2, CAMPBELL, 'S2')
    .go(1, 1, us(1), 'Dallas').go(1, 1, SALMON, 'God').go(1, 1, us(2), 'S1').go(1, 1, CAMPBELL, 'clover').go(1, 1, ua(2), 'D3')
    .go(1, 2, CAMPBELL, 'S3').go(1, 2, us(1), 'wedge')
    .go(1, 3, CAMPBELL, 'S4').go(1, 3, ua(2), 'D4').out(1, 3, CAMPBELL).go(1, 3, SALMON, 'S1')
    .out(1, 4, RIZZARDO).go(1, 4, us(1), 'mbrick').look(1, 4, us(1), 'their S3').go(1, 4, ua(1), 'S1').out(1, 4, ua(1));

  // 4: ALA's Dorito player takes a minor. Rizzardo is shot and the Sea Dogs lose another, leaving two on the snake side.
  // Campbell wins a two-on-two fight, and Weltz cleans up the last body.
  const p4 = L([RIZZARDO, CAMPBELL, WELTZ, SALMON, us(1)]);
  p4.penalty(1, 1, ua(1), 'minor').out(1, 1, ua(1), undefined, 'Pulled on penalty').out(1, 2, RIZZARDO).out(1, 2, us(1))
    .out(2, 1, ua(2), CAMPBELL).out(2, 2, ua(3), WELTZ);

  // 5: Chantler and Kaus are in. ALA's middle player is shot, Campbell comes into Snake 4, Kaus is picked off in the middle,
  // ALA's setup brick player is shot and takes a minor, and Campbell gets the last one.
  const p5 = L([CHANTLER, KAUS, CAMPBELL, SALMON, us(1)]);
  p5.out(1, 1, ua(1)).go(1, 2, CAMPBELL, 'S4').out(1, 2, KAUS).out(2, 1, ua(2)).penalty(2, 1, ua(2), 'minor').out(2, 2, ua(3), CAMPBELL);

  // 6 (ALA): ALA drops a D-side body (maybe a teammate's shot). Chantler takes a penalty that carries over,
  // so the Sea Dogs start the next point a body down.
  const p6 = L([CHANTLER, WELTZ, CAMPBELL, us(1), us(2)]);
  p6.out(0, 2, ua(1)).note(2, 1, CHANTLER, 'Penalty; Sea Dogs start the next point a body down');

  // 7 (ALA concede): the Sea Dogs start with four. Rizzardo is shot after leaving his Dorito, and Chong pops the top
  // for the inside kill near the end.
  const p7 = L([CHONG, CHANTLER, RIZZARDO, us(1)]);
  p7.go(0, 1, RIZZARDO, 'D1').out(1, 2, RIZZARDO).out(2, 1, ua(1), CHONG);

  // 8: no score before time runs out.
  const p8 = L([us(1), us(2), us(3), us(4), us(5)]);

  return series('wc26-bc-sd-p', 'right', [
    [p1, [2, 2, 1], 'A'], [p2, [2, 4, 2], 'B'], [p3, [2, 4, 1], 'A'], [p4, [1, 2, 2], 'A'], [p5, [1, 2, 2], 'A'],
    [p6, [2, 1, 1], 'B'], [p7, [1, 2, 1], 'A', 'Concede', 1], [p8, [1, 1, 1], 'none', 'Time'],
  ]);
}

/**
 * Quarterfinals, from the broadcast commentary (the captions) plus Goldy's answers to list D. Only what the commentary
 * makes clear is logged; who else was on the field stays Unknown, and players nobody placed stay in the start box.
 */
function legionDynasty(): Point[] {
  const MALLOY = P('legion', 1), JOHNSON = P('legion', 3), KARSLIEV = P('legion', 4), KIRILL = P('legion', 6), JRAB = P('legion', 7);
  const SMOTROV = P('legion', 8), SERGEY = P('legion', 9), VASQUEZ = P('legion', 12);
  const ABJ = P('dynasty', 2), FRYE = P('dynasty', 6), OMARA = P('dynasty', 8), RAU = P('dynasty', 9), URENA = P('dynasty', 10);
  const WEAVER = P('dynasty', 11), YARBER = P('dynasty', 12);
  const ul = (i: number) => UNKNOWN('legion', i), ud = (i: number) => UNKNOWN('dynasty', i);
  const L = (a: string[], b: string[]) => new Logger(a, b);

  // 1: Legion drop two off the break. Rau gets out to the snake insert and catches one, but takes a minor.
  const p1 = L([ul(1), ul(2), ul(3), ul(4), ul(5)], [RAU, ud(1), ud(2), ud(3), ud(4)]);
  p1.out(0, 1, ud(1)).out(0, 1, ud(2)).go(0, 2, RAU, 'insert').penalty(1, 1, RAU, 'minor').out(1, 1, RAU, undefined, 'Pulled on penalty');

  // 2 (Dynasty): Vasquez is picked off running wide on the Dorito side. Weaver goes up the middle and shoots Kirill, crawls
  // to the inside of the snake behind the little wedge (their Snake 3), and shoots Karsliev, then Sergey in the tower.
  const p2 = L([VASQUEZ, KIRILL, KARSLIEV, SERGEY, ul(1)], [WEAVER, ud(1), ud(2), ud(3), ud(4)]);
  p2.go(0, 1, VASQUEZ, 'can').out(0, 1, VASQUEZ).go(0, 1, SERGEY, 'aloha').go(0, 2, WEAVER, 'miniwall')
    .out(1, 1, KIRILL, WEAVER).go(1, 2, WEAVER, 'S4').out(1, 2, KARSLIEV, WEAVER).out(1, 3, SERGEY, WEAVER);

  // 3: ABJ into the snake, but Weaver is shot early; Legion lose Sergey on the fill. Urena dives into Snake 3, Malloy comes
  // around and bunkers him, and Urena's major pulls ABJ and Omara. Frye attacks the D side and Rabackoff shoots him.
  const p3 = L([SERGEY, VASQUEZ, MALLOY, JRAB, ul(1)], [ABJ, WEAVER, URENA, OMARA, FRYE]);
  p3.go(0, 1, ABJ, 'S2').go(0, 1, VASQUEZ, 'D3').out(0, 1, WEAVER).out(0, 2, SERGEY).go(0, 2, URENA, 'S3')
    .go(1, 1, MALLOY, 'S4').out(1, 1, URENA, MALLOY).penalty(1, 1, URENA, 'major')
    .out(1, 1, ABJ, undefined, 'Pulled on penalty').out(1, 1, OMARA, undefined, 'Pulled on penalty').out(1, 2, FRYE, JRAB);

  // 4: Yarber is caught crossing from the Aloha tower to the mini wall. ABJ crosses onto Legion's side and is shot by his
  // own teammate (Urena), Urena is lost too, Rabackoff threads through the center, and Frye goes last.
  const p4 = L([JRAB, KARSLIEV, ul(1), ul(2), ul(3)], [YARBER, ABJ, URENA, FRYE, OMARA]);
  p4.go(0, 1, YARBER, 'aloha').out(0, 2, YARBER).go(1, 1, ABJ, 'S4').out(1, 1, ABJ, undefined, 'Other')
    .note(1, 1, ABJ, 'Shot by a teammate (Urena)').out(1, 2, URENA).go(2, 1, JRAB, 'mbrick').out(2, 2, FRYE);

  // 5 (Dynasty): all five in alive: Rau D1, Yarber the Dorito brick, Frye D2, Omara the mini wall, Urena Snake 2. Malloy is
  // picked off going to the mini wall. Rau and Frye move up to D3 and D4, Omara to the wedge, Urena to Snake 4. Rau runs
  // through the middle and shoots Smotrov and Karsliev, Sergey is shot from the D side, and Urena gets Johnson.
  const p5 = L([KARSLIEV, MALLOY, SMOTROV, SERGEY, JOHNSON], [RAU, YARBER, FRYE, OMARA, URENA]);
  p5.go(0, 1, RAU, 'D1').go(0, 1, YARBER, 'dbrick').go(0, 1, FRYE, 'D2').go(0, 1, OMARA, 'miniwall').go(0, 1, URENA, 'S2')
    .go(0, 1, KARSLIEV, 'S3').go(0, 1, SMOTROV, 'miniwall').go(0, 1, SERGEY, 'bc').go(0, 1, JOHNSON, 'D2').out(0, 2, MALLOY)
    .go(1, 1, RAU, 'D3').go(1, 1, FRYE, 'D4').go(1, 1, URENA, 'S3').go(1, 2, OMARA, 'wedge').go(1, 2, URENA, 'S4')
    .go(1, 3, RAU, 'their miniwall').out(1, 3, SMOTROV, RAU).out(1, 3, KARSLIEV, RAU).out(2, 1, SERGEY).out(2, 1, JOHNSON, URENA);

  // 6 (Dynasty): Urena to the mini wall (Snake 3), Malloy up to Snake 4, and Kirill to the Dorito brick. Vasquez is shot off
  // the D side and Sergey fills D1. Rau comes through and shoots Kirill but is shot by Karsliev, who goes too. Yarber goes up
  // to the big brick. Malloy is caught retreating, and Yarber shoots Sergey.
  const p6 = L([MALLOY, KIRILL, VASQUEZ, SERGEY, KARSLIEV], [URENA, YARBER, RAU, FRYE, ud(1)]);
  p6.go(0, 1, URENA, 'S3').go(0, 1, MALLOY, 'S4').go(0, 1, KIRILL, 'dbrick').out(0, 1, VASQUEZ).go(0, 2, SERGEY, 'D1')
    .go(0, 2, YARBER, 'miniwall').go(1, 1, RAU, 'their miniwall').out(1, 1, KIRILL, RAU).out(1, 1, RAU, KARSLIEV).out(1, 2, KARSLIEV)
    .go(1, 2, YARBER, 'dbrick').out(2, 1, MALLOY).out(2, 2, SERGEY, YARBER);

  // 7: Frye makes it into D1, but Yarber is shot going up the middle and ABJ crossing into the 50. Karsliev owns the 50,
  // wraps, and shoots Omara in the mini wall. Frye tries a last attack and is shot.
  const p7 = L([KARSLIEV, ul(1), ul(2), ul(3), ul(4)], [FRYE, YARBER, ABJ, OMARA, ud(1)]);
  p7.go(0, 1, FRYE, 'D1').go(0, 1, OMARA, 'miniwall').out(0, 2, YARBER).out(1, 1, ABJ).go(1, 1, KARSLIEV, 'mbrick')
    .out(2, 1, OMARA, KARSLIEV).out(2, 2, FRYE);

  // 8 (Dynasty): ABJ and Karsliev both make it to Snake 3, and Omara to the wedge. Sergey takes one off the break. ABJ shoots
  // Karsliev and is shot by Malloy. Dynasty shoot Rabackoff, Vasquez moves up and trades with Frye, and Yarber (with Omara)
  // catches Malloy reloading at the snake insert.
  const p8 = L([JRAB, SERGEY, KARSLIEV, MALLOY, VASQUEZ], [ABJ, OMARA, FRYE, YARBER, ud(1)]);
  p8.go(0, 1, ABJ, 'S3').go(0, 1, KARSLIEV, 'S3').go(0, 1, OMARA, 'wedge').go(0, 1, MALLOY, 'S1').out(0, 2, SERGEY)
    .out(1, 1, KARSLIEV, ABJ).out(1, 1, ABJ, MALLOY).out(1, 2, JRAB).out(1, 2, VASQUEZ, FRYE).out(1, 2, FRYE, VASQUEZ)
    .go(2, 1, MALLOY, 'insert').out(2, 1, MALLOY, YARBER);

  // 9: Frye is shot on the break going to D1. Malloy gets through the gap and trades with ABJ. Urena, Rabackoff, and Smotrov
  // move up; Vasquez slides into D4, Weaver gets to D1, Omara the wedge, Smotrov the mini wall, and Urena backs up to
  // Snake 2. Rabackoff shoots Omara, and Legion finish Weaver and Urena.
  const p9 = L([MALLOY, JRAB, SMOTROV, VASQUEZ, ul(1)], [FRYE, ABJ, URENA, WEAVER, OMARA]);
  p9.go(0, 1, FRYE, 'D1').out(0, 1, FRYE).go(0, 1, MALLOY, 'S1').go(0, 1, ABJ, 'S2').out(0, 2, MALLOY, ABJ).out(0, 2, ABJ, MALLOY)
    .go(1, 1, URENA, 'S3').go(1, 1, SMOTROV, 'miniwall').go(1, 1, VASQUEZ, 'D4').go(1, 2, WEAVER, 'D1').go(1, 2, OMARA, 'wedge')
    .go(1, 3, URENA, 'S2').out(2, 1, OMARA, JRAB).out(2, 2, WEAVER).out(2, 2, URENA);

  // 10: Frye goes inside-out into D3, then the Dorito brick; Yarber to D2, Omara the Aloha tower, and ABJ into the snake with
  // Urena behind him. Vasquez is shot. ABJ crosses the gap, two more Legion go, then ABJ. Omara is shot coming through,
  // and Yarber runs at Smotrov in the can; the refs rule Smotrov shot him first, so Legion win 6-4.
  const p10 = L([VASQUEZ, SMOTROV, ul(1), ul(2), ul(3)], [FRYE, YARBER, OMARA, ABJ, URENA]);
  p10.go(0, 1, FRYE, 'D3').go(0, 1, YARBER, 'D2').go(0, 1, OMARA, 'aloha').go(0, 1, ABJ, 'S1').go(0, 1, SMOTROV, 'can')
    .go(0, 2, FRYE, 'dbrick').go(0, 2, ABJ, 'S3').go(0, 2, URENA, 'S2').out(1, 1, VASQUEZ).go(1, 2, ABJ, 'S4')
    .out(1, 2, ul(1)).out(1, 2, ul(2)).out(1, 2, ABJ).out(2, 1, OMARA).out(2, 2, YARBER, SMOTROV);

  return series('wc26-qf-leg-p', 'left', [
    [p1, [2, 1, 1], 'A'], [p2, [2, 3, 1], 'B'], [p3, [2, 2, 1], 'A'], [p4, [2, 2, 2], 'A'], [p5, [2, 3, 1], 'B'],
    [p6, [2, 2, 2], 'B'], [p7, [2, 1, 2], 'A'], [p8, [2, 2, 1], 'B'], [p9, [2, 3, 2], 'A'], [p10, [2, 2, 2], 'A'],
  ]);
}

/** X Factor 3, Ranger Warsaw 2 (X Factor came back from 0-2; time ran out in the sixth point). Ranger started left. */
function xFactorRanger(): Point[] {
  const BAYLESS = P('xfactor', 1), BILLY = P('xfactor', 2), DANNER = P('xfactor', 4), GUEST = P('xfactor', 5), JACKSON = P('xfactor', 6);
  const NINIOS = P('xfactor', 9);
  const ux = (i: number) => UNKNOWN('xfactor', i), ur = (i: number) => UNKNOWN('ranger', i);
  const RW = [ur(1), ur(2), ur(3), ur(4), ur(5)];
  const L = (a: string[]) => new Logger(a, RW);

  // 1 (Ranger): Ranger lose their runner going up and over, but shoot Billy, and Guest catches one too. Ninios gets to
  // Snake 1 and Bayless to D1. Ranger have the Aloha tower looking snake way, D1, the back center looking Dorito way, and
  // Snake 3. Bayless moves to D3 with Danner behind him in D2. Ranger's Snake 3 player wraps the inside onto X Factor's
  // side and shoots Bayless, then backs up to his Snake 4 and shoots Ninios down the wire. Danner goes last.
  const p1 = L([GUEST, BILLY, DANNER, BAYLESS, NINIOS]);
  p1.out(0, 1, ur(1)).out(0, 1, BILLY).out(0, 2, GUEST).go(0, 1, NINIOS, 'S1').go(0, 1, BAYLESS, 'D1')
    .go(0, 1, ur(2), 'aloha').look(0, 1, ur(2), 'their S3').go(0, 1, ur(3), 'D1').go(0, 1, ur(4), 'bc').look(0, 1, ur(4), 'their D3')
    .go(0, 1, ur(5), 'S3').go(1, 1, BAYLESS, 'D3').go(1, 1, DANNER, 'D2').go(1, 2, ur(5), 'S5').out(1, 2, BAYLESS, ur(5))
    .go(1, 3, DANNER, 'D1').go(2, 1, ur(5), 'S4').out(2, 1, NINIOS, ur(5)).out(2, 2, DANNER);

  // 2 (Ranger): both snake players get to Snake 3 (Billy for X Factor). Ninios takes a penalty for a loader hit, which pulls
  // Jackson out of the middle, and X Factor lose another early. Ranger spread across D1, the tower, the back center, Snake 1,
  // and Snake 3, and slow-play it. Billy pops the top and is shot, and X Factor give up the point.
  const p2 = L([BILLY, NINIOS, JACKSON, BAYLESS, ux(1)]);
  p2.go(0, 1, BILLY, 'S3').go(0, 1, ur(1), 'S3').penalty(0, 1, NINIOS, 'minor').out(0, 1, JACKSON, undefined, 'Pulled on penalty')
    .out(0, 1, ux(1)).go(0, 1, ur(2), 'D1').go(0, 1, ur(3), 'aloha').go(0, 1, ur(4), 'bc').go(0, 1, ur(5), 'S1')
    .go(1, 1, BAYLESS, 'D3').go(1, 1, ur(1), 'S3 outside').out(1, 2, BILLY);

  // 3 (X Factor): Bayless is lost off the break, but X Factor shoot Ranger's snake insert. Danner holds the back center
  // looking Dorito way. Ranger back up to Snake 1 and move the Aloha tower player to the mini wall to look down the snake.
  // Jackson probes the middle, and Ninios joins Billy in the snake. X Factor shoot the body in front of Ninios, but Ninios
  // is shot from the mini wall; Jackson shoots that player, then the D1 player retreating to the can.
  const p3 = L([BAYLESS, DANNER, JACKSON, NINIOS, BILLY]);
  p3.out(0, 1, BAYLESS).go(0, 1, DANNER, 'bc').look(0, 1, DANNER, 'their D3').go(0, 1, BILLY, 'S3').go(0, 1, ur(1), 'insert')
    .go(0, 1, ur(2), 'aloha').go(0, 1, ur(3), 'D1').go(0, 1, ur(4), 'bc').go(0, 1, ur(5), 'S3').out(0, 2, ur(1))
    .go(1, 1, ur(5), 'S1').go(1, 1, ur(2), 'miniwall').look(1, 1, ur(2), 'S3').go(1, 1, JACKSON, 'miniwall').go(1, 2, NINIOS, 'S2')
    .out(2, 1, ur(5)).out(2, 1, NINIOS, ur(2)).out(2, 2, ur(2), JACKSON).go(2, 2, ur(3), 'can').out(2, 2, ur(3), JACKSON);

  // 4 (X Factor): both teams lose their Dorito can off the break. Ranger send two to the bricks on the 50. Billy crosses the
  // 50 right away and shoots one, fights across to Snake 5 for the inside kill, and gets a third. Ninios gets the last one.
  const p4 = L([BILLY, NINIOS, ux(1), ux(2), ux(3)]);
  p4.go(0, 1, ux(1), 'can').out(0, 1, ux(1)).go(0, 1, ur(1), 'can').out(0, 1, ur(1)).go(0, 1, ur(2), 'dbrick').go(0, 1, ur(3), 'mbrick')
    .go(0, 1, BILLY, 'S4').out(1, 1, ur(3), BILLY).go(1, 2, BILLY, 'S5').out(1, 2, ur(2), BILLY).out(2, 1, ur(4), BILLY)
    .out(2, 2, ur(5), NINIOS);

  // 5 (X Factor): Bayless is shot off the break, and Ranger lose both their D side players. Danner goes from the tower back
  // to the can, Jackson fills D2, and Billy and Ninios work the snake. They pinch out the back center and Ranger concede.
  const p5 = L([BAYLESS, DANNER, JACKSON, BILLY, NINIOS]);
  p5.out(0, 1, BAYLESS).out(0, 1, ur(1)).out(0, 1, ur(2)).go(0, 1, DANNER, 'aloha').go(0, 1, BILLY, 'S3').go(0, 1, NINIOS, 'S1')
    .go(0, 1, ur(3), 'bc').go(1, 1, DANNER, 'can').go(1, 1, JACKSON, 'D2').out(2, 1, ur(3));

  // 6 (no point, time): Ranger dive a body into the can. Billy wins a gunfight from Snake 4, and Ranger's D2 player is out on
  // a bouncer. Ranger push into the big brick, Jackson takes a bouncer in the back center, and time runs out.
  const p6 = L([BILLY, JACKSON, ux(1), ux(2), ux(3)]);
  p6.go(0, 1, ur(1), 'can').go(0, 1, BILLY, 'S4').go(0, 1, JACKSON, 'bc').out(1, 1, ur(2), BILLY).go(1, 1, ur(3), 'D2').out(1, 1, ur(3))
    .go(1, 2, ur(4), 'mbrick').out(2, 1, JACKSON);

  return series('wc26-qf-xf-p', 'right', [
    [p1, [2, 3, 2], 'B'], [p2, [1, 2, 1], 'B', 'Concede'], [p3, [2, 2, 2], 'A'], [p4, [1, 2, 2], 'A'], [p5, [1, 1, 1], 'A', 'Concede'],
    [p6, [1, 2, 1], 'none', 'Time'],
  ]);
}

/** Damage 3, Heat 1 (time ran out in the fifth point). Damage started left (Goldy). */
function damageHeat(): Point[] {
  const BUSIERE = P('damage', 3), EDWARDS = P('damage', 4), GOLDMAN = P('damage', 5), MARGOTT = P('damage', 9), SCHEHR = P('damage', 10);
  const SMITH = P('damage', 11);
  const DIZON = P('heat', 2), KNYAZEV = P('heat', 3), MICKOWSKI = P('heat', 4), MOORHEAD = P('heat', 5), SALDANA = P('heat', 7);
  const BUFTON = P('heat', 1);
  // "Mouse" is a Damage player the commentary names only by nickname.
  const MOUSE = UNKNOWN('damage', 1), ud = (i: number) => UNKNOWN('damage', i + 1), uh = (i: number) => UNKNOWN('heat', i);
  const L = (a: string[], b: string[]) => new Logger(a, b);

  // 1 (Damage): all ten in alive. Edwards backs up the snake, Goldman gets to Snake 3 then Snake 4, and Smith goes to the
  // wedge, then the brick. Saldana gets to Snake 3 for Heat; Moorhead plays Snake 2, checks Snake 4, and backs off, with
  // Mickowski filling behind. Moorhead goes up the middle and shoots one, but Mouse gets him; Knyazev and Dizon die, and
  // Mickowski is picked off crossing. Saldana is the last one left at the buzzer.
  const p1 = L([EDWARDS, SMITH, GOLDMAN, MOUSE, ud(1)], [SALDANA, MOORHEAD, MICKOWSKI, KNYAZEV, DIZON]);
  p1.go(0, 1, EDWARDS, 'S1').go(0, 1, GOLDMAN, 'S3').go(0, 2, SMITH, 'wedge').go(0, 1, MOORHEAD, 'S2').go(0, 2, SALDANA, 'S3')
    .go(1, 1, SMITH, 'mbrick').go(1, 1, GOLDMAN, 'S4').go(1, 1, MICKOWSKI, 'S1').go(1, 2, MOORHEAD, 'their miniwall')
    .out(1, 2, ud(1), MOORHEAD).out(1, 2, MOORHEAD, MOUSE).out(1, 3, KNYAZEV).out(1, 3, DIZON).out(2, 1, MICKOWSKI);

  // 2 (Damage, Heat concede): Dizon is shot on the break. Busiere and Goldman take the snake, Schehr D3, Margott the back
  // center. Moorhead crawls from Snake 1 to Snake 2 and Snake 3 with Saldana; Bufton holds the back center. Busiere crosses
  // into D1. Goldman comes through and shoots Moorhead but is cleaned off, Edwards wins the gunfight with Saldana, Bufton
  // attacks the D side, and Mickowski goes to the back corner temple. Heat concede the 4-on-2.
  const p2 = L([BUSIERE, GOLDMAN, MARGOTT, EDWARDS, SCHEHR], [DIZON, MOORHEAD, SALDANA, MICKOWSKI, BUFTON]);
  p2.out(0, 1, DIZON).go(0, 1, BUSIERE, 'S1').go(0, 1, GOLDMAN, 'S3').go(0, 1, SCHEHR, 'D3').go(0, 1, MARGOTT, 'bc')
    .go(0, 1, MOORHEAD, 'S1').go(0, 1, SALDANA, 'S3').go(0, 1, BUFTON, 'bc').go(0, 2, MOORHEAD, 'S2').go(1, 1, MOORHEAD, 'S3')
    .go(1, 1, MICKOWSKI, 'S1').go(1, 2, BUSIERE, 'D1').go(2, 1, GOLDMAN, 'S4').out(2, 1, MOORHEAD, GOLDMAN).out(2, 1, GOLDMAN)
    .out(2, 1, SALDANA, EDWARDS).go(2, 2, BUFTON, 'D1').go(2, 2, MICKOWSKI, 'God');

  // 3 (Damage): Heat go heavy on the Dorito side with Moorhead and Dizon, but Saldana is shot on the break. Smith gets to the
  // center wedge, then the brick looking snake way; Margott holds the back center and Damage put a body in the can.
  // Moorhead crosses from the tower to Snake 3, and Mickowski comes off the snake side. Heat give up the point.
  const p3 = L([SMITH, GOLDMAN, EDWARDS, MARGOTT, ud(1)], [DIZON, BUFTON, MICKOWSKI, MOORHEAD, SALDANA]);
  p3.out(0, 1, SALDANA).go(0, 1, MOORHEAD, 'aloha').go(0, 1, DIZON, 'D1').go(0, 1, SMITH, 'wedge').go(0, 1, MARGOTT, 'bc')
    .go(0, 1, ud(1), 'can').go(1, 1, SMITH, 'mbrick').look(1, 1, SMITH, 'S4').go(1, 1, MOORHEAD, 'S3').out(1, 1, MICKOWSKI);

  // 4 (Heat): Schehr ("Christian") runs and shoots his way to D3, Knyazev gets to D2 then D3 and is caught, and Smith is
  // caught for the body back. Moorhead holds the back center, Dizon the Dorito tower, Saldana Snake 4, and Goldman the
  // Damage snake. Busiere bumps back to the can. Moorhead shoots Mouse but Busiere gets him; Dizon comes through and
  // trades with the back center; Saldana shoots Busiere.
  const p4 = L([SCHEHR, BUSIERE, GOLDMAN, SMITH, MOUSE], [KNYAZEV, MOORHEAD, DIZON, SALDANA, uh(1)]);
  p4.go(0, 1, SCHEHR, 'D3').go(0, 1, KNYAZEV, 'D2').go(0, 1, MOORHEAD, 'bc').go(0, 1, DIZON, 'tower').go(0, 1, GOLDMAN, 'S3')
    .go(0, 1, MOUSE, 'bc').go(0, 2, KNYAZEV, 'D3').go(0, 2, SALDANA, 'S4').out(1, 1, KNYAZEV).out(1, 1, SMITH)
    .go(1, 2, BUSIERE, 'can').out(2, 1, MOUSE, MOORHEAD).out(2, 1, MOORHEAD, BUSIERE).out(2, 2, DIZON).out(2, 2, BUSIERE, SALDANA);

  // 5 (no point, time): Moorhead gets alive onto Damage's side, Mickowski joins the snake, and Moorhead is shot. Margott is
  // shot out of the back center, Saldana gets Mouse, Mickowski shoots Schehr on the run, and Smith shoots Mickowski as time
  // runs out.
  const p5 = L([MARGOTT, SMITH, SCHEHR, MOUSE, ud(1)], [MOORHEAD, MICKOWSKI, SALDANA, uh(1), uh(2)]);
  p5.go(0, 1, MOORHEAD, 'S1').go(0, 1, MARGOTT, 'bc').go(1, 1, MOORHEAD, 'S4').go(1, 1, MICKOWSKI, 'S1').out(1, 2, MOORHEAD)
    .out(2, 1, MARGOTT).out(2, 1, MOUSE, SALDANA).go(2, 1, SMITH, 'tower').go(2, 2, MICKOWSKI, 'S3').out(2, 2, SCHEHR, MICKOWSKI)
    .out(2, 2, MICKOWSKI, SMITH);

  return series('wc26-qf-dmg-p', 'left', [
    [p1, [2, 3, 1], 'A'], [p2, [2, 2, 2], 'A', 'Concede'], [p3, [1, 1, 1], 'A'], [p4, [2, 2, 2], 'B'], [p5, [1, 2, 2], 'none', 'Time'],
  ]);
}

/** Impact 6, Sea Dogs 0 (mercy rule). Impact started left (Goldy). */
function impactSeaDogs(): Point[] {
  const BCORNELL = P('impact', 1), JCORNELL = P('impact', 2), HARMON = P('impact', 4), KELLEY = P('impact', 5), LEIVAL = P('impact', 6);
  const PARRISH = P('impact', 8), RAINEY = P('impact', 9), VANDERBYL = P('impact', 10), YACHIMEC = P('impact', 11);
  const CAMPBELL = P('seadogs', 2), CHANTLER = P('seadogs', 3), CHONG = P('seadogs', 4), RIZZARDO = P('seadogs', 6), SALMON = P('seadogs', 7);
  const ui = (i: number) => UNKNOWN('impact', i), us = (i: number) => UNKNOWN('seadogs', i);
  const L = (a: string[], b: string[]) => new Logger(a, b);

  // 1: Vanderbyl is shot off the Dorito side, and Rainey is pulled from D3 (a ball broke on him). Harmon and Salmon face
  // off from the big wedges. Parrish ("LJ") plays the snake with Leival filling Snake 1 behind him; Rizzardo moves up to D4.
  // Salmon is torched moving up to the brick (Harmon, cross field), and the Sea Dogs lose Rizzardo too. Parrish runs down
  // and is shot by the Sea Dogs' D3 (Chantler). Leival and Chong trade, and Harmon wins the 1-on-1 with Chantler.
  const p1 = L([VANDERBYL, RAINEY, HARMON, PARRISH, LEIVAL], [SALMON, RIZZARDO, CHANTLER, CHONG, CAMPBELL]);
  p1.out(0, 1, VANDERBYL).go(0, 1, RAINEY, 'D3').go(0, 1, HARMON, 'wedge').go(0, 1, PARRISH, 'S3').go(0, 1, SALMON, 'wedge')
    .go(0, 1, RIZZARDO, 'D3').out(0, 2, RAINEY).go(1, 1, LEIVAL, 'S1').go(1, 1, RIZZARDO, 'D4').go(1, 1, CHANTLER, 'D3')
    .go(1, 1, CHONG, 'insert').go(1, 2, PARRISH, 'S4').go(1, 3, SALMON, 'mbrick').out(1, 3, SALMON, HARMON).out(1, 3, RIZZARDO)
    .out(2, 1, CAMPBELL).out(2, 1, PARRISH, CHANTLER).go(2, 2, LEIVAL, 'S3').out(2, 2, CHONG, LEIVAL).out(2, 2, LEIVAL, CHONG)
    .out(2, 3, CHANTLER, HARMON);

  // 2 (Sea Dogs concede): Impact keep their guns in the pocket and shoot Rizzardo and Campbell off the break, then two more
  // inside. The Sea Dogs give up the point with Chantler still alive.
  const p2 = L([ui(1), ui(2), ui(3), ui(4), ui(5)], [RIZZARDO, CAMPBELL, CHANTLER, us(1), us(2)]);
  p2.out(0, 1, RIZZARDO).out(0, 1, CAMPBELL).out(1, 1, us(1)).out(1, 1, us(2));

  // 3: Impact go up a body on the break. Harmon goes up the middle to the wedge looking Dorito way, Leival and Parrish take
  // the snake, Vanderbyl the big Dorito-side brick, and Brandon Cornell the can, then D1. Campbell plays Snake 3 and Chong
  // creeps up the snake. Leival is shot, Parrish takes over Snake 3, and Campbell is shot. Chantler moves from the back
  // center to the tower and the can and trades. Brandon Cornell launches, shoots Rizzardo, and Chong is shot in the back.
  const p3 = L([HARMON, LEIVAL, PARRISH, VANDERBYL, BCORNELL], [CAMPBELL, CHONG, CHANTLER, RIZZARDO, us(1)]);
  p3.out(0, 1, us(1)).go(0, 1, HARMON, 'wedge').look(0, 1, HARMON, 'their D3').go(0, 1, LEIVAL, 'S3').go(0, 1, PARRISH, 'S2')
    .go(0, 1, VANDERBYL, 'dbrick').go(0, 1, BCORNELL, 'can').go(0, 1, CAMPBELL, 'S3').go(0, 1, CHANTLER, 'bc')
    .go(0, 2, BCORNELL, 'D1').go(1, 1, CHONG, 'S2').out(1, 2, LEIVAL).go(1, 3, PARRISH, 'S3').out(1, 3, CAMPBELL)
    .go(2, 1, CHONG, 'S3').go(2, 1, BCORNELL, 'D3').go(2, 1, CHANTLER, 'tower').go(2, 2, CHANTLER, 'can').out(2, 2, CHANTLER)
    .out(2, 3, RIZZARDO, BCORNELL).out(2, 3, CHONG);

  // 4: The Sea Dogs shoot Justin Cornell going to the can and Leival. Kelley gets into Snake 4 on the break and wins two
  // gunfights, the first with Chong. Brandon Cornell, from the back center, runs down the D side and shoots Rizzardo.
  const p4 = L([JCORNELL, KELLEY, LEIVAL, YACHIMEC, BCORNELL], [CHONG, RIZZARDO, us(1), us(2), us(3)]);
  p4.go(0, 1, JCORNELL, 'can').out(0, 1, JCORNELL).go(0, 1, KELLEY, 'S4').go(0, 1, BCORNELL, 'bc').out(0, 2, LEIVAL)
    .out(1, 1, CHONG, KELLEY).out(1, 2, us(1), KELLEY).out(2, 1, us(2)).go(2, 2, BCORNELL, 'D3').out(2, 2, RIZZARDO, BCORNELL);

  // 5: Brandon Cornell in the back center again. Campbell holds Snake 4 as Impact cross into their D4. Brandon Cornell comes
  // through the middle and shoots Campbell, Vanderbyl wraps and shoots Chong, then trades with Rizzardo.
  const p5 = L([BCORNELL, VANDERBYL, ui(1), ui(2), ui(3)], [CAMPBELL, CHONG, RIZZARDO, us(1), us(2)]);
  p5.go(0, 1, BCORNELL, 'bc').go(1, 1, CAMPBELL, 'S4').go(1, 2, VANDERBYL, 'D4').out(2, 1, CAMPBELL, BCORNELL).out(2, 1, CHONG, VANDERBYL)
    .out(2, 2, RIZZARDO, VANDERBYL).out(2, 2, VANDERBYL, RIZZARDO);

  // 6: Rizzardo walks off the Dorito side and Vanderbyl is shot on the break. Kelley plays the snake. Salmon runs into
  // Impact's back line and trades with Yachimec, Campbell shoots Kelley, Leival is shot, and Brandon Cornell wins the last
  // 1-on-1 on the D side for the mercy rule.
  const p6 = L([KELLEY, BCORNELL, VANDERBYL, YACHIMEC, LEIVAL], [RIZZARDO, SALMON, CAMPBELL, us(1), us(2)]);
  p6.out(0, 1, RIZZARDO).out(0, 1, VANDERBYL).go(0, 1, KELLEY, 'S3').go(0, 1, YACHIMEC, 'bc').go(1, 1, SALMON, 'their bc')
    .out(1, 1, SALMON, YACHIMEC).out(1, 1, YACHIMEC, SALMON).out(1, 2, KELLEY, CAMPBELL).out(1, 2, LEIVAL).out(2, 1, us(1), BCORNELL);

  return series('wc26-qf-imp-p', 'left', [
    [p1, [2, 3, 3], 'A'], [p2, [1, 1, 1], 'A', 'Concede'], [p3, [2, 3, 3], 'A'], [p4, [2, 2, 2], 'A'], [p5, [1, 2, 2], 'A'], [p6, [1, 2, 1], 'A'],
  ]);
}

function match(id: string, a: string, b: string, points: Point[], label = LABEL): Match {
  const now = Date.now();
  return {
    id,
    key: id,
    tournamentId: WC26_TOUR_ID,
    layoutId: WC26_LAYOUT_ID,
    teamA: 'wc26-' + a,
    teamB: 'wc26-' + b,
    pitA: points[0].sideA,
    points,
    timeoutsA: 0,
    timeoutsB: 0,
    label,
    createdAt: now,
    updatedAt: now,
  };
}

const LABEL = 'Wild card, set 1 (from the broadcast)';
const LABEL2 = 'Wild card, set 2 (from the broadcast)';
const LABEL_QF = 'Quarterfinal (from the broadcast)';

/** Adds the two broadcast matches once. A copy someone already added points to is left alone. */
/** Jersey numbers Goldy read off the video (Dec 12). Numbers typed in already are kept. */
const NUMBERS: Record<string, string> = {
  [P('dynasty', 2)]: '92', [P('dynasty', 12)]: '44', [P('dynasty', 8)]: '16', [P('dynasty', 11)]: '21',
  [P('hurricanes', 1)]: '20', [P('hurricanes', 8)]: '53',
  [P('xfactor', 9)]: '3', [P('xfactor', 2)]: '21', [P('xfactor', 6)]: '12', [P('xfactor', 1)]: '22', [P('xfactor', 7)]: '52', [P('xfactor', 4)]: '23',
  [P('heat', 1)]: '18',
  [P('junglecats', 9)]: '22', [P('junglecats', 10)]: '32', [P('junglecats', 2)]: '7', [P('junglecats', 4)]: '21', [P('junglecats', 8)]: '1',
};
const XF15 = { id: 'wc26-xfactor-n15', number: '15', name: 'Unknown' };
/** Players seen in the video whose names aren't known yet. */
const EXTRA: Record<string, Array<{ id: string; number: string; name: string }>> = { 'wc26-xfactor': [XF15] };

export async function seedWorldCup2026Points(): Promise<void> {
  const tour = (await loadTournaments()).find((t) => t.id === WC26_TOUR_ID);
  if (tour) {
    const teams = tour.teams.map((t) => {
      const players = t.players.map((p) => (NUMBERS[p.id] && !p.number ? { ...p, number: NUMBERS[p.id] } : p));
      const extra = (EXTRA[t.id] ?? []).filter((n) => !players.some((p) => p.id === n.id));
      // PR 103 added #32 as "Unknown"; he's Tiner, so that placeholder goes.
      return { ...t, players: [...players.filter((p) => p.id !== UNKNOWN('junglecats', 1)), ...extra] };
    });
    await saveTournament({ ...tour, teams, updatedAt: Date.now() });
  }
  const list = [
    match('wc26-bc-dyn-hur', 'dynasty', 'hurricanes', [dynastyHurricanes(), ...dynastyHurricanesRest()]),
    match('wc26-bc-xf-jc', 'xfactor', 'junglecats', [xFactorJungleCats(), ...xFactorJungleCatsRest()]),
    match('wc26-bc-heat-am', 'heat', 'aftermath', heatAftermath(), LABEL2),
    match('wc26-bc-sd-ala', 'seadogs', 'ala', seaDogsAla(), LABEL2),
    match('wc26-qf-leg-dyn', 'legion', 'dynasty', legionDynasty(), LABEL_QF),
    match('wc26-qf-xf-rw', 'xfactor', 'ranger', xFactorRanger(), LABEL_QF),
    match('wc26-qf-dmg-heat', 'damage', 'heat', damageHeat(), LABEL_QF),
    match('wc26-qf-imp-sd', 'impact', 'seadogs', impactSeaDogs(), LABEL_QF),
  ];
  for (const m of list) {
    const have = await loadMatch(m.id);
    if (!have) await saveMatch(withPlayedDay(m));
    // Older seeded copies get the newest points, unless someone added points of their own there.
    else if (have.points.every((p) => m.points.some((q) => q.id === p.id))) await saveMatch({ ...have, points: m.points, label: m.label, updatedAt: Date.now() });
  }
}

/** Copies added before Dec 25 get the day they were played. */
export async function dateWorldCup2026Broadcast(): Promise<void> {
  for (const id of WC26_BROADCAST) {
    const m = await loadMatch(id);
    if (m && !m.dayOnly) await saveMatch(withPlayedDay(m));
  }
}
