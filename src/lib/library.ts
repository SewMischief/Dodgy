import type { BunkerType, Orientation, PlacedBunker } from './types';
import outlines from './shapes/outlines.json';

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
}
export const MODELS = outlines as unknown as Record<string, ModelInfo>;

/**
 * Feet per unit in Goldy's 3D-printer files. Every file is printed at the same scale; this one
 * makes the snake beam 10 ft long and 29 in tall and the can 6 ft tall.
 */
export const FT_PER_UNIT = 0.12;

/** Starting sizes straight from the file, at the real-world scale. */
function fromModel(id: string, ftPerUnit = FT_PER_UNIT) {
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
  { id: 'can', name: 'Can', standard: 'Cylinder', code: 'C', shape: 'cylinder', orientations: ['upright', 'lying'], color: '#d8432f', ...fromModel('can') },
  { id: 'pin', name: 'Pin', standard: 'Tree', code: 'Tr', shape: 'cylinder', plain: true, length: 2.5, width: 2.5, height: 5.5, orientations: ['upright'], color: '#e48a2a', guesses: ['length', 'width'], note: 'Between your 20 inches and the 3 ft the photos suggest' },
  { id: 'wedge', name: 'Wedge', standard: 'Wing', code: 'Wg', shape: 'wing', length: 4.5, width: 3.5, height: 5.5, orientations: ['upright', 'lying'], color: '#2f6fd8', guesses: ['length', 'width', 'height'], note: 'Chunky block with one top corner cut off (from the wedge renders). Length = width of the cut side' },
  { id: 'brick', name: 'Small brick', standard: 'Brick', code: 'Br', shape: 'box', length: 4, width: 3.5, height: 5.5, orientations: ['upright', 'lying'], color: '#1f2a44', guesses: ['length', 'width', 'height'], note: 'Upright = standing tall, as in your yellow brick photo' },
  { id: 'giantbrick', name: 'Giant brick', standard: 'Giant brick', code: 'GB', shape: 'box', length: 10, width: 5, height: 5.5, orientations: ['upright', 'onEnd'], color: '#c8312b', guesses: [], note: 'Height can bulge taller when inflated more' },
  { id: 'giantwedge', name: 'Giant wedge', standard: 'Giant wing', code: 'GW', shape: 'giantwedge', orientations: ['upright', 'lying'], color: '#2c3e8f', ...fromModel('giantwedge') },
  { id: 'clover', name: 'Clover', standard: 'Giant plus', code: 'GP', shape: 'plus', length: 12, width: 4.5, height: 4.5, orientations: ['upright'], color: '#3d9a4f', guesses: ['length', 'width', 'height'] },
  { id: 'dorito', name: 'Dorito', standard: 'Medium dorito', code: 'MD', shape: 'triangle', orientations: ['upright'], color: '#f0b323', ...fromModel('dorito') },
  { id: 'babydorito', name: 'Baby Dorito', standard: 'Small dorito', code: 'SD', shape: 'triangle', orientations: ['upright'], color: '#f5cf5a', ...fromModel('babydorito') },
  { id: 'snake', name: 'Snake beam', standard: 'Snake beam', code: 'SB', shape: 'beam', orientations: ['upright'], color: '#222831', ...fromModel('snake') },
  { id: 'miniwall', name: 'Mini wall', standard: 'Mini wall', code: 'MWL', shape: 'wall', orientations: ['upright'], color: '#b0472f', ...fromModel('miniwall', 8 / 33), guesses: ['length', 'width', 'height'] },
  { id: 'temple', name: 'Temple', standard: 'Temple', code: 'T', shape: 'pyramid', orientations: ['upright'], color: '#8a3fc1', ...fromModel('temple') },
  { id: 'maya', name: 'Maya temple', standard: 'Maya temple', code: 'MT', shape: 'pyramid', orientations: ['upright'], color: '#6b2fa0', ...fromModel('maya') },
  { id: 'cake', name: 'Cake', standard: 'Small cake', code: 'Ck', shape: 'triprism', length: 4, width: 4, height: 3.5, orientations: ['upright'], color: '#e05a8a', guesses: ['length', 'width'], note: 'Three-sided like the tall cake. 3.5 ft tall (your call)' },
  { id: 'tallcake', name: 'Tall cake', standard: 'Tall cake', code: 'TCK', shape: 'triprism', orientations: ['upright'], color: '#c23e72', ...fromModel('tallcake') },
  { id: 'startbase', name: 'Start base', standard: 'Start base', code: 'SB0', shape: 'startbase', length: 3.9, width: 3, height: 4.5, orientations: ['upright'], color: '#f2f2f2', guesses: ['length', 'width', 'height'], note: 'Standing up, a little taller than it is wide (Goldy)' },
];

