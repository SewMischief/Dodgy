/**
 * True in the public field program (Goldy, Dec 17): the same code as Dodgy, built a second way
 * (`npm run build:field`, mode "field") with only Fields switched on: build, walk, plan, and play. No events,
 * rosters, or scouting. For now it has everything Dodgy's Fields has (Goldy, Dec 22); what it leaves out gets decided
 * before the full public release. Fixed at build time, so Dodgy's own build drops every branch that checks it.
 */
export const SOLO = import.meta.env?.MODE === 'field';

/** What this app calls itself. */
export const APP_NAME = SOLO ? 'Field Day' : 'Dodgy';

/** Adding your own bunker logos: Dodgy only for now. Field Day has our set ones (Goldy, Dec 29: others may get it later). */
export const LOGO_UPLOADS = !SOLO;

// What Field Day hides, to be easy for anyone (Goldy, Jan 2): "We're literally just hiding the menu option [...] So that
// way we can add it right back in later." One switch each: `true` instead of `!SOLO` brings it back. What someone saved
// with it before stays on their device. Dodgy has them all.

/** New field's Lanes only: a field with no bunkers. */
export const LANES_ONLY = !SOLO;
/** App settings' Library page. Without it, every bunker is its standard size. */
export const LIBRARY_PAGE = !SOLO;
/** Opps on the field, with their fog and beams. */
export const OPPS = !SOLO;
/** Weather: the sun, its shadows, and a match's wind. */
export const WEATHER = !SOLO;
/** Shot Dynamics: the shooter's height, and the paint. */
export const SHOT_DYNAMICS = !SOLO;
/** Shot sim: one shot and its spread. */
export const SHOT_SIM = !SOLO;
/** Shoot, on a picked lane or breakout: you shoot it as the player standing there. */
export const SHOOT = !SOLO;
/** The height sliders on a picked lane or bounce. */
export const LANE_HEIGHTS = !SOLO;
/** Profile's two shadow switches. */
export const SHADOW_SWITCHES = !SOLO;
/** Save or send's Send the layers only, and Add layers from a file. */
export const SEND_LAYERS = !SOLO;

/** Walk opens standing on the field in 3D, not on the flat one (Goldy, Jan 2). */
export const WALK_3D = SOLO;
/** What a slide is called: in Field Day it's a picture, as in Save or send's Take a picture (Goldy, Jan 2). */
export const SLIDE = SOLO ? 'Picture' : 'Slide';
