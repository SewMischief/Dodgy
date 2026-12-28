import { uiFont } from '../lib/font';
import { WatchAt } from './BroadcastFields';
import PointNotes from './PointNotes';
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import type Konva from 'konva';
import { Arrow, Group, Line } from 'react-konva';
import type { BunkerType, Layout } from '../lib/types';
import FieldView, { useFit } from './FieldView';
import type { Match, TeamKey, Tournament } from './types';
import { PHASES } from './types';
import { TEAM_COLOR_HC, beatList, pkey, sortEvents, stateAt, teamSide, type PlayerState } from './logic';
import PlayerIcon from './PlayerIcon';
import { useTeamColors } from './useTeamColors';
import { iconName, iconPlan } from './iconShape';
import { Ic } from '../lib/lineIcons';
import OwnShow from './OwnShow';
import { isOwn, showOf } from './ownSteps';
import { fmtSecs } from './watch';

// A simple replay: players glide between the spots that were logged, beat by beat. A point where each player has steps
// of their own plays in seconds instead, by when each step was tapped, and says so where the order isn't known.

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
  /** Show the name pills under the player icons. */
  names?: boolean;
  /** The point to open on. */
  first?: number;
}

const Replay = forwardRef<Konva.Stage | null, Props>(function Replay({ match, tour, layout, library, colors: base, names = true, first }, stageRef) {
  const teamOf = (key: TeamKey) => tour?.teams.find((x) => x.id === (key === 'A' ? match.teamA : match.teamB));
  const teamName0 = (key: TeamKey) => teamOf(key)?.name;
  // Team colors from each team's page; high contrast keeps its own pair.
  const { colors, ink } = useTeamColors(base, teamOf('A'), teamOf('B'), base === TEAM_COLOR_HC);
  const localStage = useRef<Konva.Stage>(null);
  useImperativeHandle(stageRef, () => localStage.current as Konva.Stage, []);
  const [gif, setGif] = useState<number | null>(null);
  const done = match.points.map((p, i) => ({ p, i })).filter((x) => x.p.started);
  const [pi, setPi] = useState(first ?? (done.length ? done[0].i : 0));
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

  const show = useMemo(() => (isOwn(p) ? showOf(p) : null), [p]);
  const disputed = Object.keys(p?.open ?? {}).length;
  /** How far `t` goes: seconds, or moments in an older point. */
  const len = show ? show.total : steps.length;
  // A second of a live point is a second, so that one needs fast speeds, not slow ones.
  const speeds = show?.timed ? [1, 2, 4] : [0.5, 1, 2];
  const pace = speeds.includes(speed) ? speed : 1;
  const unsure = !!show?.unsure.some(([a, z]) => t >= a && t <= z);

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
        const nv = v + dt * pace * (show ? 1 : 0.8);
        if (nv >= len) {
          setPlaying(false);
          return len;
        }
        return nv;
      });
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [playing, pace, len, show]);

  /** Step through the point frame by frame and save it as an animated GIF. */
  const makeGif = async () => {
    const stage = localStage.current;
    if (!stage || !len) return;
    setPlaying(false);
    setGif(0);
    const { GIFEncoder, quantize, applyPalette } = await import('gifenc');
    const enc = GIFEncoder();
    const perBeat = 8;
    // A long point is sped up to fit, so the picture stays small enough to send.
    const total = show ? Math.min(96, Math.ceil(len * perBeat)) : len * perBeat;
    const shownAt = (f: number) => (f / total) * len;
    const pad = 3 * fit.scale;
    const box = { x: Math.max(0, fit.ox - pad), y: Math.max(0, fit.oy - pad), width: Math.min(fit.w, 150 * fit.scale + pad * 2), height: Math.min(fit.h, 120 * fit.scale + pad * 2) };
    const pixelRatio = Math.min(2, 640 / box.width);
    const frame = () => new Promise<void>((res) => requestAnimationFrame(() => requestAnimationFrame(() => res())));
    for (let f = 0; f <= total; f++) {
      setT(shownAt(f));
      await frame();
      const c = stage.toCanvas({ ...box, pixelRatio });
      const ctx = c.getContext('2d')!;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const st = steps[Math.min(steps.length - 1, Math.floor(f / perBeat))];
      const label = `${teamName('A')} v ${teamName('B')} · Point ${pi + 1} · ${show ? whereOwn(shownAt(f)) : `${PHASES[st.phase]}, moment ${st.beat}`}`;
      ctx.font = `bold ${Math.round(c.width / 40)}px ${uiFont()}`;
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillRect(8, 8, tw + 20, c.width / 40 + 14);
      ctx.fillStyle = '#ffffff';
      ctx.textBaseline = 'top';
      ctx.fillText(label, 18, 15);
      const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);
      const palette = quantize(data, 128);
      const index = applyPalette(data, palette);
      const end = f === total || (!show && f % perBeat === 0);
      enc.writeFrame(index, width, height, { palette, delay: f === total ? 2000 : end ? 300 : 90 });
      if (f % 4 === 0) setGif(Math.round((f / total) * 100));
    }
    enc.finish();
    const bytes = enc.bytes();
    const name = `${(teamName('A') + '-v-' + teamName('B')).replace(/[^\w-]+/g, '-')}-point-${pi + 1}.gif`;
    const file = new File([bytes.slice().buffer as ArrayBuffer], name, { type: 'image/gif' });
    setGif(null);
    const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
    if (nav.canShare && nav.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: name });
        return;
      } catch {
        /* fall back to download */
      }
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  /** Where a replay in seconds is, and whether what's on screen has a known order. */
  const whereOwn = (at: number) => [show!.timed ? fmtSecs(at) : 'From video, no times', show!.unsure.some(([a, z]) => at >= a && at <= z) && 'order not known'].filter(Boolean).join(' · ');
  /** When each thing in it starts, to step through. */
  const marks = show ? [...new Set([0, ...show.slots.flatMap((s) => [...s.steps.map((x) => x.from), ...(s.out === undefined ? [] : [s.out])]), len])].sort((a, z) => a - z) : [];

  if (!p) return <p className="muted pad">No points logged in this match yet.</p>;

  const k = Math.min(steps.length - 1, Math.floor(t));
  const frac = steps.length ? Math.min(1, (t - k) / 0.7) : 0;
  const step = steps[Math.max(0, k)];
  const from = frames[Math.max(0, k)];
  const to = frames[Math.max(0, k) + 1] ?? from;
  const evs = step ? sortEvents(p.events).filter((e) => e.phase === step.phase && e.beat === step.beat) : [];
  const teamName = (key: TeamKey) => teamName0(key) ?? key;
  const playerOf = (key: TeamKey, id: string) => tour?.teams.find((x) => x.id === (key === 'A' ? match.teamA : match.teamB))?.players.find((x) => x.id === id);
  const num = (key: TeamKey, id: string) => {
    const pl = playerOf(key, id);
    return pl?.number || pl?.name.slice(0, 2) || '?';
  };
  const short = (key: TeamKey, id: string) => {
    const pl = playerOf(key, id);
    return pl ? iconName(pl.name, pl.display) : '';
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
            if (t >= len) setT(0);
            setPlaying(!playing);
          }}
        >
          {playing ? <><Ic n="pause" /> Pause</> : <><Ic n="play" /> Play</>}
        </button>
        <button className="btn" onClick={() => { setPlaying(false); setT(show ? marks.filter((m) => m < t - 0.01).at(-1) ?? 0 : Math.max(0, Math.ceil(t) - 1)); }}><Ic n="prev" /> {show ? 'Step' : 'Moment'}</button>
        <button className="btn" onClick={() => { setPlaying(false); setT(show ? marks.find((m) => m > t + 0.01) ?? len : Math.min(len, Math.floor(t) + 1)); }}>{show ? 'Step' : 'Moment'} <Ic n="play" /></button>
        {speeds.map((s) => (
          <button key={s} className={'btn seg small-btn' + (pace === s ? ' on' : '')} onClick={() => setSpeed(s)}>
            {s}×
          </button>
        ))}
        <span className="muted">{show ? whereOwn(t) : step ? `${PHASES[step.phase]}, moment ${step.beat}` : ''}</span>
        <WatchAt video={match.video} stream={p?.stream} />
        <span className="spacer" />
        <button className="btn" disabled={gif !== null} onClick={() => void makeGif()}>
          {gif !== null ? `Making GIF ${gif}%` : 'Save as GIF'}
        </button>
      </div>
      <PointNotes matchId={match.id} pointId={p?.id} />
      <input className="scrub" type="range" min={0} max={len} step={0.01} value={t} onChange={(e) => { setPlaying(false); setT(Number(e.target.value)); }} />
      {show && (p.from || !show.timed) && (
        <p className="muted small">{p.from ? 'From more than one scout’s log. The order between them isn’t known.' : 'Each player’s own steps are in order. The order between players isn’t known.'}</p>
      )}
      {disputed > 0 && <p className="muted small">Scouts disagree about {disputed} player{disputed > 1 ? 's' : ''} here, so part is left out. Settle it in the combined game.</p>}
      <div className="replay-field" ref={wrapRef}>
        <FieldView ref={localStage} fit={fit} layout={layout} library={library}>
          {show && isOwn(p) ? <OwnShow p={p} show={show} t={t} r={iconR} colors={colors} ink={ink} number={num} name={names ? short : undefined} /> : <>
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
            const shoot = !!mv?.shooting || s.aims.length > 0;
            const upField = teamSide(p, s.team) === 'left' ? 0 : 180;
            const plan = iconPlan(s.face ?? (shoot ? (upField * Math.PI) / 180 : undefined), upField, s.split, shoot);
            return (
              <Group key={key} x={x} y={y} opacity={alive ? 1 : 0.5}>
                <PlayerIcon r={iconR} plan={plan} fill={alive ? colors[s.team] : '#777777'} ink={alive ? ink[s.team] : '#111111'} number={num(s.team, s.player)} name={names ? short(s.team, s.player) : undefined} />
                {!alive && (
                  <>
                    <Line points={[-iconR, -iconR, iconR, iconR]} stroke="#ff3b3b" strokeWidth={0.5} />
                    <Line points={[-iconR, iconR, iconR, -iconR]} stroke="#ff3b3b" strokeWidth={0.5} />
                  </>
                )}
              </Group>
            );
          })}
          </>}
        </FieldView>
        {unsure && <span className="bk-guess">Order not known</span>}
      </div>
    </div>
  );
});

export default Replay;
