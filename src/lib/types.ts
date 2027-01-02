import type { NameAt, NameSide } from './nameLabels';
import type { OwnEyes } from './pose';
import type { TeamMe } from './teamMe';

// Field coordinates are in feet. x runs along the 150 ft length (0 = left back line),
// y runs along the 120 ft width (0 = top sideline as drawn on screen).
export const FIELD_LENGTH = 150;
export const FIELD_WIDTH = 120;
export const GRID = 10;

export type ShapeKind =
  | 'cylinder' // can, pin
  | 'box' // small brick, giant brick
  | 'beam' // snake beam (a long tube)
  | 'wall' // mini wall (long, low, with bumps on top)
  | 'wing' // wedge (fin-like, tall at one end)
  | 'giantwedge' // block with a 45 degree ramp at one end
  | 'triangle' // dorito, baby dorito (three-sided pyramid)
  | 'triprism' // cake, tall cake (three-sided column with rounded edges, like a slice)
  | 'plus' // clover
  | 'pyramid' // temple, maya temple (sloped sides, flat top)
  | 'startbase';

export type Orientation = 'upright' | 'lying' | 'onEnd';

export interface BunkerType {
  id: string;
  name: string; // Goldy's name
  standard: string; // standard SupAir / NXL name
  code: string; // legend code, e.g. Wg
  shape: ShapeKind;
  /** Size along the bunker's own long axis, in feet (diameter for round ones, side for triangles). */
  length: number;
  /** Size across, in feet. */
  width: number;
  height: number;
  /** How much of the length and width (ft) is only the swell at its fattest spot (src/lib/belly.ts). */
  belly?: { length?: number; width?: number };
  /** Top size for pyramids (temple, Maya temple), in feet. */
  topSize?: number;
  orientations: Orientation[];
  color: string;
  /** Which numbers are estimates rather than Goldy's own numbers. */
  guesses: Array<'length' | 'width' | 'height' | 'shape'>;
  note?: string;
  /** True once sizes were typed in on the Bunker library screen. */
  edited?: boolean;
  /** One color all over (no top or end panels), like the pin. */
  plain?: boolean;
  /** Real shape from a 3D-printer file (src/lib/shapes/<model>.json), stretched to length x height x width. */
  model?: string;
}

export interface PlacedBunker {
  id: string;
  typeId: string;
  x: number;
  y: number;
  /** Degrees, clockwise as seen from above (screen view). */
  rot: number;
  orientation: Orientation;
  name?: string;
  /** The name seen from the other end (side 2); unset = the same name from both ends (src/lib/nameLabels.ts). */
  name2?: string;
  /** Its name for people outside the team; unset = its plain name (src/lib/publicNames.ts). Never one of our codes. */
  pub?: string;
  /** Its name label nudged and turned (Goldy). */
  nameAt?: NameAt;
  /** Flipped over (mirror image). Mirrored twins are flipped. */
  flip?: boolean;
  /** This bunker's own air level (-1 soft to 1 full). Unset = follows the layout's level. */
  air?: number;
  /** The mirrored copy on the other half of the field, if any. */
  twinId?: string;
  /** Build: marked as right ("set"). Locked with a green glow until it is unset on purpose. */
  set?: boolean;
  /** Lying giant wedge turned the other way up (rare; Goldy). */
  over?: boolean;
  /** Its own colors, mirrored or not (its twin keeps the field's). Unset = the field's. */
  body?: string;
  cap?: string;
}

export interface Zone {
  id: string;
  name: string;
  /** The name seen from the other end (side 2); unset = the same name from both ends. */
  name2?: string;
  /** Its name label nudged and turned. */
  nameAt?: NameAt;
  points: number[]; // flat [x1, y1, x2, y2, ...] in feet
  color: string;
}

/** Field walk layers, saved with the layout and shared by all staff. */
export type MarkLayer = 'bounce' | 'lane' | 'breakout';

