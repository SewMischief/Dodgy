/**
 * The field's nudge (Goldy, Dec 13): up = away from you, right = to your right, one step each. Which way
 * you face is rounded to the nearest side of the field so a nudge stays square to the grid. Bird's-eye
 * looks straight down with up on screen = up the field (y getting smaller). Returns the move in field feet.
 */
export function nudgeDelta(yaw: number, birdsEye: boolean, right: number, away: number, step: number): [number, number] {
  const a = birdsEye ? 0 : Math.round(yaw / (Math.PI / 2)) * (Math.PI / 2);
  const fx = -Math.sin(a);
  const fy = -Math.cos(a);
  const rx = Math.cos(a);
  const ry = -Math.sin(a);
  const r = (v: number) => (Math.abs(v) < 1e-9 ? 0 : v);
  return [r((rx * right + fx * away) * step), r((ry * right + fy * away) * step)];
}
