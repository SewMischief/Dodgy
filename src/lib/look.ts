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

// Bunker-side numbers keep each theme's weight; the family is always the app font ({f}, src/lib/font.ts).
const SERIF = '600 {s}px {f}';
const ROUNDED = '700 {s}px {f}';

/** Shared starting values every theme builds on (the old Standard look, retired Dec 20). Not a theme itself. */
const BASE: Omit<Look, 'id' | 'name' | 'icon' | 'blurb'> = {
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
  numberFont: 'italic 600 {s}px {f}',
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
  {
    ...BASE,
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
];

/** The light look the light themes build on (the old Clear theme, retired Dec 20: Goldy, "Delete clear theme, too"). */
const CLEAR: Look = {
    ...BASE,
    id: 'clear' as ViewStyle,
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
    numberFont: '600 {s}px {f}',
    walls: 0xe9e4da,
    boards: 0xf1eee8,
    netColor: 0x3a3630,
    poleColor: 0x8a8378,
    scenery: 'none',
  };

/**
 * Lodge day (Goldy's pick J, Dec 16): Home's Lodge-by-day look across the whole app. Warm paper, walnut text,
 * forest green, stitched edges; the old Clear's light field, bunkers, and 3D. First in every list, and the default.
 */
LOOKS.unshift({
  ...CLEAR,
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

/**
 * The four outdoor themes (Goldy's keepers, Dec 18: B2, C2, G2, and V), made for bright sun, sweaty hands, and fast taps.
 * High contrast first; the 3D field stays a real field.
 */
LOOKS.push(
  {
    ...CLEAR,
    id: 'sunmax',
    name: 'Sun max',
    icon: '🌞',
    blurb: 'White, black, and gold. The most contrast for bright sun.',
    body: '#111111',
    cap: '#e8b30d',
    family: ['#111111', '#111111', '#111111', '#111111', '#111111', '#111111'],
    ink: '#000000',
    field2d: '#ffffff',
    around2d: '#ffffff',
    grid2d: '#00000018',
    line2d: '#111111',
    label2d: '#111111',
    bunkerStroke2d: '#000000',
    exposure: 0.95,
    walls: 0xffffff,
    boards: 0xffffff,
  },
  {
    ...BASE,
    id: 'dbs',
    name: 'DBS tribute',
    icon: '🔥',
    blurb: 'DoodleBug Sportz orange on black. A tribute to DBS Paintball.',
    body: '#ff7a00',
    cap: '#0f1012',
    family: ['#ff7a00', '#ff7a00', '#ff7a00', '#ff7a00', '#ff7a00', '#ff7a00'],
    ink: '#0f1012',
    field2d: '#dbe2c3',
    around2d: '#0f1012',
    grid2d: '#0f101222',
    line2d: '#5a6148',
    label2d: '#f2efe9',
    bunkerStroke2d: '#0f1012',
    shadows: true,
    numberFont: '800 {s}px {f}',
    roughness: 0.55,
    clearcoat: 0.1,
    walls: 0x0f1012,
    boards: 0xff5a10,
    netColor: 0x0f1012,
    poleColor: 0x2a2b2e,
  },
  {
    ...CLEAR,
    id: 'eink',
    name: 'E-ink',
    icon: '📄',
    blurb: 'Black ink on paper, like an e-reader. Calm and easy to read in sun.',
    body: '#f4f2ea',
    cap: '#111111',
    family: ['#f4f2ea', '#f4f2ea', '#f4f2ea', '#f4f2ea', '#f4f2ea', '#f4f2ea'],
    ink: '#111111',
    field2d: '#f4f2ea',
    around2d: '#ebe8de',
    grid2d: '#11111118',
    line2d: '#111111',
    label2d: '#111111',
    bunkerStroke2d: '#111111',
    walls: 0xebe8de,
    boards: 0xf4f2ea,
  },
  {
    ...BASE,
    id: 'whiteblack',
    name: 'White on black',
    icon: '⬛',
    blurb: 'White bunkers on a black field. Bold and simple.',
    body: '#f5f5f5',
    cap: '#9a9a9a',
    family: ['#f5f5f5', '#f5f5f5', '#f5f5f5', '#f5f5f5', '#f5f5f5', '#f5f5f5'],
    ink: '#000000',
    field2d: '#000000',
    around2d: '#000000',
    grid2d: '#ffffff1c',
    line2d: '#ffffff',
    label2d: '#ffffff',
    bunkerStroke2d: '#000000',
    numberFont: '700 {s}px {f}',
    walls: 0x000000,
    boards: 0x111111,
    netColor: 0x000000,
    poleColor: 0x333333,
  },
);

/** The outdoor themes also color Home (their designs, Dec 18); Home stays Lodge by day in the others. */
export const OUTDOOR: string[] = ['sunmax', 'dbs', 'eink', 'whiteblack'];

export let look: Look = LOOKS[0];

/** Picking a theme: its bunker colors come along only with "Bunker colors match theme" on (Goldy, Dec 20). */
export function themePick(id: ViewStyle | string, s: Pick<Settings, 'themeColors'>): Partial<Settings> {
  const l = lookById(id);
  return s.themeColors ? { viewStyle: l.id, bodyColor: l.body, capColor: l.cap } : { viewStyle: l.id };
}

/** The one-time move to Lodge day (Goldy's pick J, Dec 16), with its bunker colors. Theme can still change it after. */
export function toLodgeDay(s: Settings): Settings {
  const d = lookById('lodgeday');
  return { ...s, viewStyle: d.id, bodyColor: d.body, capColor: d.cap };
}

/** The phone's status bar color per theme. */
const BAR: Record<string, string> = { lodgeday: '#f3ede1', lodge: '#1b1915', sunmax: '#ffffff', dbs: '#0f1012', eink: '#ebe8de', whiteblack: '#000000' };
const LIGHT: string[] = ['lodgeday', 'sunmax', 'eink'];

/** Old theme names open as their new ones (src/lib/renames.ts). Anything unknown opens as Lodge day. */
export const lookById = (id: string | undefined) => LOOKS.find((l) => l.id === themeId(id)) ?? LOOKS[0];

export function setLook(id: string | undefined) {
  look = lookById(id);
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.look = look.id;
    document.documentElement.dataset.tone = LIGHT.includes(look.id) ? 'light' : 'dark';
    // The phone's status bar matches the top of the page in each theme.
    const bar = BAR[look.id] ?? '#f3ede1';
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
