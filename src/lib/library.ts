import type { SightBlocker } from './sight';
import type { BunkerType, Orientation, PlacedBunker } from './types';
import outlines from './shapes/outlines.json';
import { bodySize } from './belly';
import { fixPose } from './poses';

/** What the 2D editor needs from a bunker's 3D-printer file (made by scripts/stl-import.mjs). */
export interface ModelInfo {
  source: string;
  /** Length (front to back), height and width in the file's units. */
  size: [number, number, number];
  /** Outline seen from above, in a 1 x 1 box around the middle (x along the length, then across). */
  outline: number[];
  /** The top seen from above (the blue top), same units. */
  top: number[];
  /** The highest point seen from above. */
  peak: number[];
  /** Seen from the side (x along the length, then the height around its middle). Bunkers that lie down only. */
  side?: number[];
  /** Seen from one end (x along the height around its middle, then across). Bunkers that lie down only. */
  end?: number[];
}
export const MODELS = outlines as unknown as Record<string, ModelInfo>;

/**
 * Feet per unit in Goldy's full-size bunker collection (Dec 2026). Those files are real size in
 * millimeters, so their sizes come straight from the file.
 */
export const FT_PER_MM = 1 / 304.8;

/** Starting sizes straight from the file, at the real-world scale. */
function fromModel(id: string, ftPerUnit = FT_PER_MM) {
  const [l, h, w] = MODELS[id].size;
  const r = (v: number) => Math.round(v * ftPerUnit * 10) / 10;
  return { model: id, length: r(l), height: r(h), width: r(w), guesses: [] as BunkerType['guesses'], note: `Real shape from your 3D file (${MODELS[id].source})` };
}

export function modelOf(t: BunkerType): ModelInfo | undefined {
  return t.model ? MODELS[t.model] : undefined;
}

// Bunker library. Goldy's names first. Numbers marked in `guesses` are estimates from the
// reference photos and can be corrected on the Bunker library screen.
const EQ = Math.sqrt(3) / 2; // depth of an equilateral triangle per foot of side

