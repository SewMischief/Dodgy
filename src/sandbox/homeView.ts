import { FIELD_LENGTH, FIELD_WIDTH } from '../lib/types.ts';

/**
 * Home's field picture (Goldy, Dec 18): as big as the screen allows, but always the whole field with its boundary
 * line ("I need to see the start bunkers", "Gotta show the boundary line"). The field plus 2 ft all round, in feet;
 * the grass and grid run on past it to the screen's edges.
 */
export const HOME_MARGIN = 2;
export const HOME_VIEW: [number, number, number, number] = [-HOME_MARGIN, -HOME_MARGIN, FIELD_LENGTH + 2 * HOME_MARGIN, FIELD_WIDTH + 2 * HOME_MARGIN];
