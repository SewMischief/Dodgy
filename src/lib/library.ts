import type { BunkerType, Orientation, PlacedBunker } from './types';

// Bunker library. Goldy's names first. Numbers marked in `guesses` are estimates from the
// reference photos and can be corrected on the Bunker library screen.
export const DEFAULT_LIBRARY: BunkerType[] = [
  { id: 'can', name: 'Can', standard: 'Cylinder', code: 'C', shape: 'cylinder', length: 4, width: 4, height: 8, orientations: ['upright'], color: '#d8432f', guesses: ['length', 'width'] },
  { id: 'pin', name: 'Pin', standard: 'Tree', code: 'Tr', shape: 'cylinder', length: 1.67, width: 1.67, height: 5.5, orientations: ['upright'], color: '#e48a2a', guesses: [], note: 'Photos suggest closer to 3 ft across' },
  { id: 'wedge', name: 'Wedge', standard: 'Wing', code: 'Wg', shape: 'wing', length: 7, width: 3, height: 4, orientations: ['upright', 'lying'], color: '#2f6fd8', guesses: ['length', 'width', 'height', 'shape'] },
  { id: 'miniwedge', name: 'Mini wedge', standard: 'Mini wing', code: 'MW', shape: 'wing', length: 6.5, width: 2, height: 3.5, orientations: ['upright', 'lying'], color: '#4aa3e0', guesses: ['length', 'width', 'height', 'shape'], note: 'Often used in pairs' },
  { id: 'brick', name: 'Small brick', standard: 'Brick', code: 'Br', shape: 'box', length: 3.5, width: 3, height: 5, orientations: ['upright', 'lying'], color: '#1f2a44', guesses: ['length', 'width', 'height'], note: 'Upright = standing tall, as in your yellow brick photo' },
  { id: 'giantbrick', name: 'Giant brick', standard: 'Giant brick', code: 'GB', shape: 'box', length: 10, width: 5, height: 5, orientations: ['upright', 'onEnd'], color: '#c8312b', guesses: [], note: 'Height can bulge taller when inflated more' },
  { id: 'giantwedge', name: 'Giant wedge', standard: 'Giant wing', code: 'GW', shape: 'giantwedge', length: 8, width: 5, height: 5, orientations: ['upright'], color: '#2c3e8f', guesses: ['height'], note: 'Full block, then 1 ft wall and a 45 degree slope' },
  { id: 'clover', name: 'Clover', standard: 'Giant plus', code: 'GP', shape: 'plus', length: 12, width: 4, height: 5, orientations: ['upright'], color: '#3d9a4f', guesses: ['length', 'width', 'height'] },
  { id: 'dorito', name: 'Dorito', standard: 'Medium dorito', code: 'MD', shape: 'triangle', length: 6.56, width: 6.56, height: 6.56, orientations: ['upright'], color: '#f0b323', guesses: [], note: 'Maker chart: 2 x 2 x 2 m. Three-sided pyramid' },
  { id: 'babydorito', name: 'Baby Dorito', standard: 'Small dorito', code: 'SD', shape: 'triangle', length: 3.28, width: 3.28, height: 4.92, orientations: ['upright'], color: '#f5cf5a', guesses: [], note: 'Maker chart: 1 x 1 x 1.5 m' },
  { id: 'snake', name: 'Snake beam', standard: 'Snake beam', code: 'SB', shape: 'beam', length: 10, width: 2, height: 2, orientations: ['upright'], color: '#222831', guesses: ['width', 'height'], note: 'Height somewhere between 20 and 30 inches' },
  { id: 'miniwall', name: 'Mini wall', standard: 'Mini wall', code: 'MWL', shape: 'wall', length: 8, width: 2.5, height: 3.5, orientations: ['upright'], color: '#b0472f', guesses: ['length', 'width', 'height', 'shape'], note: 'Long and low with bumps on top. Size and shape are guesses from photos' },
  { id: 'temple', name: 'Temple', standard: 'Temple', code: 'T', shape: 'pyramid', length: 5, width: 5, height: 5, topSize: 3, orientations: ['upright'], color: '#8a3fc1', guesses: ['length', 'width', 'shape'] },
  { id: 'maya', name: 'Maya temple', standard: 'Maya temple', code: 'MT', shape: 'pyramid', length: 5.5, width: 5.5, height: 9, topSize: 2.5, orientations: ['upright'], color: '#6b2fa0', guesses: ['length', 'width'], note: 'Sides slope inward toward the top' },
  { id: 'cake', name: 'Cake', standard: 'Small cake', code: 'Ck', shape: 'triprism', length: 3.28, width: 3.28, height: 3.5, orientations: ['upright'], color: '#e05a8a', guesses: [], note: 'Three-sided like the tall cake. Height 3.5 ft for now (maker chart says 3.9 ft)' },
  { id: 'tallcake', name: 'Tall cake', standard: 'Tall cake', code: 'TCK', shape: 'triprism', length: 3.28, width: 3.28, height: 4.92, orientations: ['upright'], color: '#c23e72', guesses: ['shape'], note: 'Maker chart: 1 x 1 x 1.5 m. Photo shows a three-sided column' },
  { id: 'startbase', name: 'Start base', standard: 'Start base', code: 'SB0', shape: 'startbase', length: 6.6, width: 3.9, height: 3, orientations: ['upright'], color: '#f2f2f2', guesses: ['height'], note: '2 by 1.2 m, long side along the back line' },
];

