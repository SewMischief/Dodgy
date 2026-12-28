import { Circle, Group, Line } from 'react-konva';
import PlayerIcon from './PlayerIcon';
import type { IconPlan } from './iconShape';

/** A player on Scout's field: their icon, a ring when picked or watched, an X when out, and a dot for a penalty. */
export default function PlayerMark({ x, y, r, plan, alive, color, ink, number, name, ring, watched, flagged }: {
  x: number;
  y: number;
  r: number;
  plan: IconPlan;
  alive: boolean;
  color: string;
  ink: string;
  number: string;
  /** Unset when names are hidden. */
  name?: string;
  /** The ring around a picked player. */
  ring?: string;
  watched?: boolean;
  flagged?: boolean;
}) {
  return (
    <Group x={x} y={y} opacity={alive ? 1 : 0.55}>
      {ring && (
        <>
          <Circle radius={r * 1.6} stroke={ring} strokeWidth={r * 0.8} opacity={0.25} listening={false} />
          <Circle radius={r * 1.35} stroke={ring} strokeWidth={r * 0.3} listening={false} />
        </>
      )}
      {watched && <Circle radius={r * 1.2} stroke="#facc15" strokeWidth={r * 0.28} listening={false} />}
      <PlayerIcon r={r} plan={plan} fill={alive ? color : '#777777'} ink={alive ? ink : '#111111'} number={number} name={name} />
      {!alive && (
        <>
          <Line points={[-r, -r, r, r]} stroke="#ff3b3b" strokeWidth={0.55} />
          <Line points={[-r, r, r, -r]} stroke="#ff3b3b" strokeWidth={0.55} />
        </>
      )}
      {flagged && <Circle x={r * 0.9} y={-r * 0.9} radius={r * 0.42} fill="#ffd400" stroke="#000" strokeWidth={0.15} />}
    </Group>
  );
}
