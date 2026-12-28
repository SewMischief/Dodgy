import { useEffect, useMemo, useRef, useState } from 'react';
import PageHead, { PageUp } from '../components/PageHead';
import { DM_ICON, useDodgyItems } from '../components/DodgyMenu';
import { Arrow, Circle, Group, Line } from 'react-konva';
import { ShotLine } from '../components/ShotLine';
import type { BunkerType, Layout } from '../lib/types';
import { FIELD_LENGTH, FIELD_WIDTH } from '../lib/types';
import { loadLayout } from '../lib/store';
import { TextPrompt } from '../components/Sheet';
import FieldView, { Label, useFit } from './FieldView';
import { isPlanBreakout, loadBreakouts, saveBreakouts } from './store';
import { type Played, type Step, acrossFrom, along, asOneRun, ballsAt, momentLengths, poseAt, spotAfter } from './breakoutPlay';
import { UndoIcon } from '../components/UndoIcon';
import { useNotesTeam } from '../notes/box';
import './track.css';

// A breakout from the left end: each of the 5 slots gets moves moment by moment, and Play runs them as an animation.
// The one drawn in Plan only plays here.

export default function BreakoutEditor({ layoutId, id, library, onBack }: { layoutId: string; id: string; library: BunkerType[]; onBack: () => void }) {
  const [layout, setLayout] = useState<Layout | null>(null);
  const [b, setB] = useState<Played | null>(null);
  const [beat, setBeat] = useState(1);
  const [slot, setSlot] = useState(0);
  const [past, setPast] = useState<Played[]>([]);
  const [renaming, setRenaming] = useState<null | 'name' | number>(null);
  const [live, setLive] = useState<null | { slot: number; aim: boolean; pts: number[] }>(null);
  const [wrapRef, fit, wrapEl] = useFit(document.documentElement.matches('.phone:not(.tablet)'));
  // Playing back: which moment and how many seconds into it. Null = editing.
  const [play, setPlay] = useState<null | { beat: number; sec: number }>(null);
  const playRef = useRef(play);
  playRef.current = play;
  const [running, setRunning] = useState(false);
  const [slow, setSlow] = useState(false);
  const [still, setStill] = useState(false);
  const [aiming, setAiming] = useState(false);
  /** Shoot is held down, and whether a drag used it (else it was a tap: pick a target). */
  const [holding, setHolding] = useState(false);
  const shoot = useRef({ on: false, used: false });
  /** The picked player's move while a start, end, or target handle is dragged. */
  const [tweak, setTweak] = useState<Step | null>(null);
  const grip = useRef<null | { id: number; on: number | 'target' }>(null);
  const g = useRef<null | { id: number; slot: number; aim: boolean; pts: number[]; sx: number; sy: number; moved: boolean; hold?: number; /** Where Shoot went down and up during the drag: x, y, x, y… */ shots: number[] }>(null);

  useEffect(() => {
    void loadLayout(layoutId).then((l) => setLayout(l ?? null));
    void loadBreakouts(layoutId).then((all) => {
      const it = all.find((x) => x.id === id);
      setB(it ? (isPlanBreakout(it) ? asOneRun(it) : it) : null);
    });
  }, [layoutId, id]);

  const lens = useMemo(() => (b ? momentLengths(b) : [1]), [b]);
  useEffect(() => {
    // Draws only while it plays, and stops itself at the end.
    if (!running) return;
    let { beat: k, sec } = playRef.current ?? { beat: 1, sec: 0 };
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      sec += Math.max(0, Math.min(0.1, (now - last) / 1000)) * (slow ? 0.5 : 1);
      last = now;
      while (k < lens.length && sec >= lens[k - 1]) sec -= lens[k++ - 1];
      const end = sec >= lens[k - 1];
      if (end) sec = lens[k - 1];
      setPlay({ beat: k, sec });
      if (end) setRunning(false);
      else frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [running, slow, lens]);

  const save = (next: Played) => {
    if (b) setPast((p) => [...p.slice(-50), b]);
    const n = { ...next, updatedAt: Date.now() };
    setB(n);
    void loadBreakouts(layoutId).then((all) => saveBreakouts(layoutId, all.map((x) => (x.id === n.id ? n : x))));
  };

  useNotesTeam(b?.team);
  useDodgyItems(b && !isPlanBreakout(b) ? [{ key: 'name', label: 'Rename', icon: DM_ICON.edit, onClick: () => setRenaming('name'), page: true }] : null);
  if (!b) return <div className="loading">Loading breakout…</div>;

  // Plan's own breakout is changed in Plan; here it only plays.
  const fixed = isPlanBreakout(b);
  const maxBeat = Math.max(1, beat, ...b.slots.flatMap((s) => s.steps.map((st) => st.beat)));
  const posAt = (si: number, upTo: number, inclusive = true) => spotAfter(b, si, inclusive ? upTo : upTo - 1);
  const toField = (cx: number, cy: number): [number, number] => {
    const r = wrapEl.current!.getBoundingClientRect();
    if (fit.turn) return [Math.max(0, Math.min(FIELD_LENGTH, (fit.oy - (cy - r.top)) / fit.scale)), Math.max(0, Math.min(FIELD_WIDTH, (cx - r.left - fit.ox) / fit.scale))];
    return [Math.max(0, Math.min(FIELD_LENGTH, (cx - r.left - fit.ox) / fit.scale)), Math.max(0, Math.min(FIELD_WIDTH, (cy - r.top - fit.oy) / fit.scale))];
  };
  const iconR = Math.max(2.1, 13 / fit.scale);
  const hitR = Math.max(3.6, 28 / fit.scale);

  const setStep = (si: number, patch: Partial<Step> & { x: number; y: number }) => {
    const slots = b.slots.map((s, i) => {
      if (i !== si) return s;
      const has = s.steps.find((st) => st.beat === beat);
      const steps = has ? s.steps.map((st) => (st.beat === beat ? { ...st, ...patch } : st)) : [...s.steps, { beat, ...patch }];
      return { ...s, steps };
    });
    save({ ...b, slots });
  };

  const stop = () => {
    if (play) setBeat(play.beat);
    setPlay(null);
    setRunning(false);
  };

  const cur = b.slots[slot];
  const here = cur.steps.find((st) => st.beat === beat);
  /** The part of the run made with Shoot held, as parts of the run from its start to `end`. */
  const burstOf = (si: number, shots: number[], end: [number, number]) => {
    const start = posAt(si, beat, false);
    const out: number[] = [];
    for (let i = 0; i < shots.length; i += 4) {
      const from = along([shots[i], shots[i + 1]], start, end);
      const to = shots.length > i + 2 ? along([shots[i + 2], shots[i + 3]], start, end) : 1;
      if (Math.abs(to - from) > 0.02) out.push(Math.min(from, to), Math.max(from, to));
    }
    return out;
  };
  const shootDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    shoot.current = { on: true, used: !!g.current };
    if (g.current) {
      // Shoot means this drag is a run, even if the finger rested first.
      window.clearTimeout(g.current.hold);
      g.current.aim = false;
      g.current.shots.push(...g.current.pts.slice(-2));
    }
    setHolding(true);
  };
  const shootUp = (e: React.PointerEvent) => {
    if (!shoot.current.on) return;
    if (g.current && shoot.current.used) g.current.shots.push(...g.current.pts.slice(-2));
    if (!shoot.current.used && e.type === 'pointerup') setAiming(!aiming);
    shoot.current = { on: false, used: false };
    setHolding(false);
  };
  /** The handles of the picked player's shooting: beside the route at each start and end, and on the target. */
  const handles = (st: Step | undefined): Array<{ at: [number, number]; on: [number, number]; id: number | 'target' }> => {
    if (!st?.burst || st.tx === undefined) return [];
    const [x0, y0] = posAt(slot, beat, false);
    const [dx, dy] = [st.x - x0, st.y - y0];
    const d = Math.hypot(dx, dy) || 1;
    const off = 24 / fit.scale;
    return [
      ...st.burst.map((f, id) => {
        const on: [number, number] = [x0 + dx * f, y0 + dy * f];
        return { on, at: [on[0] + (dy / d) * off, on[1] - (dx / d) * off] as [number, number], id };
      }),
      { on: [st.tx, st.ty ?? st.y], at: [st.tx, st.ty ?? st.y], id: 'target' as const },
    ];
  };

  const down = (e: React.PointerEvent) => {
    if (g.current || grip.current) return;
    const [x, y] = toField(e.clientX, e.clientY);
    if (play) return stop();
    if (still) return setStill(false);
    if (fixed) return;
    if (aiming) {
      const [px, py] = posAt(slot, beat);
      setStep(slot, { x: px, y: py, tx: x, ty: y, fire: true });
      setAiming(false);
      return;
    }
    const near = handles(here)
      .map((h) => ({ id: h.id, d: Math.hypot(h.at[0] - x, h.at[1] - y) }))
      .sort((p, q) => p.d - q.d)[0];
    if (near && near.d < 20 / fit.scale && b.slots.every((_, i) => near.d < Math.hypot(posAt(i, beat)[0] - x, posAt(i, beat)[1] - y))) {
      (e.target as Element).setPointerCapture?.(e.pointerId);
      grip.current = { id: e.pointerId, on: near.id };
      setTweak(here!);
      return;
    }
    let best = -1;
    let bd = hitR;
    b.slots.forEach((_, i) => {
      const [px, py] = posAt(i, beat);
      const d = Math.hypot(px - x, py - y);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    if (best < 0) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    setSlot(best);
    const gs = { id: e.pointerId, slot: best, aim: e.pointerType === 'pen', pts: [x, y], sx: e.clientX, sy: e.clientY, moved: false, hold: 0, shots: shoot.current.on ? [x, y] : [] };
    if (shoot.current.on) shoot.current.used = true;
    gs.hold = window.setTimeout(() => {
      if (!gs.moved && !shoot.current.on) {
        gs.aim = true;
        setLive({ slot: gs.slot, aim: true, pts: gs.pts.slice() });
      }
    }, 450);
    g.current = gs;
  };
  const move = (e: React.PointerEvent) => {
    if (grip.current && tweak) {
      if (e.pointerId !== grip.current.id) return;
      const p = toField(e.clientX, e.clientY);
      if (grip.current.on === 'target') return setTweak({ ...tweak, tx: p[0], ty: p[1] });
      const i = grip.current.on;
      const burst = tweak.burst!.slice();
      burst[i] = Math.max(burst[i - 1] ?? 0, Math.min(burst[i + 1] ?? 1, along(p, posAt(slot, beat, false), [tweak.x, tweak.y])));
      return setTweak({ ...tweak, burst });
    }
    const gs = g.current;
    // A second finger on the field doesn't steer the player.
    if (!gs || e.pointerId !== gs.id) return;
    const [x, y] = toField(e.clientX, e.clientY);
    gs.pts.push(x, y);
    if (Math.hypot(e.clientX - gs.sx, e.clientY - gs.sy) > 9) {
      gs.moved = true;
      window.clearTimeout(gs.hold);
    }
    setLive({ slot: gs.slot, aim: gs.aim, pts: gs.pts.slice() });
  };
  const up = (e: React.PointerEvent) => {
    if (grip.current) {
      if (e.pointerId !== grip.current.id) return;
      grip.current = null;
      if (tweak) setStep(slot, tweak);
      return setTweak(null);
    }
    const gs = g.current;
    if (gs && e.pointerId !== gs.id) return;
    g.current = null;
    setLive(null);
    if (!gs) return;
    window.clearTimeout(gs.hold);
    const n = gs.pts.length;
    const end: [number, number] = [gs.pts[n - 2], gs.pts[n - 1]];
    const [px, py] = posAt(gs.slot, beat);
    if (gs.aim) {
      if (Math.hypot(end[0] - px, end[1] - py) > 2) setStep(gs.slot, { x: px, y: py, tx: end[0], ty: end[1], fire: true });
    } else if (gs.moved) {
      const burst = burstOf(gs.slot, gs.shots, end);
      const was = b.slots[gs.slot].steps.find((q) => q.beat === beat);
      const [tx, ty] = was?.tx !== undefined ? [was.tx, was.ty] : acrossFrom(...end);
      // Still held at the end: they keep shooting once they're there.
      setStep(gs.slot, { x: end[0], y: end[1], ...(gs.shots.length ? { tx, ty, shooting: burst.length ? true : undefined, burst: burst.length ? burst : undefined, fire: shoot.current.on || undefined } : {}) });
    }
  };

  const shown = play?.beat ?? beat;
  const total = lens.reduce((n, l) => n + l, 0);
  const ended = !!play && !running && play.beat === lens.length && play.sec >= lens[lens.length - 1];
  const go = (k: number) => {
    setRunning(false);
    setPlay(null);
    setStill(false);
    setAiming(false);
    setBeat(k);
  };
  /** Takes the shot off this moment first, then the move. */
  const clear = () => {
    if (!here) return;
    const [x0, y0] = posAt(slot, beat, false);
    const { tx, ty: _ty, fire: _fire, burst: _burst, shooting: _shooting, ...run } = here;
    const keep = tx !== undefined && (run.x !== x0 || run.y !== y0);
    const rest = cur.steps.filter((q) => q.beat !== beat);
    save({ ...b, slots: b.slots.map((s, i) => (i === slot ? { ...s, steps: keep ? [...rest, run] : rest } : s)) });
  };
  const upright = fit.turn ? 90 : 0;
  const beats = still ? Array.from({ length: maxBeat }, (_, k) => k + 1) : [shown];

  return (
    <div className="match">
      <PageHead page="breakout" title={fixed ? 'From Plan' : b.name} sub={<PageUp to="Done" onClick={onBack} />}>
        {!fixed && (
          <button
            className="ur-c undo"
            aria-label="Undo"
            disabled={!past.length}
            onClick={() => {
              const prev = past[past.length - 1];
              setPast(past.slice(0, -1));
              setB(prev);
              void loadBreakouts(layoutId).then((all) => saveBreakouts(layoutId, all.map((x) => (x.id === prev.id ? prev : x))));
            }}
          >
            <UndoIcon size={28} />
          </button>
        )}
      </PageHead>
      <div className="match-body bk">
        <div ref={wrapRef} className="field-wrap" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <FieldView fit={fit} layout={layout} library={library}>
            {b.slots.map((s, i) =>
              beats.map((k) => {
                const [x0, y0] = posAt(i, k, false);
                const [x, y] = posAt(i, k);
                const saved = s.steps.find((q) => q.beat === k);
                const st = tweak && i === slot && k === beat ? tweak : saved;
                if (live && !live.aim && live.slot === i && k === beat) return null;
                return (
                  <Group key={i + ':' + k} opacity={play ? 0.45 : 1}>
                    {(x0 !== x || y0 !== y) && <Line points={st?.via ?? [x0, y0, x, y]} stroke={RUN} strokeWidth={0.8} lineCap="round" dash={st?.shooting && !st.burst ? DASH : undefined} />}
                    {st?.burst && <Bursts from={[x0, y0]} to={[x, y]} burst={st.burst} />}
                    {st?.tx !== undefined && !(play && (st.fire || st.burst)) && (st.fire ? <ShotLine points={[x, y, st.tx, st.ty ?? y]} color={SHOT} /> :
                      // An aim on its own may be just looking, so it stays a dashed line with no paint.
                      <Arrow points={[x, y, st.tx, st.ty ?? y]} stroke={SHOT} fill={SHOT} strokeWidth={0.45} pointerLength={2} pointerWidth={2} dash={DASH} />
                    )}
                  </Group>
                );
              }),
            )}
            {play && b.slots.flatMap((_, i) => ballsAt(b, i, play.beat, play.sec).map((q, k) => (
              <Group key={'b' + i + ':' + k}>
                <Line points={q} stroke={SHOT} strokeWidth={1.7} lineCap="round" />
                <Line points={q} stroke={BALL} strokeWidth={0.9} lineCap="round" />
              </Group>
            )))}
            {live && !live.aim && (() => {
              const start = posAt(live.slot, beat, false);
              const end = live.pts.slice(-2) as [number, number];
              const st = b.slots[live.slot].steps.find((q) => q.beat === beat);
              const shots = g.current?.shots ?? [];
              const aim = st?.tx !== undefined ? [st.tx, st.ty ?? st.y] : acrossFrom(...end);
              return (
                <>
                  <Line points={[...start, ...end]} stroke={RUN} strokeWidth={0.8} lineCap="round" />
                  <Bursts from={start} to={end} burst={shots.length ? burstOf(live.slot, shots, end) : st?.burst ?? []} />
                  {(shots.length > 0 || st?.tx !== undefined) && <Arrow points={[...end, ...aim]} stroke={SHOT} fill={SHOT} strokeWidth={0.45} pointerLength={2} pointerWidth={2} dash={DASH} />}
                </>
              );
            })()}
            {b.slots.map((s, i) => {
              const drag = live && live.slot === i && !live.aim;
              const n = live?.pts.length ?? 0;
              const pose = play && poseAt(b, i, play.beat, play.sec);
              const [x, y] = pose ? pose : drag ? [live!.pts[n - 2], live!.pts[n - 1]] : posAt(i, still ? maxBeat : beat);
              return (
                <Group key={'p' + i} x={x} y={y} rotation={upright} opacity={(play || still) && !s.steps.length ? 0.4 : 1}>
                  {!play && !still && slot === i && <Circle radius={iconR * 1.45} stroke="#facc15" strokeWidth={0.8} />}
                  <Circle radius={iconR} fill={RUN} stroke="#fff" strokeWidth={0.45} />
                  <Label text={String(i + 1)} size={iconR * 1.15} color="#fff" bold w={iconR * 4} />
                </Group>
              );
            })}
            {!play && !still && !live && handles(tweak ?? here).map((h) => (
              <Group key={'h' + h.id}>
                <Line points={[...h.on, ...h.at]} stroke={SHOT} strokeWidth={0.4} />
                <Circle x={h.at[0]} y={h.at[1]} radius={9 / fit.scale} fill={BALL} stroke={SHOT} strokeWidth={0.5} />
              </Group>
            ))}
            {live?.aim && (() => {
              const [x, y] = posAt(live.slot, beat);
              const n = live.pts.length;
              return <Arrow points={[x, y, live.pts[n - 2], live.pts[n - 1]]} stroke={SHOT} fill={SHOT} strokeWidth={0.6} pointerLength={2} pointerWidth={2} dash={DASH} />;
            })()}
          </FieldView>
          {play && <span className="bk-guess">Speed is a guess</span>}
        </div>
        <div className="bk-deck">
          <div className="bk-row">
            <button
              className="btn primary bk-play"
              aria-label={running ? 'Pause' : 'Play'}
              onClick={() => {
                if (running) return setRunning(false);
                setStill(false);
                setAiming(false);
                if (!play || ended) setPlay({ beat: 1, sec: 0 });
                setRunning(true);
              }}
            >
              <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">{running ? <path d="M6 4.5h4v15H6zM14 4.5h4v15h-4z" /> : <path d="M7 4.2v15.6a.8.8 0 0 0 1.2.7l12.4-7.8a.8.8 0 0 0 0-1.4L8.200 3.500A.8.8 0 0 0 7 4.200z" />}</svg>
            </button>
            <div className="bk-time">
              {lens.map((l, k) => (
                <button key={k} className={'bk-moment' + (shown === k + 1 && !still ? ' on' : '')} style={{ flexGrow: l / total }} onClick={() => go(k + 1)} aria-label={`Moment ${k + 1}`}>
                  {play && <i style={{ width: `${play.beat > k + 1 ? 100 : play.beat === k + 1 ? Math.min(100, (play.sec / l) * 100) : 0}%` }} />}
                  <b>{k + 1}</b>
                </button>
              ))}
              {beat > lens.length && <button className="bk-moment on"><b>{beat}</b></button>}
            </div>
            {!fixed && <button className="btn bk-sq" aria-label="Add a moment" onClick={() => go(lens.length + 1)}>+</button>}
          </div>
          <div className="bk-row bk-men">
            {b.slots.map((s, i) => (
              <button key={i} className={'bk-man' + (slot === i ? ' on' : '')} onClick={() => {
                if (slot === i && !play && !still && !fixed) return setRenaming(i);
                go(shown);
                setSlot(i);
              }}>
                <b>{i + 1}</b>
                <span>{s.label}</span>
              </button>
            ))}
          </div>
          {play || still || fixed ? (
            <div className="bk-row bk-acts">
              <button className={'btn' + (slow ? ' on' : '')} onClick={() => setSlow(!slow)}>Half speed</button>
              <button className={'btn' + (still ? ' on' : '')} onClick={() => { stop(); setStill(!still); }}>All routes</button>
              {fixed ? <span className="muted small bk-note">Change it in Plan</span> : <button className="btn" onClick={() => go(still ? 1 : shown)}>Edit</button>}
            </div>
          ) : (
            <div className="bk-row bk-acts">
              <button
                className={'btn bk-shoot' + (holding ? ' held' : aiming || here?.fire || here?.burst ? ' on' : '')}
                onPointerDown={shootDown}
                onPointerUp={shootUp}
                onPointerCancel={shootUp}
                onContextMenu={(e) => e.preventDefault()}
                onClick={(e) => e.detail === 0 && setAiming(!aiming)}
              >
                {aiming ? 'Tap it' : 'Shoot'}
              </button>
              <button className={'btn' + (here?.shooting ? ' on' : '')} disabled={!here} onClick={() => {
                if (!here) return;
                const [tx, ty] = here.tx !== undefined ? [here.tx, here.ty] : acrossFrom(here.x, here.y);
                setStep(slot, here.shooting ? { x: here.x, y: here.y, shooting: undefined, burst: undefined } : { x: here.x, y: here.y, tx, ty, shooting: true, burst: [0, 1] });
              }}>On the run</button>
              <button className="btn" disabled={!here} onClick={clear}>{here?.tx !== undefined ? 'Clear shot' : 'Clear'}</button>
              <button className="btn" onClick={() => setStill(true)}>All routes</button>
            </div>
          )}
        </div>
      </div>
      {renaming !== null && (
        <TextPrompt
          title={renaming === 'name' ? 'Breakout name' : 'Player spot name'}
          initial={renaming === 'name' ? b.name : b.slots[renaming].label}
          okLabel="Save"
          onOk={(v) => {
            const t = v.trim();
            if (t && renaming === 'name') save({ ...b, name: t });
            else if (t) save({ ...b, slots: b.slots.map((s, i) => (i === renaming ? { ...s, label: t.slice(0, 8) } : s)) });
            setRenaming(null);
          }}
          onClose={() => setRenaming(null)}
        />
      )}
    </div>
  );
}

/** The stretches of a run they shoot on, in paint yellow. */
function Bursts({ from: [x0, y0], to: [x1, y1], burst }: { from: [number, number]; to: [number, number]; burst: number[] }) {
  return (
    <>
      {burst.flatMap((f, i) => {
        if (i % 2) return [];
        const pts = [f, burst[i + 1]].flatMap((k) => [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k]);
        return [<Line key={i} points={pts} stroke={SHOT} strokeWidth={2.4} lineCap="round" />, <Line key={i + 'y'} points={pts} stroke={BALL} strokeWidth={1.5} lineCap="round" />];
      })}
    </>
  );
}

const RUN = '#1d4ed8';
const SHOT = '#111827';
const BALL = '#fde047';
const DASH = [1.6, 1];