export const DEFAULT_LIBRARY: BunkerType[] = [
  // Sizes lean large: Goldy said most bunkers looked too small, so when in doubt use the bigger number.
  { id: 'can', name: 'Can', standard: 'Cylinder', code: 'C', shape: 'cylinder', orientations: ['upright'], color: '#d8432f', ...fromModel('can-full') },
  { id: 'pin', name: 'Pin', standard: 'Tree', code: 'P', shape: 'cylinder', plain: true, orientations: ['upright'], color: '#e48a2a', ...fromModel('pin-full'), length: 35 / 12, width: 35 / 12, height: 65 / 12, note: 'Goldy (Dec 22): 35 in across, 5 ft 5 in tall' },
  // The mini wedge is the giant wedge made smaller, so it shares the giant wedge's shape and lies down the same way.
  { id: 'wedge', name: 'Mini wedge', standard: 'Wing', code: 'Wing', shape: 'giantwedge', orientations: ['lying', 'upright'], color: '#2f6fd8', ...fromModel('mini-wedge-full'), width: 4, belly: { width: 1 }, note: 'Shape from your 3D file. 4 ft thick at its fattest spot (Dec 22)' },
  { id: 'brick', name: 'Mini brick', standard: 'Brick', code: 'Brick', shape: 'box', orientations: ['lying', 'upright'], color: '#1f2a44', ...fromModel('mini-brick-full'), length: 4, width: 3, height: 74 / 12, note: 'Shape from your 3D file, your sizes (Dec 22): 6 ft 2 in x 4 ft x 3 ft' },
  { id: 'giantbrick', name: 'Giant brick', standard: 'Giant brick', code: 'GB', shape: 'box', orientations: ['upright', 'onEnd'], color: '#c8312b', ...fromModel('giant-brick-full'), length: 124 / 12, width: 6, belly: { length: 4 / 12, width: 0.5 }, note: 'Shape from your 3D file. 10 ft 4 in long and 6 ft thick at its fattest spots (Dec 22)' },
  { id: 'giantwedge', name: 'Giant wedge', standard: 'Giant wing', code: 'GW', shape: 'giantwedge', orientations: ['lying', 'upright'], color: '#2c3e8f', ...fromModel('giant-wedge-full'), width: 6, height: 95 / 12, belly: { width: 1.4 }, note: 'Shape from your 3D file. 7 ft 11 in tall, 6 ft thick at its fattest spot (Dec 22)' },
  { id: 'clover', name: 'Clover', standard: 'Giant plus', code: 'GP', shape: 'plus', orientations: ['upright'], color: '#3d9a4f', ...fromModel('clover-full'), height: 4.5, note: 'Shape from your 3D file. 4 ft 6 in tall (Dec 22)' },
  { id: 'dorito', name: 'Dorito', standard: 'Medium dorito', code: 'D', shape: 'triangle', orientations: ['upright'], color: '#f0b323', ...fromModel('dorito-full'), width: 7, height: 77 / 12, note: 'Shape from your 3D file. 6 ft 5 in at the tip, 7 ft across the back (Dec 22)' },
  { id: 'babydorito', name: 'Baby Dorito', standard: 'Small dorito', code: 'SD', shape: 'triangle', orientations: ['upright'], color: '#f5cf5a', ...fromModel('baby-dorito-full') },
  { id: 'snake', name: 'Snake beam', standard: 'Snake beam', code: 'SB', shape: 'beam', orientations: ['upright'], color: '#222831', ...fromModel('snake-beam-full') },
  { id: 'miniwall', name: 'Mini wall', standard: 'Mini wall', code: 'MW', shape: 'wall', orientations: ['upright'], color: '#b0472f', ...fromModel('mini-wall-full'), width: 3, belly: { width: 0.3 }, note: 'Shape from your 3D file. 2 ft 8 in thick, 3 ft at its fattest spot (Dec 22)' },
  { id: 'temple', name: 'Temple', standard: 'Temple', code: 'T', shape: 'pyramid', orientations: ['upright'], color: '#8a3fc1', ...fromModel('temple-full'), height: 61 / 12, note: 'Shape from your 3D file. Just over 5 ft tall (Dec 22)' },
  { id: 'maya', name: 'Maya temple', standard: 'Maya temple', code: 'MT', shape: 'pyramid', orientations: ['upright'], color: '#6b2fa0', ...fromModel('maya-temple-full'), height: 86 / 12, note: 'Shape from your 3D file. 7 ft 2 in tall (Dec 22)' },
  { id: 'cake', name: 'Cake', standard: 'Small cake', code: 'Ck', shape: 'triprism', orientations: ['upright'], color: '#e05a8a', ...fromModel('cake-full') },
  { id: 'tallcake', name: 'Tall cake', standard: 'Tall cake', code: 'TCK', shape: 'triprism', orientations: ['upright'], color: '#c23e72', ...fromModel('tall-cake-full') },
  // The start box always lies on its long side: the file is already in that pose (8' long, 4' high).
  { id: 'startbase', name: 'Start box', standard: 'Start box', code: 'SB0', shape: 'startbase', orientations: ['upright'], color: '#f2f2f2', ...fromModel('start-box-full') },
];

// The NXL look from the layout renders: red bunkers with blue tops.
// Colors from Goldy's newest layout renders: bright red bodies, lighter blue tops and end panels.
import { NXL_BLUE, NXL_RED } from './bunkerColors.ts';
export { NXL_BLUE, NXL_RED };

export { colorsOf, isSolid, palette, setPalette, SOLID_GRAY } from './bunkerColors.ts';

export const ORIENTATION_LABEL: Record<Orientation, string> = {
  upright: 'Upright',
  lying: 'Lying down',
  onEnd: 'On end',
};

