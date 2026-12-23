/**
 * True in the public field program (Goldy, Dec 17): the same code as Dodgy, built a second way
 * (`npm run build:field`, mode "field") with only Fields switched on: build, walk, and plan. No events, rosters,
 * scouting, weather, or Play (game mode waits until much later). Fixed at build time, so Dodgy's own build
 * drops every branch that checks it.
 */
export const SOLO = import.meta.env.MODE === 'field';

/** The shot simulator is in Dodgy and Field Day alike "for now" (Goldy, Dec 22). `!SOLO` here takes it out of Field Day. */
export const SHOT_SIM: boolean = true;