// The NXL look from the layout renders: red bunkers with blue tops.
export const NXL_RED = '#d8261c';
export const NXL_BLUE = '#2a6fe0';

export const ORIENTATION_LABEL: Record<Orientation, string> = {
  upright: 'Upright',
  lying: 'Lying down',
  onEnd: 'On end',
};

export function mergeLibrary(saved: BunkerType[] | undefined): BunkerType[] {
  if (!saved) return DEFAULT_LIBRARY.map((t) => ({ ...t }));
  const byId = new Map(saved.map((t) => [t.id, t]));
  return DEFAULT_LIBRARY.map((d) => {
    const s = byId.get(d.id);
    // Keep saved edits to names and sizes; shape and rules come from the code.
    return s ? { ...d, name: s.name, length: s.length, width: s.width, height: s.height, topSize: s.topSize ?? d.topSize, color: s.color ?? d.color, guesses: s.guesses ?? d.guesses } : { ...d };
  });
}

/** Side view outline (x along the length, h up) used for extrusion and for the lying-down footprint. */
export function sideProfile(t: BunkerType): Array<[number, number]> {
  const L = t.length;
  const H = t.height;
  const hl = L / 2;
  switch (t.shape) {
    case 'wing':
      // Guess: a fin that rises from about 30% height at one end to full height at the other.
      return [[-hl, 0], [hl, 0], [hl, H], [hl - L * 0.22, H], [-hl, H * 0.3]];
    case 'giantwedge': {
      const wall = Math.min(1, H);
      const run = Math.max(0, Math.min(H - wall, L)); // 45 degrees: rises 1 ft per ft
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
  if (o === 'lying') {
    // Laid on its side: the side view becomes the footprint.
    const prof = sideProfile(t);
    return { kind: 'poly', pts: prof.flatMap(([x, h]) => [x, h - H / 2]) };
  }
  if (o === 'onEnd') {
    return rect(H, W);
  }
  switch (t.shape) {
    case 'cylinder':
      return { kind: 'circle', r: L / 2 };
    case 'triangle':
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
  if (o === 'lying') return t.width;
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
export function trianglePts(t: BunkerType): number[] {
  const L = t.length;
  const D = t.width;
  return [(2 * D) / 3, 0, -D / 3, L / 2, -D / 3, -L / 2];
}