/** Button names for a bunker's orientations. The giant brick lies down as built, so Goldy's names (Dec 20) differ. */
export function orientationLabel(t: Pick<BunkerType, 'id'>, o: Orientation): string {
  if (t.id === 'giantbrick') return o === 'onEnd' ? 'Upright' : 'Lying down';
  return ORIENTATION_LABEL[o];
}

/** Bunkers that were removed, and the bunker that takes their place in saved layouts. */
const REPLACED: Record<string, string> = {
  // Goldy: there are only two wedges, giant and small. The mini wedge was an extra guess.
  miniwedge: 'wedge',
};

/** Points old bunkers in a saved or shared layout at the bunkers that replaced them, in a pose they can take. */
export function migrateBunkers<T extends { bunkers: PlacedBunker[] }>(l: T): T {
  const fix = (b: PlacedBunker): PlacedBunker => {
    const typeId = REPLACED[b.typeId] ?? b.typeId;
    const moved = typeId === b.typeId ? b : { ...b, typeId };
    return fixPose(moved, DEFAULT_LIBRARY.find((t) => t.id === typeId)?.orientations);
  };
  const bunkers = l.bunkers.map(fix);
  return bunkers.every((b, i) => b === l.bunkers[i]) ? l : { ...l, bunkers };
}

/** Old built-in names that devices saved before a rename. A name Goldy typed themselves is kept. */
const OLD_NAMES: Record<string, string[]> = {
  // Goldy (Dec 12): the small wedge is called "Mini wedge" in the bunker list.
  wedge: ['Wedge'],
};

export function mergeLibrary(saved: BunkerType[] | undefined): BunkerType[] {
  if (!saved) return DEFAULT_LIBRARY.map((t) => ({ ...t }));
  const byId = new Map(
    saved.map((t) => [t.id, OLD_NAMES[t.id]?.includes(t.name.trim()) ? { ...t, name: DEFAULT_LIBRARY.find((d) => d.id === t.id)?.name ?? t.name } : t]),
  );
  return DEFAULT_LIBRARY.map((d) => {
    const s = byId.get(d.id);
    // Keep names always; keep sizes only where Goldy typed their own numbers.
    if (s && !s.edited) return { ...d, name: s.name };
    // Sizes typed before a bunker got its real 3D shape were for the old guessed shape: start fresh.
    if (s && d.model && s.model !== d.model) return { ...d, name: s.name };
    return s ? { ...d, name: s.name, edited: true, length: s.length, width: s.width, height: s.height, topSize: s.topSize ?? d.topSize, belly: s.belly ?? d.belly, color: s.color ?? d.color, guesses: s.guesses ?? d.guesses } : { ...d };
  });
}

/** Side view outline (x along the length, h up) used for extrusion and for the lying-down footprint. */
export function sideProfile(t: BunkerType): Array<[number, number]> {
  const L = t.length;
  const H = t.height;
  const hl = L / 2;
  switch (t.shape) {
    case 'wing': {
      // From Goldy's wedge renders: a chunky block with one top corner cut off at about 45 degrees.
      const cx = L * 0.42;
      const cy = H * 0.42;
      return [[-hl, 0], [hl, 0], [hl, H - cy], [hl - cx, H], [-hl, H]];
    }
    case 'giantwedge': {
      // From Goldy's side shot: a long full-height block with a flat top, then a straight
      // slope down (about a third of the length) to a short end wall a bit over half as tall.
      const wall = H * 0.55;
      const run = L * 0.33;
      return [[-hl, 0], [hl, 0], [hl, H], [-hl + run, H], [-hl, wall]];
    }
    default:
      return [[-hl, 0], [hl, 0], [hl, H], [-hl, H]];
  }
}

export type Footprint = { kind: 'circle'; r: number } | { kind: 'poly'; pts: number[] };

