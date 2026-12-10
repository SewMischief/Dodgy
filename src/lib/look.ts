import type { ViewStyle } from './types';

/**
 * View styles change only how things look: colors, light, sky and grass.
 * Bunker shapes, sizes and places are the same in every style.
 */
export interface Look {
  id: ViewStyle;
  name: string;
  blurb: string;
  // 2D field
  field2d: string;
  around2d: string;
  grid2d: string;
  line2d: string;
  label2d: string;
  bunkerStroke2d: string;
  // 3D light and sky
  sunElevation: number;
  sunAzimuth: number;
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  turbidity: number;
  rayleigh: number;
  mie: number;
  envIntensity: number;
  exposure: number;
  fog: number;
  fogNear: number;
  fogFar: number;
  /** Shadows on when 3D opens (the Shadows button still works). */
  shadows: boolean;
  // 3D turf
  turf: string;
  outerTurf: number;
  stripe: number;
  grain: number;
  lineColor: string;
  numberFont: string;
  // 3D bunker surface
  roughness: number;
  clearcoat: number;
  envMap: number;
  /** How far the two bunker colors are softened toward warm cream (0 = as chosen). */
  soften: number;
  // Surroundings
  walls: number;
  boards: number;
  netColor: number;
  poleColor: number;
  /** Rolling hills, round trees and flowers outside the netting. */
  countryside: boolean;
}

export const LOOKS: Look[] = [
  {
    id: 'standard',
    name: 'Standard',
    blurb: 'The everyday look.',
    field2d: '#2f7d3c',
    around2d: '#173b23',
    grid2d: '#ffffff40',
    line2d: '#ffffff',
    label2d: '#ffffff',
    bunkerStroke2d: '#0a0a0acc',
    sunElevation: 42,
    sunAzimuth: 225,
    sunColor: 0xfff4e6,
    sunIntensity: 2.2,
    hemiSky: 0xdfeaff,
    hemiGround: 0x4a6a32,
    hemiIntensity: 0.5,
    turbidity: 4,
    rayleigh: 1,
    mie: 0.005,
    envIntensity: 0.3,
    exposure: 0.85,
    fog: 0xc9d8e6,
    fogNear: 350,
    fogFar: 1800,
    shadows: false,
    turf: '#2f6e24',
    outerTurf: 0xb8c8a8,
    stripe: 0.05,
    grain: 34,
    lineColor: 'rgba(255,255,255,0.75)',
    numberFont: "italic 600 {s}px Georgia, 'Times New Roman', serif",
    roughness: 0.3,
    clearcoat: 0.35,
    envMap: 1.6,
    soften: 0,
    walls: 0x141516,
    boards: 0x1c1d20,
    netColor: 0x111111,
    poleColor: 0x555a60,
    countryside: false,
  },
  {
    id: 'cozy',
    name: 'Cozy',
    blurb: 'Warm golden light, soft pastel colors and a little countryside.',
    field2d: '#86b86a',
    around2d: '#e9dcc3',
    grid2d: '#fffaf055',
    line2d: '#fffaf0',
    label2d: '#7a5f4a',
    bunkerStroke2d: '#5b3a2e66',
    sunElevation: 13,
    sunAzimuth: 235,
    sunColor: 0xffc58a,
    sunIntensity: 3.0,
    hemiSky: 0xffe7d6,
    hemiGround: 0x8fae6a,
    hemiIntensity: 0.55,
    turbidity: 8,
    rayleigh: 1.8,
    mie: 0.02,
    envIntensity: 0.35,
    exposure: 0.8,
    fog: 0xf3dcc8,
    fogNear: 160,
    fogFar: 900,
    shadows: true,
    turf: '#5b9444',
    outerTurf: 0xc9d99a,
    stripe: 0.07,
    grain: 18,
    lineColor: 'rgba(255,250,236,0.85)',
    numberFont: "700 {s}px ui-rounded, 'SF Pro Rounded', 'Arial Rounded MT Bold', system-ui, sans-serif",
    roughness: 0.45,
    clearcoat: 0.15,
    envMap: 1.1,
    soften: 0.1,
    walls: 0xcfe0c0,
    boards: 0xb98b62,
    netColor: 0x6b5a4a,
    poleColor: 0x9b7653,
    countryside: true,
  },
  {
    id: 'real',
    name: 'Hyper-real',
    blurb: 'Closest to the reference renders: glossy vinyl, crisp sun and shadows.',
    field2d: '#2c7436',
    around2d: '#0f2418',
    grid2d: '#ffffff50',
    line2d: '#ffffff',
    label2d: '#ffffff',
    bunkerStroke2d: '#000000aa',
    sunElevation: 50,
    sunAzimuth: 215,
    sunColor: 0xfffaf2,
    sunIntensity: 2.3,
    hemiSky: 0xe8f0ff,
    hemiGround: 0x3f5f2c,
    hemiIntensity: 0.3,
    turbidity: 2.5,
    rayleigh: 0.8,
    mie: 0.004,
    envIntensity: 0.3,
    exposure: 0.8,
    fog: 0xd2deea,
    fogNear: 500,
    fogFar: 2400,
    shadows: true,
    turf: '#2b6a22',
    outerTurf: 0xa9bb98,
    stripe: 0.06,
    grain: 46,
    lineColor: 'rgba(255,255,255,0.85)',
    numberFont: "italic 600 {s}px Georgia, 'Times New Roman', serif",
    roughness: 0.18,
    clearcoat: 0.7,
    envMap: 1.7,
    soften: 0,
    walls: 0x111213,
    boards: 0x18191b,
    netColor: 0x0c0c0c,
    poleColor: 0x4a4e54,
    countryside: false,
  },
];

export let look: Look = LOOKS[0];

export function setLook(id: ViewStyle | undefined) {
  look = LOOKS.find((l) => l.id === id) ?? LOOKS[0];
  if (typeof document !== 'undefined') document.documentElement.dataset.look = look.id;
}

export function nextLook(id: ViewStyle | undefined): ViewStyle {
  const i = LOOKS.findIndex((l) => l.id === (id ?? 'standard'));
  return LOOKS[(i + 1) % LOOKS.length].id;
}

/** Mixes a color toward warm cream; used to soften bunker colors in the Cozy style. */
export function soften(hex: string, amount: number): string {
  if (!amount) return hex;
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const cream = [255, 241, 222];
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v, i) => Math.round(v + (cream[i] - v) * amount));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
}
