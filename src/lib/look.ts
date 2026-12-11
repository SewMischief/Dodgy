import type { ViewStyle } from './types';

/**
 * Themes change only how things look: colors, light, sky, grass, scenery and buttons.
 * Bunker shapes, sizes and places are the same in every theme.
 */
export type Scenery = 'none' | 'meadow' | 'forest' | 'beach' | 'desert';

export interface Look {
  id: ViewStyle;
  name: string;
  icon: string;
  blurb: string;
  /** Bunker colors this theme sets: body, and tops/end panels. */
  body: string;
  cap: string;
  /** 2D: cartoon bunker symbols with a color per bunker family, thick outline and a shine. */
  cartoon: boolean;
  /** 2D family colors: round, block, wedge, dorito, snake, other (clover, temples, cakes). */
  family: [string, string, string, string, string, string];
  ink: string;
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
  // Surroundings
  walls: number;
  boards: number;
  netColor: number;
  poleColor: number;
  scenery: Scenery;
  /** A trial version of another theme: listed in the Theme menu, not in the Home theme row. */
  trialOf?: ViewStyle;
}

const ROUNDED = "700 {s}px ui-rounded, 'SF Pro Rounded', 'Arial Rounded MT Bold', system-ui, sans-serif";

const STANDARD: Look = {
  id: 'standard',
  name: 'Standard',
  icon: '◎',
  blurb: 'The everyday NXL look.',
  body: '#d71f26',
  cap: '#1f6fd1',
  cartoon: false,
  family: ['#d71f26', '#d71f26', '#d71f26', '#d71f26', '#d71f26', '#d71f26'],
  ink: '#0a0a0a',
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
  walls: 0x141516,
  boards: 0x1c1d20,
  netColor: 0x111111,
  poleColor: 0x555a60,
  scenery: 'none',
};

