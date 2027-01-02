import type { Settings } from '../lib/types';
import { SHADOW_SWITCHES, SHOT_DYNAMICS, WEATHER } from '../lib/solo.ts';

/**
 * The settings the field is drawn with. What someone set in a menu Field Day hides now (solo.ts) goes back to normal, as
 * nothing on screen could change it. It stays saved, for when that menu is back.
 */
export const shownSettings = (s: Settings): Settings => ({
  ...s,
  ...(!WEATHER && { sun: undefined, sunShadows2d: false }),
  ...(!SHADOW_SWITCHES && { shadows: false, sunShadows2d: false }),
  ...(!SHOT_DYNAMICS && { shot: undefined }),
});
