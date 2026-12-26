// The World Cup 2026 broadcast matches were played on Sunday, Nov 15, 2026 (wild card, then quarterfinals). They used
// to carry the time Dodgy first opened on the device, so they showed under "Today" in a random order (V4, Dec 25).
import type { Match } from './types.ts';

/** In the order they were played, as far as known: the rounds, then the wild card's sets. */
export const WC26_BROADCAST = ['wc26-bc-dyn-hur', 'wc26-bc-xf-jc', 'wc26-bc-heat-am', 'wc26-bc-sd-ala', 'wc26-qf-leg-dyn', 'wc26-qf-xf-rw', 'wc26-qf-dmg-heat', 'wc26-qf-imp-sd'];

/** The match with the day it was played. The time isn't known, so `dayOnly` keeps screens from showing one. */
export function withPlayedDay(m: Match): Match {
  const i = WC26_BROADCAST.indexOf(m.id);
  if (i < 0 || m.dayOnly) return m;
  return { ...m, createdAt: new Date(2026, 10, 15, 12, i).getTime(), dayOnly: true };
}