export const LOOKS: Look[] = [
  STANDARD,
  {
    ...STANDARD,
    id: 'cozy',
    name: 'Cozy',
    icon: '☀️',
    blurb: 'Warm golden light, soft pastels and a little countryside.',
    body: '#ec7b62',
    cap: '#78b4dc',
    cartoon: true,
    family: ['#ec7b62', '#f2a65a', '#e8c35a', '#d98bb5', '#8cc08a', '#9a8fd6'],
    ink: '#5b3a2e',
    field2d: '#86b86a',
    around2d: '#e9dcc3',
    grid2d: '#fffaf055',
    line2d: '#fffaf0',
    label2d: '#7a5f4a',
    bunkerStroke2d: '#5b3a2e',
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
    numberFont: ROUNDED,
    roughness: 0.45,
    clearcoat: 0.15,
    envMap: 1.1,
    walls: 0xcfe0c0,
    boards: 0xb98b62,
    netColor: 0x6b5a4a,
    poleColor: 0x9b7653,
    scenery: 'meadow',
  },
  {
    ...STANDARD,
    id: 'woodsy',
    name: 'Woodsy',
    icon: '🌲',
    blurb: 'A friendly forest camp: pine trees, warm wood and mossy greens.',
    body: '#c8643a',
    cap: '#2f6b4f',
    cartoon: true,
    family: ['#c8643a', '#a8743f', '#d9a441', '#7a9a4a', '#b5543c', '#5d8a6a'],
    ink: '#2b1d12',
    field2d: '#4f7f3a',
    around2d: '#2a3a22',
    grid2d: '#f3e9d255',
    line2d: '#f3e9d2',
    label2d: '#f3e9d2',
    bunkerStroke2d: '#2b1d12',
    sunElevation: 30,
    sunAzimuth: 240,
    sunColor: 0xffe2b0,
    sunIntensity: 2.6,
    hemiSky: 0xe9f0d8,
    hemiGround: 0x4a5a2a,
    hemiIntensity: 0.55,
    turbidity: 6,
    rayleigh: 1.4,
    mie: 0.01,
    envIntensity: 0.3,
    exposure: 0.82,
    fog: 0xc9d6b8,
    fogNear: 140,
    fogFar: 700,
    shadows: true,
    turf: '#4a7a30',
    outerTurf: 0x8a9a5e,
    stripe: 0.06,
    grain: 30,
    lineColor: 'rgba(243,233,210,0.85)',
    numberFont: "700 {s}px 'Rockwell', 'Georgia', serif",
    roughness: 0.5,
    clearcoat: 0.12,
    envMap: 1.0,
    walls: 0x4a3a28,
    boards: 0x7a5534,
    netColor: 0x3a2c1c,
    poleColor: 0x6b4a2e,
    scenery: 'forest',
  },
  {
    ...STANDARD,
    id: 'chill',
    name: 'Chill',
    icon: '🌊',
    blurb: 'Cool, calm and modern: soft blues, clean lines, lots of space.',
    body: '#3aa8a1',
    cap: '#2b3a55',
    cartoon: true,
    family: ['#4fb8b2', '#6c8cff', '#7fc8f0', '#9b8cff', '#55c79a', '#5d7a9e'],
    ink: '#1d2a3a',
    field2d: '#5fa88a',
    around2d: '#e7eef3',
    grid2d: '#ffffff60',
    line2d: '#ffffff',
    label2d: '#5d7186',
    bunkerStroke2d: '#1d2a3a',
    sunElevation: 55,
    sunAzimuth: 200,
    sunColor: 0xf2f7ff,
    sunIntensity: 2.0,
    hemiSky: 0xe6f0ff,
    hemiGround: 0x5a7a7a,
    hemiIntensity: 0.8,
    turbidity: 2,
    rayleigh: 0.7,
    mie: 0.003,
    envIntensity: 0.4,
    exposure: 0.86,
    fog: 0xdfe9f2,
    fogNear: 250,
    fogFar: 1400,
    shadows: true,
    turf: '#4f9a78',
    outerTurf: 0xd5e2e6,
    stripe: 0.05,
    grain: 10,
    lineColor: 'rgba(255,255,255,0.9)',
    numberFont: "300 {s}px 'Avenir Next', 'Helvetica Neue', system-ui, sans-serif",
    roughness: 0.4,
    clearcoat: 0.25,
    envMap: 1.3,
    walls: 0xe9eef2,
    boards: 0xc9d4dd,
    netColor: 0x8a9aaa,
    poleColor: 0xb8c4ce,
    scenery: 'none',
  },
  {
    ...STANDARD,
    id: 'beach',
    name: 'Beach',
    icon: '🌴',
    blurb: 'Sunset at the shore: sand, sea and coral colors.',
    body: '#ff7a59',
    cap: '#ffc94a',
    cartoon: true,
    family: ['#ff7a59', '#ffb347', '#ffd166', '#ff8fab', '#2ec4b6', '#4cc9f0'],
    ink: '#3a2a20',
    field2d: '#58b06a',
    around2d: '#f4e1b8',
    grid2d: '#ffffff60',
    line2d: '#fffdf5',
    label2d: '#8a6a3e',
    bunkerStroke2d: '#3a2a20',
    sunElevation: 9,
    sunAzimuth: 250,
    sunColor: 0xffb38a,
    sunIntensity: 3.2,
    hemiSky: 0xffe0cc,
    hemiGround: 0xd9c08a,
    hemiIntensity: 0.6,
    turbidity: 10,
    rayleigh: 2.2,
    mie: 0.025,
    envIntensity: 0.35,
    exposure: 0.8,
    fog: 0xf7cdb0,
    fogNear: 220,
    fogFar: 1300,
    shadows: true,
    turf: '#4e9a52',
    outerTurf: 0xf0dcab,
    stripe: 0.06,
    grain: 16,
    lineColor: 'rgba(255,253,245,0.9)',
    numberFont: ROUNDED,
    roughness: 0.35,
    clearcoat: 0.3,
    envMap: 1.3,
    walls: 0xf6e4c0,
    boards: 0x2ec4b6,
    netColor: 0x5a4a3a,
    poleColor: 0xe9d3a8,
    scenery: 'beach',
  },
  {
    ...STANDARD,
    id: 'blaze',
    name: 'Blaze',
    icon: '🎯',
    blurb: 'Muted blaze orange and matte black. Calm, sharp and professional.',
    body: '#c8672f',
    cap: '#2a2a2a',
    cartoon: false,
    family: ['#c8672f', '#c8672f', '#c8672f', '#c8672f', '#c8672f', '#c8672f'],
    ink: '#141414',
    field2d: '#3e6b44',
    around2d: '#1c1c1c',
    grid2d: '#ffffff33',
    line2d: '#efe6dc',
    label2d: '#f2e8de',
    bunkerStroke2d: '#141414cc',
    sunElevation: 34,
    sunAzimuth: 230,
    sunColor: 0xffe8d2,
    sunIntensity: 2.1,
    hemiSky: 0xe9e2da,
    hemiGround: 0x3e4a34,
    hemiIntensity: 0.5,
    turbidity: 5,
    rayleigh: 0.9,
    mie: 0.006,
    envIntensity: 0.25,
    exposure: 0.8,
    fog: 0xcfc6bc,
    fogNear: 330,
    fogFar: 1700,
    shadows: true,
    turf: '#3a6a34',
    outerTurf: 0x2a2a2a,
    stripe: 0.05,
    grain: 28,
    lineColor: 'rgba(239,230,220,0.8)',
    numberFont: "700 {s}px 'Avenir Next', 'Helvetica Neue', system-ui, sans-serif",
    // Matte vinyl: rougher, less shine.
    roughness: 0.6,
    clearcoat: 0.08,
    envMap: 0.9,
    walls: 0x1c1c1c,
    boards: 0xc8672f,
    netColor: 0x161616,
    poleColor: 0x3a3632,
    scenery: 'none',
  },
];