/** Top-down outline in the bunker's own frame, centered on (0, 0), before rotation. */
export function footprint(t: BunkerType, o: Orientation): Footprint {
  const L = t.length;
  const W = t.width;
  const H = t.height;
  const real = o === 'upright' ? undefined : turnedOutline(t, o);
  // Snake beams, mini walls and start boxes: squared-off ends with softly rounded corners (Goldy, Dec 12).
  if (o === 'upright' && (t.shape === 'beam' || t.shape === 'wall' || t.shape === 'startbase')) {
    const m = modelOf(t);
    if (m) return softBox(scaleOutline(m.outline, L, bodySize(t).width), SQUARE_END_CORNER, 0, (t.belly?.width ?? 0) / 2);
  }
  if (evenShape(t, o)) {
    const src = blockOutline(t, o);
    // Every pose of these bunkers has its width across, so that swell is on those two sides. The length
    // only shows from above when it's upright.
    if (src) {
      const puff = (swell = 0) => Math.max(EVEN_PUFF(), swell / 2);
      return softBox(src.pts, EVEN_CORNER(), puff(o === 'upright' ? t.belly?.length : 0), puff(t.belly?.width));
    }
  }
  if (real) return real;
  if (o === 'lying' && (t.shape === 'wing' || t.shape === 'giantwedge')) {
    // Wedges lie down by tipping over in the plane of their cut side, so the cut still shows.
    return rect(H, W);
  }
  if (o === 'lying' && standsOnSide(t)) {
    // On its side: stands on a long narrow face, so it's taller than it is wide (Goldy, Dec 12).
    return rect(W, H);
  }
  if (o === 'lying') {
    // Laid on its side: the side view becomes the footprint.
    const prof = sideProfile(t);
    return { kind: 'poly', pts: prof.flatMap(([x, h]) => [x, h - H / 2]) };
  }
  if (o === 'onEnd') {
    return rect(H, W);
  }
  const m = modelOf(t);
  // Doritos are drawn as even triangles in 2D (Goldy, Dec 11), so they're not taken from the 3D file outline.
  if (m && t.shape !== 'cylinder' && t.shape !== 'triangle') return { kind: 'poly', pts: scaleOutline(m.outline, L, W) };
  switch (t.shape) {
    case 'cylinder':
      return { kind: 'circle', r: L / 2 };
    case 'triangle': {
      // Goldy lined the Dorito's corners up with its 3D model on the zoomed grid (Dec 12), so the
      // drawn triangle is nudged from an even one to the model's real size.
      const fit = TRIANGLE_FIT[t.id];
      const pts = evenTriangle(L);
      return { kind: 'poly', pts: fit ? pts.map((v, i) => v + fit[i]) : pts };
    }
    case 'triprism':
      return { kind: 'poly', pts: trianglePts(t) };
    case 'plus': {
      const a = W / 2;
      const b = L / 2;
      return { kind: 'poly', pts: [-a, -b, a, -b, a, -a, b, -a, b, a, a, a, a, b, -a, b, -a, a, -b, a, -b, -a, -a, -a] };
    }
    case 'pyramid':
      return rect(L, W);
    default:
      return rect(L, W);
  }
}

/**
 * The real outline from above of a bunker lying down or standing on end, from its 3D file. Turned the
 * same way scene3d.ts (bunkerGeometry) turns the 3D shape, then centered, so 2D and 3D match.
 */
