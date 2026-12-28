import { Group } from 'react-konva';
import PlayerMark from './PlayerMark';
import { LookLine, RunLine, WayMark } from './RunMarks';
import { looking, moveOf, poseAt, spotAfter, stepAt } from './breakoutPlay';
import { iconPlan } from './iconShape';
import { teamSide } from './logic';
import { type Own, type Show, facing, marked, slotAt } from './ownSteps';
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
        const st = stepAt(b, i, on[i].beat);
        return (
          <Group key={'r' + i} opacity={0.5}>
            {m.path.length > 1 && <RunLine path={m.path} color={colors[w.team]} />}
            {/* An aim from an older Dodgy's copy, combined into this one. */}
            {looking(st) && <LookLine from={[st.x, st.y]} to={[st.tx, st.ty]} />}
          </Group>
        );
      })}
      {men.flatMap((w, i) => {
        if (!busy(i)) return [];
        const from = spotAfter(b, i, on[i].beat - 1);
        const m = marked(moveOf(b, i, on[i].beat), from, facing(p, w), r * 2.7);
        return m.shots.map((s, k) => <WayMark key={i + ':' + k} from={shotFrom(m, s, from)} to={[s.tx, s.ty]} still={s.still} />);
      })}
      {men.map((w, i) => {
        const [x, y] = on[i].beat ? poseAt(b, i, on[i].beat, show.slots[i].short ? Math.min(on[i].sec, on[i].lasts / 2) : on[i].sec) : spotAfter(b, i, 0);
        const upField = teamSide(p, w.team) === 'left' ? 0 : 180;
        const out = show.slots[i].out;
        return (
          <PlayerMark
            key={'p' + i}
            x={x}
            y={y}
            r={r}
            plan={iconPlan(undefined, upField)}
            alive={out === undefined || t < out}
            color={colors[w.team]}
            ink={ink[w.team]}
            number={number(w.team, w.player)}
            name={name && name(w.team, w.player) + (show.slots[i].short && out !== undefined && t >= out ? ' ?' : '')}
          />
        );
      })}
    </>
  );
}