/* ---------- Grown-up trials of Woodsy and Cozy (examples round, Dec 11) ----------
   Same 3D world as the theme they come from; calmer colors, flatter buttons, less sparkle. */
const WOODSY = LOOKS.find((l) => l.id === 'woodsy')!;
const COZY = LOOKS.find((l) => l.id === 'cozy')!;
const SERIF = "600 {s}px 'Iowan Old Style', 'Palatino', Georgia, serif";
LOOKS.push(
  {
    ...WOODSY,
    id: 'woodsy-lodge',
    trialOf: 'woodsy',
    name: 'Woodsy · Lodge',
    icon: '🌲',
    blurb: 'Walnut, leather and brass. A quiet mountain lodge.',
    body: '#9a5b3e',
    cap: '#3f5a49',
    cartoon: false,
    family: ['#9a5b3e', '#9a5b3e', '#9a5b3e', '#9a5b3e', '#9a5b3e', '#9a5b3e'],
    ink: '#1b1712',
    field2d: '#46633c',
    around2d: '#1b1915',
    grid2d: '#e8dfcc30',
    line2d: '#e8dfcc',
    label2d: '#cfc3ab',
    bunkerStroke2d: '#1b1712cc',
    turf: '#41662f',
    lineColor: 'rgba(232,223,204,0.8)',
    numberFont: SERIF,
    roughness: 0.6,
    clearcoat: 0.06,
  },
  {
    ...WOODSY,
    id: 'woodsy-evergreen',
    trialOf: 'woodsy',
    name: 'Woodsy · Evergreen',
    icon: '🌲',
    blurb: 'Deep spruce, cream and old gold. National park, after dark.',
    body: '#a8603f',
    cap: '#2c4a3c',
    cartoon: true,
    family: ['#a8603f', '#8c6a45', '#b8954a', '#6f8a5a', '#8e4a3a', '#557a68'],
    ink: '#16201b',
    field2d: '#3f6a45',
    around2d: '#14201b',
    grid2d: '#e9e4d62e',
    line2d: '#e9e4d6',
    label2d: '#c9c4b2',
    bunkerStroke2d: '#14100c',
    turf: '#3d6a34',
    lineColor: 'rgba(233,228,214,0.8)',
    numberFont: SERIF,
    roughness: 0.55,
    clearcoat: 0.08,
  },
  {
    ...WOODSY,
    id: 'woodsy-stone',
    trialOf: 'woodsy',
    name: 'Woodsy · Moss & Stone',
    icon: '🪨',
    blurb: 'Muted moss, slate and weathered cedar. Calm and modern.',
    body: '#a07e64',
    cap: '#3f4a3a',
    cartoon: false,
    family: ['#a07e64', '#a07e64', '#a07e64', '#a07e64', '#a07e64', '#a07e64'],
    ink: '#1c1f1c',
    field2d: '#53674b',
    around2d: '#1e211e',
    grid2d: '#e4e6df2a',
    line2d: '#e4e6df',
    label2d: '#b9beb2',
    bunkerStroke2d: '#1c1f1ccc',
    turf: '#4d6a40',
    lineColor: 'rgba(228,230,223,0.75)',
    numberFont: "500 {s}px 'Avenir Next', 'Helvetica Neue', system-ui, sans-serif",
    roughness: 0.65,
    clearcoat: 0.04,
  },
  {
    ...COZY,
    id: 'cozy-linen',
    trialOf: 'cozy',
    name: 'Cozy · Linen',
    icon: '☀️',
    blurb: 'Linen, terracotta and sage. Warm, simple and tidy.',
    body: '#b5654a',
    cap: '#5d7489',
    cartoon: false,
    family: ['#b5654a', '#b5654a', '#b5654a', '#b5654a', '#b5654a', '#b5654a'],
    ink: '#3b322b',
    field2d: '#7f9a68',
    around2d: '#e9e1d3',
    grid2d: '#fffaf040',
    line2d: '#fbf7ef',
    label2d: '#857868',
    bunkerStroke2d: '#3b322bcc',
    turf: '#5f8a48',
    numberFont: SERIF,
    roughness: 0.55,
    clearcoat: 0.08,
  },
  {
    ...COZY,
    id: 'cozy-hearth',
    trialOf: 'cozy',
    name: 'Cozy · Hearth',
    icon: '🕯️',
    blurb: 'Cocoa, candlelight and soft clay. Cozy for the evening.',
    body: '#c47e62',
    cap: '#7d8f9c',
    cartoon: true,
    family: ['#c47e62', '#c9955f', '#c9aa66', '#b08390', '#8ea183', '#8b86a6'],
    ink: '#2a211c',
    field2d: '#6a8a58',
    around2d: '#2a211c',
    grid2d: '#f1e6d830',
    line2d: '#f1e6d8',
    label2d: '#bba894',
    bunkerStroke2d: '#21190f',
    turf: '#557f40',
    numberFont: SERIF,
    roughness: 0.5,
    clearcoat: 0.1,
  },
  {
    ...COZY,
    id: 'cozy-oat',
    trialOf: 'cozy',
    name: 'Cozy · Oat & Rose',
    icon: '🌾',
    blurb: 'Oatmeal, dusty rose and slate. Soft, but grown up.',
    body: '#b07a72',
    cap: '#6f8296',
    cartoon: true,
    family: ['#c08a80', '#c4a07c', '#c9b27e', '#a98799', '#93a68a', '#8e93ad'],
    ink: '#3d3633',
    field2d: '#89a377',
    around2d: '#e7dfd2',
    grid2d: '#ffffff45',
    line2d: '#fbf8f3',
    label2d: '#8a7f76',
    bunkerStroke2d: '#4a3f3a',
    turf: '#638c4c',
    numberFont: "500 {s}px 'Avenir Next', 'Helvetica Neue', system-ui, sans-serif",
    roughness: 0.5,
    clearcoat: 0.1,
  },
);

export let look: Look = LOOKS[0];

const LIGHT: string[] = ['cozy', 'chill', 'beach', 'cozy-linen', 'cozy-oat'];

/** Candy became Desert, and Desert became Blaze (Dec 11): old picks open as Blaze. */
export const lookById = (id: string | undefined) => LOOKS.find((l) => l.id === (id === 'candy' || id === 'desert' ? 'blaze' : id)) ?? LOOKS[0];

export function setLook(id: string | undefined) {
  look = lookById(id);
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.look = look.id;
    document.documentElement.dataset.tone = LIGHT.includes(look.id) ? 'light' : 'dark';
  }
}

/** Which color family a bunker shape belongs to, for the cartoon 2D symbols. */
export function familyIndex(shape: string): number {
  switch (shape) {
    case 'cylinder':
      return 0;
    case 'box':
    case 'wall':
      return 1;
    case 'wing':
    case 'giantwedge':
      return 2;
    case 'triangle':
      return 3;
    case 'beam':
      return 4;
    default:
      return 5;
  }
}

/** Lighter version of a color, for the cartoon caps and shines. */
export function tint(hex: string, amount: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (255 - v) * amount));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
}
