import type { Settings, ViewStyle } from './types';
import { themeId } from './renames.ts';

/**
 * Themes change only how things look: colors, light, sky, grass, scenery and buttons.
 * Bunker shapes, sizes and places are the same in every theme.
 */
export type Scenery = 'none' | 'meadow' | 'forest' | 'desert';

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
}

const SERIF = "600 {s}px 'Iowan Old Style', 'Palatino', Georgia, serif";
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
    id: 'linen',
    name: 'Linen',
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
    turf: '#5f8a48',
    outerTurf: 0xc9d99a,
    stripe: 0.07,
    grain: 18,
    lineColor: 'rgba(255,250,236,0.85)',
    numberFont: SERIF,
    roughness: 0.55,
    clearcoat: 0.08,
    envMap: 1.1,
    walls: 0xcfe0c0,
    boards: 0xb98b62,
    netColor: 0x6b5a4a,
    poleColor: 0x9b7653,
    scenery: 'meadow',
  },
  {
    ...STANDARD,
    id: 'lodge',
    name: 'Lodge',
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
    turf: '#41662f',
    outerTurf: 0x8a9a5e,
    stripe: 0.06,
    grain: 30,
    lineColor: 'rgba(232,223,204,0.8)',
    numberFont: SERIF,
    roughness: 0.6,
    clearcoat: 0.06,
    envMap: 1.0,
    walls: 0x4a3a28,
    boards: 0x7a5534,
    netColor: 0x3a2c1c,
    poleColor: 0x6b4a2e,
    scenery: 'forest',
  },
  {
    ...STANDARD,
    id: 'blaze',
    name: 'Blaze',
    icon: '🟠',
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
  {
    ...STANDARD,
    id: 'clear',
    name: 'Clear',
    icon: '👓',
    blurb: 'Made to be easy to read: warm off-white, plain colors, and a light field so marks stand out.',
    body: '#c8102e',
    cap: '#1f5fbf',
    cartoon: false,
    family: ['#c8102e', '#c8102e', '#c8102e', '#c8102e', '#c8102e', '#c8102e'],
    ink: '#1c1917',
    // Light field: lanes, breakouts and players read clearly on it.
    field2d: '#e1e7d9',
    around2d: '#f1eee8',
    grid2d: '#8f9f8a40',
    line2d: '#6b7565',
    label2d: '#615a52',
    bunkerStroke2d: '#1c1917cc',
    exposure: 0.9,
    turf: '#4b8239',
    stripe: 0.03,
    grain: 16,
    clearcoat: 0.15,
    envMap: 1.2,
    numberFont: "600 {s}px -apple-system, 'SF Pro Text', system-ui, sans-serif",
    walls: 0xe9e4da,
    boards: 0xf1eee8,
    netColor: 0x3a3630,
    poleColor: 0x8a8378,
    scenery: 'none',
  },
];

// Clear goes first in every theme list (Goldy, Dec 11).
LOOKS.unshift(LOOKS.pop()!);

/**
 * Lodge day (Goldy's pick J, Dec 16): Home's Lodge-by-day look across the whole app. Warm paper, walnut text,
 * forest green, stitched edges; the same light field, bunkers, and 3D as Clear. First in every list, and the default.
 */
LOOKS.unshift({
  ...LOOKS[0],
  id: 'lodgeday',
  name: 'Lodge day',
  icon: '🏕️',
  blurb: 'Warm paper, walnut and forest green, with stitched edges. Light and easy to read.',
  around2d: '#f3ede1',
  label2d: '#7a6c5a',
  bunkerStroke2d: '#2e261dcc',
  walls: 0xebe3d4,
  boards: 0xf3ede1,
});

export let look: Look = LOOKS[0];

/** The one-time move to Lodge day (Goldy's pick J, Dec 16), with its bunker colors. Theme can still change it after. */
export function toLodgeDay(s: Settings): Settings {
  const d = lookById('lodgeday');
  return { ...s, viewStyle: d.id, bodyColor: d.body, capColor: d.cap };
}

const LIGHT: string[] = ['linen', 'clear', 'lodgeday'];

/** Old theme names open as their new ones (src/lib/renames.ts): Cozy is Linen, Woodsy is Lodge, Candy and Desert
 * are Blaze. Beach and Chill were removed (Dec 11): old picks fall through to Standard. */
export const lookById = (id: string | undefined) => LOOKS.find((l) => l.id === themeId(id)) ?? LOOKS[0];

export function setLook(id: string | undefined) {
  look = lookById(id);
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.look = look.id;
    document.documentElement.dataset.tone = LIGHT.includes(look.id) ? 'light' : 'dark';
    // The phone's status bar matches the top of the page in each theme.
    const bar = look.id === 'lodgeday' ? '#f3ede1' : look.id === 'clear' ? '#fcfaf6' : look.id === 'linen' ? '#fbf8f2' : look.id === 'lodge' ? '#1b1915' : look.id === 'blaze' ? '#161616' : '#0b1d2a';
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', bar);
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
