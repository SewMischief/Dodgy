import { Group } from 'react-konva';
import { ShotLine } from '../components/ShotLine';
import PlayerMark from './PlayerMark';
import { Ball, RunLine, SHOT } from './RunMarks';
import { ballsAt, moveOf, poseAt, spotAfter } from './breakoutPlay';
import { iconPlan } from './iconShape';
import { teamSide } from './logic';
import { type Own, type Show, slotAt } from './ownSteps';
import { shotFrom } from './runs';
import type { TeamKey } from './types';

/** A point where players have steps of their own, `t` seconds in, for the replay. */
export default function OwnShow({ p, show, t, r, colors, ink, number, name }: { p: Own; show: Show; t: number; r: number; colors: Record<TeamKey, string>; ink: Record<TeamKey, string>; number: (k: TeamKey, id: string) => string; name?: (k: TeamKey, id: string) => string }) {
  const { b, men } = show;
  const on = men.map((_, i) => slotAt(show, i, t));
  /** They're still doing it: afterwards only where they stand is shown. */
  const busy = (i: number) => on[i].beat > 0 && on[i].sec < on[i].lasts + 0.8;
  return (
    <>
      {men.map((w, i) => {
        if (!busy(i)) return null;
        const m = moveOf(b, i, on[i].beat);
        const from = spotAfter(b, i, on[i].beat - 1);
        return (
          <Group key={'r' + i} opacity={0.5}>
            {m.path.length > 1 && <RunLine path={m.path} color={colors[w.team]} />}
            {m.shots.map((s, n) => <ShotLine key={n} points={[...shotFrom(m, s, from), s.tx, s.ty]} color={SHOT} />)}
          </Group>
        );
      })}
      {men.flatMap((_, i) => (busy(i) ? ballsAt(b, i, on[i].beat, on[i].sec).map((q, k) => <Ball key={i + ':' + k} points={q} />) : []))}
      {men.map((w, i) => {
        const [x, y] = on[i].beat ? poseAt(b, i, on[i].beat, on[i].sec) : spotAfter(b, i, 0);
        const shots = on[i].beat ? moveOf(b, i, on[i].beat).shots : [];
        const upField = teamSide(p, w.team) === 'left' ? 0 : 180;
        const aim = shots.at(-1);
        const out = show.slots[i].out;
        return (
          <PlayerMark
            key={'p' + i}
            x={x}
            y={y}
            r={r}
            plan={iconPlan(aim ? Math.atan2(aim.ty - y, aim.tx - x) : undefined, upField, undefined, shots.length > 0)}
            alive={out === undefined || t < out}
            color={colors[w.team]}
            ink={ink[w.team]}
            number={number(w.team, w.player)}
            name={name?.(w.team, w.player)}
          />
        );
      })}
    </>
  );
}
