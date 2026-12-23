import { FIELD_LENGTH } from './types.ts';

/**
 * Which side of a boxy bunker is its back: the one facing your own back line, on either half and however it's
 * turned (Goldy, Dec 22). Given the box's half length and half width, returns the middle of that side in the
 * bunker's own frame. Exactly between two sides (a 45 degree turn), the wide side wins.
 */
export function backSide(x: number, rot: number, flip: boolean | undefined, hl: number, hw: number): [number, number] {
  const home = x > FIELD_LENGTH / 2 ? 1 : -1;
  const a = (rot * Math.PI) / 180;
  // How much each side's outward direction points at the back line.
  const alongX = home * Math.cos(a);
  const alongY = home * -Math.sin(a) * (flip ? -1 : 1);
  const gap = Math.abs(alongX) - Math.abs(alongY);
  const useX = Math.abs(gap) < 1e-6 ? hw >= hl : gap > 0;
  return useX ? [Math.sign(alongX) * hl, 0] : [0, Math.sign(alongY) * hw];
}