function turnedOutline(t: BunkerType, o: Orientation): Footprint | undefined {
  const m = modelOf(t);
  if (!m?.side || !m.end) return undefined;
  const L = t.length, W = t.width, H = t.height;
  // Each end point is (height around its middle, across); each side point is (length, height around its middle).
  const map = (src: number[], fn: (a: number, b: number) => [number, number]) => {
    const out: number[] = [];
    for (let i = 0; i < src.length; i += 2) out.push(...fn(src[i], src[i + 1]));
    return out;
  };
  let pts: number[];
  if (o === 'onEnd' || t.shape === 'wing') pts = map(m.end, (a, b) => [-a * H, b * W]);
  else if (t.shape === 'giantwedge') pts = map(m.end, (a, b) => [a * H, b * W]);
  // The mini brick on its side: its width runs along the field, its height across.
  else if (standsOnSide(t)) pts = map(m.end, (a, b) => [b * W, a * H]);
  // A can on its side: its length along the field, its height across.
  else pts = map(m.side, (a, b) => [a * L, b * H]);
  // Centered on its middle, like the 3D shape.
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < pts.length; i += 2) {
    x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]);
    y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]);
  }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return { kind: 'poly', pts: pts.map((v, i) => v - (i % 2 === 0 ? cx : cy)) };
}

/**
 * How a new bunker starts turned. Bricks, wedges, and mini walls face their wide flat side toward the other team,
 * for the most cover for the player behind (Goldy, Dec 12): their long side runs across the field.
 */
export function startRot(t: BunkerType): number {
  if (!(t.shape === 'box' || t.shape === 'wing' || t.shape === 'giantwedge' || t.shape === 'wall')) return 0;
  const f = footprint(t, t.orientations[0]);
  if (f.kind !== 'poly') return 0;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < f.pts.length; i += 2) {
    x0 = Math.min(x0, f.pts[i]); x1 = Math.max(x1, f.pts[i]);
    y0 = Math.min(y0, f.pts[i + 1]); y1 = Math.max(y1, f.pts[i + 1]);
  }
  return x1 - x0 > y1 - y0 ? 90 : 0;
}

// Goldy's picks (Dec 12): wedges are an even block with small round corners (E) and straight sides (R).
// The box's corners are the bunker's real corners, the same as the 3D shape's, so they line up on grid crossings.
const EVEN_CORNER = () => 0.35;
const SQUARE_END_CORNER = 0.45;

/**
 * Drawn a touch smaller in 2D than their real size, picture only (Goldy, Dec 12): snapping, sight lines
 * and 3D still use the real size.
 */
export const DRAW_SCALE: Record<string, number> = { maya: 0.94, tallcake: 0.94 };
/** Goldy's pick X: the base bows out a little past the straight top (sides 0.18 ft out). */
const EVEN_PUFF = () => 0.18;
/** How much of a lying wedge's length is the flat part in 2D (Goldy's pick T). */
const LYING_FLAT = 0.68;

/** A bunker's outline from its 3D file in a pose, at its body size (without the swell in the middle). */
function blockOutline(t: BunkerType, o: Orientation): { kind: 'poly'; pts: number[] } | undefined {
  const body = bodySize(t);
  const real = o === 'upright' ? undefined : turnedOutline(body, o);
  if (real?.kind === 'poly') return real;
  const m = modelOf(t);
  return m && { kind: 'poly', pts: scaleOutline(m.outline, body.length, body.width) };
}

/** The straight-sided block a wedge is drawn from (its top in the tilted 2D drawing), corners on its real corners. */
export function wedgeBox(t: BunkerType, o: Orientation): Footprint {
  const src = blockOutline(t, o) ?? footprint(t, o);
  return src.kind === 'poly' ? softBox(src.pts, EVEN_CORNER()) : src;
}

/** Bunkers drawn in 2D as an even block rather than their exact 3D outline. */
function evenShape(t: BunkerType, o: Orientation): boolean {
  if (t.shape === 'giantwedge') return true;
  // Goldy (Dec 12, pick B): bricks get the block look.
  return t.shape === 'box';
}

/** Bunkers drawn with the slight tilt (top shifted up by height). */
export function tiltShape(t: BunkerType, o: Orientation): boolean {
  return evenShape(t, o);
}

/**
 * A box with rounded corners (radius r, in feet) around an outline, keeping its size and place. Its
 * corners stay on the outline's box; with bulge, each side also bows out a little past it (bulgeAcross for
 * the two sides facing across).
 */
