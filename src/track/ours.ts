// Our saved breakouts on a layout, for Plan and for what goes to the team. Other teams' are scouting, and the one drawn in
// Plan is part of the layout.
import { breakoutTeam, isUprising } from './logic';
import { isPlanBreakout, loadBreakouts } from './store';
import type { Breakout } from './types';

/** Ones with no team are ours, and so are ours saved from a match, which carry the team's name. */
export const isOurs = (b: Breakout) => !isPlanBreakout(b) && isUprising(breakoutTeam(b));
export const loadOurs = async (layoutId: string) => (await loadBreakouts(layoutId)).filter(isOurs);
