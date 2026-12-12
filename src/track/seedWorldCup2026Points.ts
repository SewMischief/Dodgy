import type { Match, Phase, Point, TeamKey, TrackEvent } from './types';
import { loadMatch, loadTournaments, saveMatch, saveTournament } from './store';
import { WC26_LAYOUT_ID, WC26_TOUR_ID } from './seedWorldCup2026';

/**
 * Both early Sunday wild card matches (set 1) at the 2026 World Cup, logged from the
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
  can: [9, 35], aloha: [29, 50], tower: [48, 29], bc: [8.5, 60], miniwall: [37.5, 70], wedge: [56.5, 75.5], insert: [9, 81],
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
  const DIPOLITO = P('junglecats', 2), UNK1 = UNKNOWN('junglecats', 1), UNK2 = UNKNOWN('junglecats', 2), OLLER = P('junglecats', 4), SMITH = P('junglecats', 8);
  return point('wc26-bc-xf-p1', [KOVAR, GUEST, DANNER, NINIOS, BERNACCHIA], [DIPOLITO, UNK1, UNK2, OLLER, SMITH], [2, 2, 2], [
    // X Factor started on the left and the Jungle Cats on the right (Goldy, from the video).
    // Breakout: Bernacchia to Snake 4 with Kovar and Ninios behind him, Guest launches up to the middle brick, Danner back center.
    // Jungle Cats: Dipolito Dorito side, #32 in the middle, an unnamed back player, Oller and Smith snake side.
    move(0, 1, 'A', KOVAR, [3.2, 46, 16, 92, 51, 103.5]),
    move(0, 1, 'A', GUEST, [3.2, 53, 30, 62, 55, 64, 71.5, 67]),
    move(0, 1, 'A', DANNER, [3.2, 60, 8.5, 60]),
    move(0, 1, 'A', NINIOS, [3.2, 67, 16, 92, 35.5, 103]),
    move(0, 1, 'A', BERNACCHIA, [3.2, 74, 20, 94, 52, 106, 66.5, 101.5]),
    move(0, 1, 'B', DIPOLITO, [146.8, 74, 138, 34, 130, 24]),
    move(0, 1, 'B', UNK1, [146.8, 67, 134, 52, 123, 50]),
    move(0, 1, 'B', UNK2, [146.8, 60, 141.5, 60]),
    move(0, 1, 'B', OLLER, [146.8, 53, 134, 92, 99, 103.5]),
    move(0, 1, 'B', SMITH, [146.8, 46, 130, 94, 98, 106, 83.5, 101.5]),
    // Ninios, in the snake, sends paint over toward the Dorito side.
    aim(0, 1, 'A', NINIOS, 35.5, 103, 49, 89),
    // Guest shoots Smith out of Snake 4.
    out(0, 2, 'B', SMITH, 83.5, 101.5, GUEST),
    // A kill from the Aloha tower takes Dipolito (shooter not named).
    out(1, 1, 'B', DIPOLITO, 130, 24),
    // #32 counters up the middle at Guest; Guest comes around the other way and they trade. The back player shifts to the Dorito side (Goldy's best guess).
    move(1, 2, 'B', UNK1, [123, 50, 104, 58, 88, 62]),
    move(1, 2, 'A', GUEST, [71.5, 67, 72, 61, 76, 61]),
    move(1, 2, 'B', UNK2, [141.5, 60, 140, 46, 141.5, 35]),
    out(1, 2, 'B', UNK1, 88, 62, GUEST),
    out(1, 2, 'A', GUEST, 76, 61, UNK1),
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
  // Yosh back center on the snake, Urena to Snake 4. Brown fills to the Aloha tower. Frye pops up on the brick and is shot,
  // then Urena. Omara runs dry and goes back to Snake 1. Bell takes the big brick, Dyer crosses the 50 and pinches Yosh. Dynasty concede.
  l = new Logger([OMARA, YOSH, URENA, FRYE, WEAVER], [BRINKMAN, BROWN, BELL, DYER, uh(1)]);
  l.go(0, 1, OMARA, 'S2').go(0, 1, YOSH, 'bc').go(0, 1, URENA, 'S4').go(0, 1, FRYE, 'dbrick')
    .go(0, 1, uh(1), 'D3').go(0, 1, BRINKMAN, 'wedge').go(0, 1, BROWN, 'bc').go(0, 1, DYER, 'S3')
    .look(0, 2, YOSH, 'S4').out(0, 2, FRYE).go(0, 2, BROWN, 'aloha')
    .out(1, 1, URENA).go(1, 2, OMARA, 'S1')
    .go(2, 1, BELL, 'mbrick').go(2, 1, DYER, 'their S5').out(2, 2, YOSH, DYER);
  add(8, l, [2, 2, 2], 'B', 'Concede');

  // Point 9: Weaver Dorito side, ABJ runs out and around, Omara to the middle. Brinkman (their wedge) catches Urena filling.
  // Brown is out on a bouncer. Omara goes up the middle and kills Dyer, then Yarber and Weaver shoot the two Dorito-side fills.
  l = new Logger([WEAVER, ABJ, OMARA, URENA, YARBER], [BRINKMAN, BROWN, DYER, uh(1), uh(2)]);
  l.go(0, 1, WEAVER, 'D2').go(0, 1, OMARA, 'miniwall').go(0, 1, YARBER, 'can').go(0, 1, URENA, 'bc')
    .go(0, 1, BRINKMAN, 'wedge').go(0, 1, DYER, 'S3')
    .go(0, 2, URENA, 'aloha').out(0, 2, URENA, BRINKMAN).go(0, 2, ABJ, 'S2').out(0, 2, BROWN).note(0, 2, BROWN, 'Out on a bouncer')
    .go(1, 1, OMARA, 'wedge').out(1, 2, DYER, OMARA)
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
  const MCGOWAN = P('junglecats', 3), OLLER = P('junglecats', 4), SMITH = P('junglecats', 8), STEPHENS = P('junglecats', 9), TINER = P('junglecats', 10);
  // Unknown Jungle Cats start at 2: "unknown1" is #32 on the roster.
  const ux = (i: number) => UNKNOWN('xfactor', i), uj = (i: number) => UNKNOWN('junglecats', i + 1);
  const pts: Point[] = [];
  const add = (n: number, l: Logger, beats: Point['beats']) => pts.push(point(`wc26-bc-xf-p${n}`, l.a, l.b, beats, l.evs, xfSide(n)));

  // Point 2: X Factor doubles the back center, and Billy is shot going to Snake 4. Jackson counters, bunkers Stephens
  // at the Dorito brick, sits in their can, and is shot by their Dorito player. Roberts D3 then D4, Danner D1, Kovar Snake 3.
  // Jungle Cat #1, likely Smith, goes to the clover off the break (Goldy). Roberts runs Tiner down and they trade. Kovar shoots Smith.
  let l = new Logger([BILLY, JACKSON, KOVAR, ROBERTS, DANNER], [STEPHENS, SMITH, TINER, uj(1), uj(2)]);
  l.go(0, 1, JACKSON, 'bc').go(0, 1, DANNER, 'D1').go(0, 1, ROBERTS, 'D3').go(0, 1, KOVAR, 'S3').go(0, 1, BILLY, 'S2')
    .go(0, 1, STEPHENS, 'dbrick').go(0, 1, SMITH, 'clover').note(0, 1, SMITH, 'Likely Smith (#1)').go(0, 1, TINER, 'D3').go(0, 1, uj(1), 'D1').out(0, 2, BILLY)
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
  // The Jungle Cats included #32, #7, and Stephens #22 (Goldy). Everyone was out by the end, so deaths are right, but who went
  // which way (and the other two) isn't known yet.
  l = new Logger([JACKSON, DANNER, NINIOS, BILLY, ux(1)], [JC32.id, JC07.id, STEPHENS, uj(2), uj(3)]);
  l.go(0, 1, JACKSON, 'can').go(0, 1, DANNER, 'insert').look(0, 1, JACKSON, 'their D3').look(0, 1, DANNER, 'their S3')
    .go(0, 1, STEPHENS, 'wedge').go(0, 1, JC32.id, 'D1')
    .penalty(0, 2, uj(2), 'minor').out(0, 2, uj(2), undefined, 'Pulled on penalty').out(0, 2, uj(3)).out(0, 2, JC07.id)
    .go(1, 1, DANNER, 'wedge').go(1, 1, NINIOS, 'S3').go(1, 1, BILLY, 'S4')
    .go(2, 1, NINIOS, 'S5').out(2, 1, STEPHENS, NINIOS).note(2, 1, STEPHENS, 'Which Jungle Cat? Not known')
    .out(2, 2, JC32.id, DANNER).note(2, 2, JC32.id, 'Which Jungle Cat? Not known');
  add(6, l, [2, 2, 2]);
  return pts;
}

function match(id: string, a: string, b: string, points: Point[]): Match {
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
    label: LABEL,
    createdAt: now,
    updatedAt: now,
  };
}

const LABEL = 'Wild card, set 1 (from the broadcast)';

/** Adds the two broadcast matches once. A copy someone already added points to is left alone. */
const JC32 = { id: UNKNOWN('junglecats', 1), number: '32', name: 'Unknown' };
const JC07 = { id: 'wc26-junglecats-n7', number: '7', name: 'Unknown' };
const XF15 = { id: 'wc26-xfactor-n15', number: '15', name: 'Unknown' };