// The NXL look from the layout renders: red bunkers with blue tops.
// Colors from Goldy's newest layout renders: bright red bodies, lighter blue tops and end panels.
export const NXL_RED = '#e3191b';
export const NXL_BLUE = '#2b86e6';

export interface Palette {
  name: string;
  body: string;
  cap: string;
}

/** Ready-made color pairs. Only the colors change; tops and end panels stay where they are. */
export const PALETTES: Palette[] = [
  { name: 'Red with blue tops (NXL)', body: NXL_RED, cap: NXL_BLUE },
  { name: 'Blue with red tops', body: NXL_BLUE, cap: NXL_RED },
  { name: 'Yellow with black tops', body: '#f2c418', cap: '#222222' },
  { name: 'White with red tops', body: '#f1f1f1', cap: NXL_RED },
  { name: 'Black with white tops', body: '#2a2a2a', cap: '#efefef' },
];

/** The colors in use right now (set from Settings). */
export const palette = { body: NXL_RED, cap: NXL_BLUE };

export function setPalette(body?: string, cap?: string) {
  palette.body = body || NXL_RED;
  palette.cap = cap || NXL_BLUE;
}

export const ORIENTATION_LABEL: Record<Orientation, string> = {
  upright: 'Upright',
  lying: 'Lying down',
  onEnd: 'On end',
};

/** Bunkers that were removed, and the bunker that takes their place in saved layouts. */
const REPLACED: Record<string, string> = {
  // Goldy: there are only two wedges, giant and small. The mini wedge was an extra guess.
  miniwedge: 'wedge',
};

/** Points old bunkers in a saved or shared layout at the bunkers that replaced them. */
export function migrateBunkers<T extends { bunkers: PlacedBunker[] }>(l: T): T {
  if (!l.bunkers.some((b) => REPLACED[b.typeId])) return l;
  return { ...l, bunkers: l.bunkers.map((b) => (REPLACED[b.typeId] ? { ...b, typeId: REPLACED[b.typeId] } : b)) };
}

export function mergeLibrary(saved: BunkerType[] | undefined): BunkerType[] {
  if (!saved) return DEFAULT_LIBRARY.map((t) => ({ ...t }));
  const byId = new Map(saved.map((t) => [t.id, t]));
  return DEFAULT_LIBRARY.map((d) => {
    const s = byId.get(d.id);
    // Keep names always; keep sizes only where Goldy typed their own numbers.
    if (s && !s.edited) return { ...d, name: s.name };
    // Sizes typed before a bunker got its real 3D shape were for the old guessed shape: start fresh.
    if (s && d.model && s.model !== d.model) return { ...d, name: s.name };
    return s ? { ...d, name: s.name, length: s.length, width: s.width, height: s.height, topSize: s.topSize ?? d.topSize, color: s.color ?? d.color, guesses: s.guesses ?? d.guesses } : { ...d };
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
  if (o === 'lying' && (t.shape === 'wing' || t.shape === 'giantwedge')) {
    // Wedges lie down by tipping over in the plane of their cut side, so the cut still shows.
    return rect(H, W);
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
    case 'triangle':
      return { kind: 'poly', pts: evenTriangle(L) };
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

/** Height of the bunker as placed, in feet. */
export function placedHeight(t: BunkerType, o: Orientation): number {
  if (o === 'lying') return t.shape === 'wing' || t.shape === 'giantwedge' ? t.length : t.width;
  if (o === 'onEnd') return t.length;
  return t.height;
}

export function typeById(lib: BunkerType[], id: string): BunkerType | undefined {
  return lib.find((t) => t.id === id);
}

export function displayName(b: PlacedBunker, t?: BunkerType): string {
  return b.name?.trim() || t?.name || 'Bunker';
}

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
