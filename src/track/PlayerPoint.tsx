import { Line } from 'react-konva';

/**
 * The point on a player's circle that shows which way they face (Goldy, Dec 12). A known direction
 * (their last aim) gets a sharp point; an unknown one gets a rounded point looking straight up field.
 */
export default function PlayerPoint({ r, deg, sharp, fill, stroke, strokeWidth }: { r: number; deg: number; sharp: boolean; fill: string; stroke: string; strokeWidth: number }) {
  const bx = r * 0.64;
  const by = r * 0.77;
  return (
    <Line
      points={sharp ? [bx, -by, r * 1.85, 0, bx, by] : [bx, -by, r * 1.45, 0, bx, by]}
      closed
      tension={sharp ? 0 : 0.45}
      rotation={deg}
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
      lineJoin={sharp ? 'miter' : 'round'}
      listening={false}
    />
  );
}

/** Which way a player faces, in degrees (0 = toward the right end of the field). */
export function facingDeg(face: number | undefined, side: 'left' | 'right'): { deg: number; sharp: boolean } {
  if (face !== undefined) return { deg: (face * 180) / Math.PI, sharp: true };
  return { deg: side === 'left' ? 0 : 180, sharp: false };
}