export function softBox(pts: number[], r: number, bulge = 0, bulgeAcross = bulge): Footprint {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < pts.length; i += 2) {
    x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]);
    y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]);
  }
  const k = Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2);
  const out: number[] = [];
  const corners: [number, number, number][] = [[x1 - k, y0 + k, -90], [x1 - k, y1 - k, 0], [x0 + k, y1 - k, 90], [x0 + k, y0 + k, 180]];
  corners.forEach(([cx, cy, a0], c) => {
    for (let s = 0; s <= 4; s++) {
      const a = ((a0 + (90 * s) / 4) * Math.PI) / 180;
      out.push(cx + Math.cos(a) * k, cy + Math.sin(a) * k);
    }
    const bow = c % 2 ? bulgeAcross : bulge;
    if (!bow) return;
    // The side from this corner to the next, bowed outward.
    const [nx, ny] = corners[(c + 1) % 4];
    const a = ((a0 + 90) * Math.PI) / 180;
    const sx = cx + Math.cos(a) * k, sy = cy + Math.sin(a) * k;
    const ex = nx + Math.cos(a) * k, ey = ny + Math.sin(a) * k;
    for (let j = 1; j < 8; j++) {
      const u = j / 8;
      const lift = bow * Math.sin(Math.PI * u);
      out.push(sx + (ex - sx) * u + Math.cos(a) * lift, sy + (ey - sy) * u + Math.sin(a) * lift);
    }
  });
  return { kind: 'poly', pts: out };
}

/**
 * Where a wedge's slanted side is, seen from above, in the bunker's own frame: the slope runs along x
 * from x0 to x1, and `down` says which way is downhill (-1 or 1). Null when no slope shows from above.
 * From the side view of the 3D file; both wedge files have their slope at the -x end.
 */
export function slopeBand(t: BunkerType, o: Orientation, over = false): { x0: number; x1: number; down: number; high: number; low: number } | null {
  if (t.shape !== 'giantwedge' || o === 'onEnd' || (o === 'lying' && over)) return null;
  const m = modelOf(t);
  const fp = footprint(t, o);
  if (fp.kind !== 'poly') return null;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < fp.pts.length; i += 2) { lo = Math.min(lo, fp.pts[i]); hi = Math.max(hi, fp.pts[i]); }
  if (!m?.side) return o === 'upright' ? { x0: lo, x1: lo + (hi - lo) * 0.33, down: -1, high: t.height, low: t.height * 0.55 } : null;
  const sp: [number, number][] = [];
  for (let i = 0; i < m.side.length; i += 2) sp.push([m.side[i], m.side[i + 1]]);
  const xmin = Math.min(...sp.map(([x]) => x));
  // Where the full-height flat top starts, and how high the short end wall reaches (height around its middle).
  const ridge = Math.min(...sp.filter(([, y]) => y > 0.45).map(([x]) => x));
  const wall = Math.max(...sp.filter(([x]) => x <= xmin + 0.02).map(([, y]) => y));
  if (o === 'upright') return { x0: lo, x1: lo + (ridge - xmin) * t.length, down: -1, high: t.height, low: (wall + 0.5) * t.height };
  // Lying (tipped onto its side): the end wall is the high flat part, and the slope runs down from it.
  // Goldy (Dec 12, pick T): in 2D the flat part runs about 2/3 of the way, a little past square, so the
  // slope looks steeper than in the 3D file (2D only, Goldy's choice).
  void wall;
  const a = lo + (hi - lo) * LYING_FLAT;
  return { x0: a, x1: hi, down: 1, high: t.length, low: t.length * (1 - (ridge - xmin)) };
}

/** A 1 x 1 outline from a 3D file, stretched to the bunker's length and width. */
export function scaleOutline(pts: number[], L: number, W: number): number[] {
  return pts.map((v, i) => v * (i % 2 === 0 ? L : W));
}

function rect(l: number, w: number): Footprint {
  const a = l / 2;
  const b = w / 2;
  return { kind: 'poly', pts: [-a, -b, a, -b, a, b, -a, b] };
}

