/**
 * True in the public field program (Goldy, Dec 17): the same code as Dodgy, built a second way
 * (`npm run build:field`, mode "field") with only Fields switched on: build, walk, plan, and play. No events,
 * rosters, or scouting. For now it has everything Dodgy's Fields has (Goldy, Dec 22); what it leaves out gets decided
 * before the full public release. Fixed at build time, so Dodgy's own build drops every branch that checks it.
 */
export const SOLO = import.meta.env.MODE === 'field';

/** What this app calls itself. */
export const APP_NAME = SOLO ? 'Field Day' : 'Dodgy';

/** The shot simulator is in Dodgy and Field Day alike "for now" (Goldy, Dec 22). `!SOLO` here takes it out of Field Day. */
export const SHOT_SIM: boolean = true;

/** Adding your own bunker logos: Dodgy only for now. Field Day has our set ones (Goldy, Dec 29: others may get it later). */
export const LOGO_UPLOADS = !SOLO;
