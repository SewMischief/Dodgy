import type { Tournament } from '../track/types';

/** Pro only for now: no division, or one that says Pro and isn't WNXL, Semi-Pro, or a numbered division. */
export const isPro = (t: Tournament) => !t.division || (/pro/i.test(t.division) && !/wnxl|semi|d\d|div/i.test(t.division));