export interface Mark {
  id: string;
  layer: MarkLayer;
  /** Flat [x1, y1, x2, y2, ...] in feet. Lanes have 2 points; bounce shots and breakouts can have more. */
  points: number[];
  /** Height in feet of each point (gun, bounce spot on a bunker, landing). Unset = defaults by layer. */
  heights?: number[];
  /** Points (by index) whose height was set with a slider: they keep it when the line is moved. */
  hand?: number[];
  /** A lane shot the high way, over something: the other aim that reaches the same spot. */
  lob?: true;
  name?: string;
  /** Set (Goldy, Dec 20): locked in place, its points can't be dragged until it's unlocked. */
  locked?: boolean;
  /** Who drew it, for credit when layers are shared around the team. */
  by?: string;
  /** How it was drawn when it came in a file (drawnOf), so a newer one can take its place while nobody moved it here. Stays on the device. */
  got?: string;
  /** When it was last drawn, moved, or renamed, on any device: an older file never takes the place of a newer line. */
  at?: number;
}

/** Tournament details for a layout file (each tournament gets its own layout). */
export interface EventInfo {
  name?: string;
  place?: string;
  /** Dates as typed by the date picker (YYYY-MM-DD). */
  start?: string;
  end?: string;
  notes?: string;
}

/** Who wrote a note: initials plus jersey number for players, or Staff. */
export interface NoteAuthor {
  initials: string;
  staff?: boolean;
  number?: string;
}

/** What a note is about. Its name is kept, so the note still says so after the thing is gone (src/notes/about.ts). */
export interface NoteAbout {
  kind: 'bunker' | 'shot' | 'zone';
  id: string;
  name: string;
  /** The kind of bunker, or the kind of line: the same id on something else isn't the same thing. */
  type?: string;
}

export interface LayoutNote {
  id: string;
  text: string;
  at: number;
  done?: boolean;
  /** Team notes travel with shared note files and layout files; personal notes stay on this iPad. */
  team?: boolean;
  by?: NoteAuthor;
  /** The bunker, shot, or zone it's about; none means the whole field. */
  about?: NoteAbout;
  /** Last change (done or not), so the newest change wins when notes sync online. */
  edited?: number;
}

export interface Layout {
  id: string;
  name: string; // tournament / layout name
  createdAt: number;
  updatedAt: number;
  savedAt?: number;
  bunkers: PlacedBunker[];
  zones: Zone[];
  /** Where the start boxes stand, when that isn't the ends of the field (a 1v1 layout). Ask startBoxes() in startBoxes.ts, not this. */
  startBoxes?: { left: { x: number; y: number }; right: { x: number; y: number } };
  /** Field walk layers: bounce shots, shooting lanes and breakouts. */
  marks?: Mark[];
  event?: EventInfo;
  /** The event this layout belongs to (src/events). Unset = the Sandbox. */
  eventId?: string;
  /** Quick ideas jotted down while reviewing, read later in Plan. */
  notes?: LayoutNote[];
  /** Air level for all bunkers (-1 soft to 1 full, 0 normal). */
  air?: number;
  /** A photo under the field in Build, for tracing a layout from a picture. */
  backdrop?: Backdrop;
  /** Where the field is and which way it lies, for the real sun, wind, and weather (list build A3). */
  site?: FieldSite;
}

/** The field's real spot on Earth and its angle, and the match whose weather is on. */
export interface FieldSite {
  /** Town or venue, as found (or "Here" from the iPad's location). */
  place?: { name: string; lat: number; lon: number; tz: string };
  /** The field direction (same angle as the sun's "az") that points to true north. Unset = not pointed yet. */
  north?: number;
  /** Weather on for this match (its key) or picked time ("YYYY-MM-DDTHH:MM"). Unset = off. */
  on?: string;
  /** The forecast over that match, kept so lanes bend with its wind (also with no signal). */
  air?: SiteAir;
}

/** The air over a match: what moves the paint. */
export interface SiteAir {
  tempF: number;
  /** Relative humidity 0-1. */
  rh: number;
  elevFt: number;
  windMph: number;
  /** Where the wind comes from, compass bearing. */
  windFrom: number;
}

/** A field photo placed under the layout. The picture itself is stored apart (photo:<id>). */
export interface Backdrop {
  photo: string;
  /** Picture size in pixels. */
  w: number;
  h: number;
  /** Middle of the picture on the field, in feet. */
  x: number;
  y: number;
  /** Feet per picture pixel (the zoom). */
  ftPerPx: number;
  /** Turn in degrees. */
  rot: number;
  /** See-through amount, 0 (solid) to 0.9. */
  fade: number;
  /** Hidden for now (kept for later). */
  hidden?: boolean;
  /** Set in place: locked, bunkers go on top. */
  set?: boolean;
  /** Came from an NXL layout (already exact), so it isn't kept again under Saved fields. */
  nxl?: boolean;
}

