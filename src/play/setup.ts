// What the app hands the game when it opens (PlayGame.tsx to main.ts), always as a copy.
import type { Kit, LogoPic } from '../lib/logos';
import type { StartBoxes } from '../lib/startBoxes';
import type { BunkerType, PlacedBunker } from '../lib/types';
import type { LaneShot, LaneStart } from '../lanes/lanes';
import type { Taught } from './lessons';

export interface PlayField {
  id: string;
  name: string;
  bunkers: PlacedBunker[];
  /** Where its start boxes are, when that isn't the ends of the field. */
  startBoxes?: StartBoxes;
  /** Which logo each bunker wears, by bunker id, and with the Worn DBS kit. */
  logos?: Record<string, string>;
  dbsLogos?: Record<string, string>;
  /** The kit picked for it in Build, which Play keeps. */
  kit?: Kit;
}

export interface PlaySetup {
  /** The field you were on comes first, as it looks right now. Then your other fields. */
  fields: PlayField[];
  library: BunkerType[];
  /** The logos themselves, when any field wears one. */
  logos?: LogoPic[];
  /** The breakouts saved for each field. Unset in Field Day, which has no breakouts. */
  taught?: Record<string, Taught>;
  phone: boolean;
  /** Opened to shoot a lane from Plan or Walk, not to play. */
  lane?: LaneStart;
  look?: string;
  body?: string;
  cap?: string;
  mirror?: boolean;
  /** The jersey number of whoever is playing, if they have one. */
  number?: string;
  /** Which Uprising jersey your team wears: UJ-A (10 Years), unless this says B (the space alien). */
  jersey?: 'A' | 'B';
  /** The theme's colors, by their names in styles.css. */
  colors: Record<string, string>;
}

/** The theme colors the game's menus use. */
export const COLORS = ['--bg', '--panel', '--panel-2', '--line', '--text', '--muted', '--accent', '--primary-bg', '--primary-text', '--danger', '--input-bg', '--lday-on'];

/** The app shows play.html with this on its address. Without it, the page plays the built-in fields by itself. */
export const IN_APP = '#field';

/** The round buttons beside the logo in the game's menu: they close the game and go there, as in the app's own menu. */
export type GoTo = 'home' | 'make' | 'walk' | 'plan';

/** What the breakouts page opens with. `inMatch`: over a match that's still going. */
export interface OpenBreakouts { ours: OurRun; inMatch?: boolean }

/** After the breakouts page: watch a point, or play a match, with what's picked. Unset goes back to where it was opened. */
export type AfterTeach = 'watch' | 'match';

/** The breakout our team runs on a layout, by id (unset = they take turns), and your place on the start box, 0 to 4, which is your position in it. */
export interface OurRun { run?: string; spot: number }

/** `shot` is a lane to save and `slide` a finished picture, both from shooting a lane. `teach` opens the breakouts page (TeachAi.tsx), over the game. `ready` for the field, `open` once it's drawn and its own logo works, `failed` if it can't get there, and `close`. */
export type FromGame = { play: 'ready' | 'open' | 'failed' | 'close'; to?: GoTo } | ({ play: 'teach'; layout: string } & OpenBreakouts) | { play: 'shot'; shot: LaneShot } | { play: 'slide'; slide: Blob };
export type ToGame = { play: 'setup'; setup: PlaySetup } | { play: 'taught'; layout: string; taught: Taught; ours: OurRun; go?: AfterTeach };
