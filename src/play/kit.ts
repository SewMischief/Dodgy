// What the game (game.js) plays with: fields, bunkers, and colors, all Dodgy's own. main.ts fills it in once, before the
// game loads. Everything is a copy, so nothing the game does can reach a saved field.
import * as THREE from 'three';
import { canFlipOver, colorsOf, footprint, modelOf, palette, placedHeight, setPalette, typeById } from '../lib/library';
import { lookById, type Look } from '../lib/look';
import { KITS, NO_PICKS, SET_LOGOS, wornLogos, type LogoPic } from '../lib/logos';
import { mirrorHalf } from '../lib/mirror';
import { NXL_2026_LAYOUTS } from '../lib/nxlLayouts';
import { bunkerGeometry } from '../lib/scene3d';
import { worldCupLayout } from '../lib/seed';
import { exampleLayouts } from '../field/examples';
import { FIELD_LENGTH, type BunkerType, type Orientation, type PlacedBunker } from '../lib/types';
import type { LaneShot, LaneStart } from '../lanes/lanes';
import { bunkerLabel } from './drill';
import type { AfterTeach, OpenBreakouts, OurRun, PlayField, PlaySetup } from './setup';
import type { Taught } from './lessons';

/** One kind of bunker in one pose, worked out the first time a field uses it. */
export interface Kind {
  n: string;
  shape: BunkerType['shape'];
  plain: boolean;
  length: number;
  w: number;
  h: number;
  o: Orientation;
  /** The ground it covers, around its middle. */
  p: Array<[number, number]>;
  /** The tip, for the sloped ones that only hide you behind it. */
  k?: [number, number];
  geometry: () => THREE.BufferGeometry;
}
interface GameBunker { type: string; label: string; x: number; y: number; rot: number; flip: boolean; col: [string, string]; logo?: string; dbsLogo?: string }
interface GameField {
  key: string;
  name: string;
  bunkers: GameBunker[];
  /** Picked for it in Build: 0 normal, 1 worn, 2 Worn DBS. With none, it's Play's setting. */
  kit?: number;
}

export let LOOK: Look;
/** The field's bunker colors: the body, and the tops. */
export let VINYL: [string, string];
export let LAYOUTS: GameField[] = [];
/** The logos the bunkers wear (src/lib/logoPaint.ts draws them, and loads only if there are any). */
export let LOGOS: LogoPic[] = [];
/** An iPhone, not an iPad: fewer buttons to start with. */
export let PHONE = false;
/** Your jersey number, or nothing. */
export let NUMBER = '';
/** Your team's jersey: UJ-A is 10 Years, and UJ-B is the space alien. */
export let JERSEY: 'A' | 'B' = 'A';
/** Opened to shoot a lane from Plan or Walk (the last part of game.js), and where a shot to save and a slide go. */
export let LANE: LaneStart | undefined;
export let onShot: (s: LaneShot) => void = () => {};
export let onSlide: (pic: Blob) => void = () => {};
/** The logo was tapped, or one of the round buttons beside it: where to go. */
export let onLeave: (to?: string) => void = () => {};
/** The game is up: true, or it can't draw here: false. */
export let onOpen: (up: boolean) => void = () => {};

/** The breakouts the players run, by layout. */
export const TAUGHT: Record<string, Taught> = {};
/** Opens a layout's breakouts (TeachAi.tsx). Not in Field Day, or when the game is on its own. */
export let onTeach: ((layout: string, with_: OpenBreakouts) => void) | undefined;
let after: (layout: string, ours: OurRun, go?: AfterTeach) => void = () => {};
/** The game says here what happens when that page closes. */
export const onTaught = (f: typeof after) => void (after = f);
export function taught(layout: string, t: Taught, ours: OurRun, go?: AfterTeach) {
  TAUGHT[layout] = t;
  after(layout, ours, go);
}

let library: BunkerType[] = [];
const poses = new Map<string, { t: BunkerType; o: Orientation; over: boolean }>();
const kinds = new Map<string, Kind>();

export function kind(key: string): Kind {
  let k = kinds.get(key);
  if (!k) kinds.set(key, (k = makeKind(poses.get(key)!)));
  return k;
}

/** A bunker of this kind as the logo painter wants it. */
export const poseOf = (key: string) => poses.get(key)!;

function makeKind({ t, o, over }: { t: BunkerType; o: Orientation; over: boolean }): Kind {
  const geometry = () => {
    const g = bunkerGeometry(t, o, over);
    // The game reads triangles three corners at a time. A bunker without a model of its own comes with shared corners.
    return g.index ? g.toNonIndexed() : g;
  };
  const drawn = t.shape === 'plus' ? footprint(t, o) : null;
  const peak = /triangle|pyramid/.test(t.shape) ? modelOf(t)?.peak : undefined;
  const mid = (from: 0 | 1, size: number) => {
    const v = peak!.filter((_, i) => i % 2 === from);
    return (v.reduce((a, b) => a + b, 0) / v.length) * size;
  };
  return {
    n: t.name,
    shape: t.shape,
    plain: !!t.plain,
    length: t.length,
    w: t.width,
    h: placedHeight(t, o),
    o,
    // The clover is the only one with deep corners, so it keeps its drawn outline.
    p: slim(drawn?.kind === 'poly' ? pairs(drawn.pts) : wrap(geometry())),
    k: peak && [mid(0, t.length), mid(1, t.width)],
    geometry,
  };
}