export type ViewStyle = 'lodge' | 'lodgeday' | 'dbs' | 'eink' | 'whiteblack';

/** Times the usual turning, the same three as Play's. */
export const LOOK_SPEEDS = { slow: 0.62, medium: 1, fast: 1.55 };
export type LookSpeed = keyof typeof LOOK_SPEEDS;

export interface Settings {
  /** Who is using this iPad, for the small tag on team notes. */
  me?: NoteAuthor;
  /** The name on this device's profile page (stays on the device). */
  myName?: string;
  /** Names put on lines sent from here, so they still count as yours after your name changes or goes. */
  drewAs?: string[];
  /** What the team's app last said about me, and whether I'm signed in there (lib/teamMe). */
  teamMe?: { on: boolean; said: TeamMe };
  /** Online mode: team notes sync by themselves over the internet. */
  online?: boolean;
  /** The team code everyone types in to share team notes online. */
  team?: string;
  /** How the whole app looks. Visual only: shapes and functions are the same in every style. */
  viewStyle?: ViewStyle;
  /** Starter layouts already added (so a deleted one doesn't come back). */
  seeded?: string[];
  snap: boolean;
  mirror: boolean;
  /** Build's turn bubble clicks onto each 45° mark (Goldy, Dec 20: on by default; off = free turning). */
  turn45?: boolean;
  /** Bunker body color; tops and end panels use capColor. Unset = NXL red and blue. The same two = Solid. */
  bodyColor?: string;
  capColor?: string;
  /** Split colors swap on the mirrored twins past the 50 (Goldy, Dec 20: "the split should be able to mirror"). */
  mirrorColors?: boolean;
  /** Picking a theme also sets its bunker colors (Goldy, Dec 20: "Normally not checked"). Off = colors stay. */
  themeColors?: boolean;
  showCodes: boolean;
  /** 2D only: color each bunker type differently instead of the NXL red with blue tops. */
  colorByType: boolean;
  eyeHeight: number; // feet
  shadows: boolean;
  personHeight: number;
  /** Your own viewing heights in the 3D walk. A pose left out follows personHeight. */
  ownEyes?: OwnEyes;
  /** How fast the 3D view turns as you drag it. Unset = medium. Play has its own. */
  lookSpeed?: LookSpeed;
  /** The 3D view's sticks go on the right, and what was there goes on the left. */
  swapSticks?: boolean;
  /** Which field walk layers are shown. A layer can only be edited while it is shown. */
  layers?: Partial<Record<MarkLayer, boolean>>;
  /** People whose shared lines are hidden on this device (Goldy, Dec 20: focus on your own role). */
  hideBy?: string[];
  /** Where the sun sits, placed by hand. Unset = the theme's own sun. */
  sun?: SunSpot;
  /** Sun shadows drawn on the 2D field. */
  sunShadows2d?: boolean;
  /** Keep the field photo after the layout is saved (normally it's deleted, since it's only for tracing). */
  keepPhotoAfterSave?: boolean;
  /** What the field walks show besides the mark layers. Unset = SHOW_DEFAULTS in marks.ts. */
  show?: { zones?: boolean; names?: boolean };
  /** Which end's bunker and zone names show (Goldy's pick Name-B2): Side 1, Side 2, or All (unset). */
  nameSide?: NameSide;
  /** Flip: each end's name turned to read upright from that end (Goldy, Dec 18). */
  nameFlip?: boolean;
  /** Shooting lanes: red/white/red cones instead of a simple line, and the break/bounce heat map. Unset = off. */
  lanes?: { cones?: boolean; heat?: boolean; bounce?: number };
  /**
   * The Shot card (Goldy, Dec 16): the shooter's height (ft, the whole player; unset = personHeight) and the paint
   * (index into PAINTS, 0 best/green line to 4 worst/red line; unset = standard). Lanes and opps' beams use both.
   */
  shot?: { height?: number; paint?: number };
}

/** A spot in the sky: direction around the field (0-360, same as the 3D sky) and height above the horizon (degrees). */
export interface SunSpot {
  az: number;
  el: number;
}

export const DEFAULT_SETTINGS: Settings = {
  snap: true,
  mirror: true,
  showCodes: true,
  colorByType: false,
  eyeHeight: 5.5,
  shadows: false,
  personHeight: 6,
};