export async function seedWorldCup2026Points(): Promise<void> {
  // Jersey numbers Goldy read off the video (Dec 12): Drew Bell wore #20 and Kaito Warner #53; X Factor's Ninios #3, Bernacchia #21, Jackson #12, Bayless #22, Kovar #52, and Danner #23; Jungle Cats' Stephens #22 and #7. Numbers typed in already are kept.
  const tour = (await loadTournaments()).find((t) => t.id === WC26_TOUR_ID);
  if (tour) {
    const teams = tour.teams.map((t) => {
      if (t.id === 'wc26-junglecats') {
        const players = t.players.map((p) => (p.id === P('junglecats', 9) && !p.number ? { ...p, number: '22' } : p));
        return { ...t, players: [...players, ...[JC32, JC07].filter((n) => !players.some((p) => p.id === n.id))] };
      }
      if (t.id === 'wc26-xfactor') {
        const num: Record<string, string> = { [P('xfactor', 9)]: '3', [P('xfactor', 2)]: '21', [P('xfactor', 6)]: '12', [P('xfactor', 1)]: '22', [P('xfactor', 7)]: '52', [P('xfactor', 4)]: '23' };
        const players = t.players.map((p) => (num[p.id] && !p.number ? { ...p, number: num[p.id] } : p));
        return { ...t, players: players.some((p) => p.id === XF15.id) ? players : [...players, XF15] };
      }
      if (t.id === 'wc26-hurricanes') {
        const num: Record<string, string> = { [P('hurricanes', 1)]: '20', [P('hurricanes', 8)]: '53' };
        return { ...t, players: t.players.map((p) => (num[p.id] && !p.number ? { ...p, number: num[p.id] } : p)) };
      }
      return t;
    });
    await saveTournament({ ...tour, teams, updatedAt: Date.now() });
  }
  const list = [
    match('wc26-bc-dyn-hur', 'dynasty', 'hurricanes', [dynastyHurricanes(), ...dynastyHurricanesRest()]),
    match('wc26-bc-xf-jc', 'xfactor', 'junglecats', [xFactorJungleCats(), ...xFactorJungleCatsRest()]),
  ];
  for (const m of list) {
    const have = await loadMatch(m.id);
    if (!have) await saveMatch(m);
    // Devices that got only point 1 (Dec 12) get all of set 1, with point 1 redrawn to Goldy's bunker numbering,
    // unless someone already logged more points there.
    else if (have.points.length === 1 && have.points[0].id === m.points[0].id) await saveMatch({ ...have, points: m.points, label: LABEL, updatedAt: Date.now() });
  }
}
