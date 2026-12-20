/**
 * The bunker turn bubble (Goldy, Dec 20): drag the blue bubble around the picked bunker to turn it. With 45° on,
 * it clicks onto each 45° mark as it passes, like the bunkers' magnet on the lines; between marks it turns freely.
 */

/** How close (degrees) the bubble must come to a 45° mark to click onto it. */
export const MAGNET_DEG = 8;

export const normDeg = (d: number) => ((d % 360) + 360) % 360;

/**
 * The angle to use for a dragged turn: a 45° mark when close and 45° is on, else whole degrees. Extra stops (set
 * snake beams' angles, so beams line up) click the same way, 45° on or off.
 */
export function magnetTurn(rot: number, snap45: boolean, stops: number[] = []): number {
  const r = normDeg(rot);
  for (const st of stops) {
    const d = Math.abs(((r - st + 540) % 360) - 180);
    if (d <= MAGNET_DEG / 2) return normDeg(st);
  }
  if (snap45) {
    const mark = Math.round(r / 45) * 45;
    if (Math.abs(r - mark) <= MAGNET_DEG) return normDeg(mark);
  }
  return normDeg(Math.round(r));
}

/** The turn while dragging: where it started plus how far the finger went around (sign = which way the view turns). */
export function dragTurn(startRot: number, startAngle: number, angle: number, sign: 1 | -1): number {
  let d = angle - startAngle;
  d = ((d + 540) % 360) - 180;
  return startRot + sign * d;
}

/**
 * Mirror unchecked with a bunker picked (Goldy, Dec 20): its twin is deleted and the picked one stays, now on its own.
 */
export function unmirror<B extends { id: string; twinId?: string }>(bunkers: B[], id: string): B[] {
  const b = bunkers.find((x) => x.id === id);
  if (!b?.twinId) return bunkers;
  const twin = b.twinId;
  return bunkers.filter((x) => x.id !== twin).map((x) => (x.id === id ? { ...x, twinId: undefined } : x));
}