/** Rough radius used for hit tests and spacing. */
export function footprintRadius(t: BunkerType, o: Orientation): number {
  const f = footprint(t, o);
  if (f.kind === 'circle') return f.r;
  let m = 0;
  for (let i = 0; i < f.pts.length; i += 2) m = Math.max(m, Math.hypot(f.pts[i], f.pts[i + 1]));
  return m;
}

/**
 * Blocks (the mini brick) lie on their side standing on a long narrow face, not flat on the
 * big face, so they stay taller than they are wide.
 */
export function standsOnSide(t: BunkerType): boolean {
  return t.shape === 'box';
}

/** Only a lying giant wedge can be flipped over (Goldy: rare, so it's tucked away). */
export function canFlipOver(t: BunkerType, o: Orientation): boolean {
  return t.id === 'giantwedge' && o === 'lying';
}

/** Height of the bunker as placed, in feet. */
export function placedHeight(t: BunkerType, o: Orientation): number {
  if (o === 'lying') return t.shape === 'wing' || t.shape === 'giantwedge' || standsOnSide(t) ? t.length : t.width;
  if (o === 'onEnd') return t.length;
  return t.height;
}

export function typeById(lib: BunkerType[], id: string): BunkerType | undefined {
  return lib.find((t) => t.id === id);
}

export function displayName(b: PlacedBunker, t?: BunkerType): string {
  return b.name?.trim() || t?.name || 'Bunker';
}

/** Corner nudges (ft, x then y per corner) that fit a Dorito's even triangle to its 3D model. */
const TRIANGLE_FIT: Record<string, number[]> = {
  // Its back is 7 ft across (Goldy, Dec 22), so each back corner is 2.4 in farther out than in the file.
  dorito: [3 / 12, 0, -6 / 12, -0.6 / 12, -6 / 12, 0.6 / 12],
  babydorito: [3 / 12, 0, -2 / 12, 0, -2 / 12, 0],
};

/** Dorito base: an upright triangle with its base edge `length` wide and `width` deep, centered on its middle. */
/** Even (equilateral) triangle with side s, centered, tip pointing along +x. */
export function evenTriangle(s: number): number[] {
  const R = s / Math.sqrt(3);
  return [0, 120, 240].flatMap((d) => [R * Math.cos((d * Math.PI) / 180), R * Math.sin((d * Math.PI) / 180)]);
}

export function trianglePts(t: BunkerType): number[] {
  const L = t.length;
  const D = t.width;
  return [(2 * D) / 3, 0, -D / 3, L / 2, -D / 3, -L / 2];
}

/** A bunker's outline on the field, in field feet (flip, turn and position applied). */
export function placedOutline(b: PlacedBunker, t: BunkerType): number[] {
  const f = footprint(t, b.orientation);
  let local: number[];
  if (f.kind === 'circle') {
    local = [];
    for (let i = 0; i < 16; i++) local.push(Math.cos((i / 16) * Math.PI * 2) * f.r, Math.sin((i / 16) * Math.PI * 2) * f.r);
  } else local = f.pts;
  const a = (b.rot * Math.PI) / 180;
  const c = Math.cos(a);
  const sn = Math.sin(a);
  const out: number[] = [];
  for (let i = 0; i < local.length; i += 2) {
    const px = local[i];
    const py = b.flip ? -local[i + 1] : local[i + 1];
    out.push(b.x + px * c - py * sn, b.y + px * sn + py * c);
  }
  return out;
}

/** Bunkers as Sightlines sees them: an outline and a height. */
export const blockersOf = (bunkers: PlacedBunker[], library: BunkerType[]): SightBlocker[] =>
  bunkers.flatMap((b) => {
    const t = typeById(library, b.typeId);
    return t ? [{ outline: placedOutline(b, t), height: placedHeight(t, b.orientation) }] : [];
  });
