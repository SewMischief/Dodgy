// How a shot looks on a 2D field, in Plan and in Breakouts: a solid line with a light oval for each ball in the air.
import { Arrow, Ellipse } from 'react-konva';
import { OVAL_HALF, ballColor, ballsOn } from '../physics/stream';

/** The balls on a drawn line (x, y pairs), inside its edges. `head`: the arrow head's length. */
export function Balls({ points, color, width, head, paint, slow }: { points: number[]; color: string; width: number; head: number; paint?: number; /** Where the line goes dotted (0-1). */ slow?: number }) {
  const path: number[][] = [];
  for (let i = 0; i < points.length; i += 2) path.push([points[i], points[i + 1]]);
  return (
    <>
      {ballsOn(path, paint, head * 0.6, slow).map(({ at, dir }, i) => (
        <Ellipse key={i} x={at[0]} y={at[1]} rotation={(Math.atan2(dir[1], dir[0]) * 180) / Math.PI} radiusX={OVAL_HALF} radiusY={width * 0.32} fill={ballColor(color)} listening={false} perfectDrawEnabled={false} />
      ))}
    </>
  );
}

/** A whole shot from [x, y] to [x, y], as Breakouts draws it. */
export function ShotLine({ points, color }: { points: number[]; color: string }) {
  return (
    <>
      <Arrow points={points} stroke={color} fill={color} strokeWidth={1.1} pointerLength={3} pointerWidth={3.2} lineCap="round" />
      <Balls points={points} color={color} width={1.1} head={3} />
    </>
  );
}
