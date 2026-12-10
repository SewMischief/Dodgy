import { forwardRef, useEffect, useMemo, useRef, useState } from 'react';
import type Konva from 'konva';
import { Arrow, Circle, Group, Line } from 'react-konva';
import type { BunkerType, Layout } from '../lib/types';
import FieldView, { Label, useFit } from './FieldView';
import type { Match, TeamKey, Tournament } from './types';
import { PHASES } from './types';
import { beatList, pkey, sortEvents, stateAt, type PlayerState } from './logic';

// A simple replay: players glide between the spots that were logged, beat by beat.

function along(path: number[], f: number): [number, number] {
  let L = 0;
  const seg: number[] = [];
  for (let i = 2; i < path.length; i += 2) {
    const d = Math.hypot(path[i] - path[i - 2], path[i + 1] - path[i - 1]);
    seg.push(d);
    L += d;
  }
  if (!L) return [path[path.length - 2], path[path.length - 1]];
  let want = L * f;
  for (let i = 0; i < seg.length; i++) {
    if (want <= seg[i]) {
      const k = seg[i] ? want / seg[i] : 0;
      return [path[i * 2] + (path[i * 2 + 2] - path[i * 2]) * k, path[i * 2 + 1] + (path[i * 2 + 3] - path[i * 2 + 1]) * k];
    }
    want -= seg[i];
  }
  return [path[path.length - 2], path[path.length - 1]];
}

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

interface Props {
  match: Match;
  tour?: Tournament;
  layout?: Layout | null;
  library: BunkerType[];
  colors: Record<TeamKey, string>;
}

const Replay = forwardRef<Konva.Stage, Props>(function Replay({ match, tour, layout, library, colors }, stageRef) {
  const done = match.points.map((p, i) => ({ p, i })).filter((x) => x.p.started);
  const [pi, setPi] = useState(done.length ? done[0].i : 0);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [wrapRef, fit] = useFit();
  const raf = useRef(0);
  const p = match.points[pi];
  const steps = useMemo(() => (p ? beatList(p) : []), [p]);
  const frames = useMemo(() => {
    if (!p) return [] as Map<string, PlayerState>[];
    return [stateAt(p, 0, 0), ...steps.map((s) => stateAt(p, s.phase, s.beat))];
  }, [p, steps]);

  useEffect(() => {
    setT(0);
    setPlaying(false);
  }, [pi]);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setT((v) => {
        const nv = v + dt * speed * 0.8;
        if (nv >= steps.length) {
          setPlaying(false);
          return steps.length;
        }
        return nv;
      });
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [playing, speed, steps.length]);

  if (!p) return <p className="muted pad">No points logged in this match yet.</p>;

  const k = Math.min(steps.length - 1, Math.floor(t));
  const frac = steps.length ? Math.min(1, (t - k) / 0.7) : 0;
  const step = steps[Math.max(0, k)];
  const from = frames[Math.max(0, k)];
  const to = frames[Math.max(0, k) + 1] ?? from;
  const evs = step ? sortEvents(p.events).filter((e) => e.phase === step.phase && e.beat === step.beat) : [];
  const teamName = (key: TeamKey) => tour?.teams.find((x) => x.id === (key === 'A' ? match.teamA : match.teamB))?.name ?? key;
  const num = (key: TeamKey, id: string) => {
    const pl = tour?.teams.find((x) => x.id === (key === 'A' ? match.teamA : match.teamB))?.players.find((x) => x.id === id);
    return pl?.number || pl?.name.slice(0, 2) || '?';
  };
  const iconR = Math.max(2, 14 / fit.scale);

  return (
    <div className="replay">
      <div className="row gap wrap replay-ctl">
        <select className="text-input slim" value={pi} onChange={(e) => setPi(Number(e.target.value))}>
          {done.map(({ p: pt, i }) => (
            <option key={pt.id} value={i}>
              Point {i + 1}
              {pt.winner ? (pt.winner === 'none' ? ' · no point' : ` · to ${teamName(pt.winner)}`) : ''}
            </option>
          ))}
        </select>
        <button
          className="btn primary"
          onClick={() => {
            if (t >= steps.length) setT(0);
            setPlaying(!playing);
          }}
        >
          {playing ? '❚❚ Pause' : '▶ Play'}
        </button>
        <button className="btn" onClick={() => { setPlaying(false); setT(Math.max(0, Math.ceil(t) - 1)); }}>◀ Beat</button>
        <button className="btn" onClick={() => { setPlaying(false); setT(Math.min(steps.length, Math.floor(t) + 1)); }}>Beat ▶</button>
        {[0.5, 1, 2].map((s) => (
          <button key={s} className={'btn seg small-btn' + (speed === s ? ' on' : '')} onClick={() => setSpeed(s)}>
            {s}×
          </button>
        ))}
        <span className="muted">{step ? `${PHASES[step.phase]}, beat ${step.beat}` : ''}</span>
      </div>
      <input className="scrub" type="range" min={0} max={steps.length} step={0.01} value={t} onChange={(e) => { setPlaying(false); setT(Number(e.target.value)); }} />
      <div className="replay-field" ref={wrapRef}>
        <FieldView ref={stageRef} fit={fit} layout={layout} library={library}>
          {evs
            .filter((e) => e.kind === 'aim')
            .map((e) => (
              <Arrow key={e.id} points={[e.x, e.y, e.tx ?? e.x, e.ty ?? e.y]} stroke={colors[e.team]} fill={colors[e.team]} strokeWidth={0.4} pointerLength={1.6} pointerWidth={1.6} dash={[1.2, 0.6]} opacity={Math.min(1, frac * 2)} />
            ))}
          {[...to.values()].map((s) => {
            const key = pkey(s.team, s.player);
            const a = from.get(key) ?? s;
            const mv = evs.find((e) => e.kind === 'move' && e.team === s.team && e.player === s.player);
            const f = ease(frac);
            const [x, y] = mv?.path && mv.path.length >= 4 ? along(mv.path, f) : [a.x + (s.x - a.x) * f, a.y + (s.y - a.y) * f];
            const goingOut = a.alive && !s.alive;
            const alive = goingOut ? frac < 0.85 : s.alive;
            return (
              <Group key={key} x={x} y={y} opacity={alive ? 1 : 0.5}>
                {mv?.shooting && <Circle radius={iconR * 1.4} stroke="#fff" strokeWidth={0.3} dash={[0.4, 0.4]} />}
                <Circle radius={iconR} fill={alive ? colors[s.team] : '#777'} stroke="#000" strokeWidth={0.3} />
                <Label text={num(s.team, s.player)} size={iconR} color="#05121c" bold w={iconR * 4} />
                {!alive && (
                  <>
                    <Line points={[-iconR, -iconR, iconR, iconR]} stroke="#ff3b3b" strokeWidth={0.5} />
                    <Line points={[-iconR, iconR, iconR, -iconR]} stroke="#ff3b3b" strokeWidth={0.5} />
                  </>
                )}
              </Group>
            );
          })}
        </FieldView>
      </div>
    </div>
  );
});

export default Replay;