const pairs = (flat: number[]) => Array.from({ length: flat.length / 2 }, (_, i): [number, number] => [flat[i * 2], flat[i * 2 + 1]]);

/** The ground a posed bunker covers, wrapped tight. */
function wrap(g: THREE.BufferGeometry): Array<[number, number]> {
  const a = g.getAttribute('position');
  const p = Array.from({ length: a.count }, (_, i): [number, number] => [a.getX(i), a.getZ(i)]).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  g.dispose();
  const half = (q: Array<[number, number]>) => {
    const out: Array<[number, number]> = [];
    for (const c of q) {
      while (out.length > 1) {
        const [a1, b1] = out.slice(-2);
        if ((b1[0] - a1[0]) * (c[1] - a1[1]) - (b1[1] - a1[1]) * (c[0] - a1[0]) > 0) break;
        out.pop();
      }
      out.push(c);
    }
    out.pop();
    return out;
  };
  return [...half(p), ...half([...p].reverse())];
}

/** The outline without the points that change it by less than an inch, so the game has fewer edges to check. */
function slim(pts: Array<[number, number]>): Array<[number, number]> {
  const p = [...pts];
  while (p.length > 4) {
    let at = -1;
    let least = 0.08;
    p.forEach((b, i) => {
      const a = p[(i + p.length - 1) % p.length];
      const c = p[(i + 1) % p.length];
      const d = Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / (Math.hypot(c[0] - a[0], c[1] - a[1]) || 1);
      if (d < least) {
        least = d;
        at = i;
      }
    });
    if (at < 0) break;
    p.splice(at, 1);
  }
  return p;
}

/** Does it stand where a team starts? Then it's left out, or players would begin the point shut inside it. */
function onStart(k: Kind, b: PlacedBunker) {
  const a = ((b.rot || 0) * Math.PI) / 180;
  const reach = [0, 1].map((i) => [Math.min(...k.p.map((p) => p[i])) - 1, Math.max(...k.p.map((p) => p[i])) + 1]);
  return [4, FIELD_LENGTH - 4].some((x) =>
    [56, 58, 60, 62, 64].some((y) => {
      const u = (x - b.x) * Math.cos(a) + (y - b.y) * Math.sin(a);
      const v = ((y - b.y) * Math.cos(a) - (x - b.x) * Math.sin(a)) * (b.flip ? -1 : 1);
      return u > reach[0][0] && u < reach[0][1] && v > reach[1][0] && v < reach[1][1];
    }),
  );
}

function toGame(f: PlayField): GameField {
  const bunkers: GameBunker[] = [];
  // The built-in fields have no picks of their own.
  const dbs = f.dbsLogos ? {} : wornLogos(f.bunkers, NO_PICKS, () => true, 'dbs');
  for (const b of f.bunkers) {
    const t = typeById(library, b.typeId);
    // The game puts its own start box at each end.
    if (!t || t.shape === 'startbase' || !Number.isFinite(b.x) || !Number.isFinite(b.y)) continue;
    const over = !!b.over && canFlipOver(t, b.orientation);
    const type = [t.id, b.orientation !== 'upright' && b.orientation, over && 'over'].filter(Boolean).join('-');
    poses.set(type, { t, o: b.orientation, over });
    if (onStart(kind(type), b)) continue;
    const c = colorsOf(b);
    bunkers.push({ type, label: bunkerLabel(b, t.name), x: b.x, y: b.y, rot: b.rot || 0, flip: !!b.flip, col: [c.body, t.plain ? c.body : c.cap], logo: f.logos?.[b.id], dbsLogo: (f.dbsLogos ?? dbs)[b.id] });
  }
  return { key: f.id, name: f.name, bunkers, kit: f.kit && Object.keys(KITS).indexOf(f.kit) };
}

/** The layouts that come with the game. Their names are their ids, which is what plays saved before the move use. */
export function builtIn(): PlayField[] {
  const f = (name: string, bunkers: PlacedBunker[]) => ({ id: name, name, bunkers });
  return [
    ...exampleLayouts().map((l) => f(l.name, l.bunkers)),
    ...[...NXL_2026_LAYOUTS].reverse().map((n) => f(n.name.replace(' Open', ''), mirrorHalf(n.half, n.id + '-'))),
    f('World Cup 2021', worldCupLayout().bunkers),
  ];
}

export function setUp(s: PlaySetup, leave: (to?: string) => void, open: (up: boolean) => void, teach?: typeof onTeach, lane?: { shot: typeof onShot; slide: typeof onSlide }) {
  library = s.library;
  LOOK = lookById(s.look);
  setPalette(s.body ?? LOOK.body, s.cap ?? LOOK.cap, s.mirror);
  VINYL = [palette.body, palette.cap];
  const start = typeById(library, 'startbase');
  if (start) poses.set('start', { t: start, o: 'upright', over: false });
  LAYOUTS = [...s.fields, ...builtIn()].map(toGame);
  LOGOS = [...(s.logos ?? []).filter((l) => l.id !== 'dbs'), SET_LOGOS.find((l) => l.id === 'dbs')!];
  PHONE = s.phone;
  NUMBER = s.number ?? '';
  JERSEY = s.jersey ?? 'A';
  Object.assign(TAUGHT, s.taught);
  onTeach = teach;
  LANE = lane && s.lane;
  if (lane) [onShot, onSlide] = [lane.shot, lane.slide];
  onLeave = leave;
  onOpen = open;
}
