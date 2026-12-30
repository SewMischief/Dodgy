// What the app hands the game when it opens (PlayGame.tsx to main.ts), always as a copy.
import type { LogoPic } from '../lib/logos';
import type { BunkerType, PlacedBunker } from '../lib/types';

export interface PlayField {
  id: string;
  name: string;
  bunkers: PlacedBunker[];
  /** Which logo each bunker wears, by bunker id, with the normal kit, and with the worn one. */
  logos?: Record<string, string>;
  wornLogos?: Record<string, string>;
  /** Set to the normal kit in Build, so Play keeps it that way. */
  normal?: boolean;
}

export interface PlaySetup {
  /** The field you were on comes first, as it looks right now. Then your other fields. */
  fields: PlayField[];
  library: BunkerType[];
  /** The logos themselves, when any field wears one. */
  logos?: LogoPic[];
  phone: boolean;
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

/** `ready` for the field, `open` once it's drawn and its own logo works, `failed` if it can't get there, and `close`. */
export type FromGame = { play: 'ready' | 'open' | 'failed' | 'close'; to?: GoTo };
export type ToGame = { play: 'setup'; setup: PlaySetup };
