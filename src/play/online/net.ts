// What the game has on the two-phone test page, and nowhere else: the link to the other phone, and the match on it.
import type { Link } from './link.ts';
import type { Match } from './match.ts';

export interface Net {
  link: Link;
  match: Match;
  /** Where you start. The other phone's player starts at the same spot, from the other end. */
  spot: [number, number];
  /** How many points win. */
  to: number;
  /** How many pictures this phone drew in the last second. The game says. */
  pics: number;
  /** The game is up, and can be played. */
  ready(): void;
}
