// The green "lined up" marks (Goldy, Dec 12; carried into 3D Dec 15): a soft glow under every bunker corner that
// sits exactly on a grid crossing, and a thin faded line under a straight side that lies on a grid line. A side
// lights up only when neither of its corners is on a crossing. Pure, so 2D and 3D draw the same marks.

export type Spot = [number, number];
export type Edge = [number, number, number, number];

export function linedUp<B>(bunkers: B[], crossings: (b: B) => Spot[], edges: (b: B) => Edge[]): { spots: Spot[]; edges: Edge[] } {
  const spots = new Map<string, Spot>();
  const lines = new Map<string, Edge>();
  for (const b of bunkers) {
    for (const p of crossings(b)) spots.set(p.join(','), p);
    for (const e of edges(b)) lines.set(e.join(','), e);
  }
  const near = (x: number, y: number) => [...spots.values()].some(([sx, sy]) => Math.hypot(sx - x, sy - y) < 0.1);
  for (const [k, [x1, y1, x2, y2]] of lines) if (near(x1, y1) || near(x2, y2)) lines.delete(k);
  return { spots: [...spots.values()], edges: [...lines.values()] };
}

/** Opacity along an edge line, 0 to 1 from one end to the other: full in the middle, fading over the outer quarter. */
export const edgeFade = (t: number) => Math.max(0, Math.min(1, Math.min(t, 1 - t) / 0.25));
