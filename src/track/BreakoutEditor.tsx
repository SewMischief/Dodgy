import { useEffect, useRef, useState } from 'react';
import PageTools from '../components/PageTools';
import { Arrow, Circle, Group, Line } from 'react-konva';
import type { BunkerType, Layout } from '../lib/types';
import { FIELD_LENGTH, FIELD_WIDTH } from '../lib/types';
import { loadLayout } from '../lib/store';
import { TextPrompt } from '../components/Sheet';
import FieldView, { Label, useFit } from './FieldView';
import type { Breakout } from './types';
import { loadBreakouts, saveBreakouts } from './store';
import { startSpot } from './logic';
import HomeButton from '../components/HomeButton';
import { UndoIcon } from '../components/UndoIcon';

// Draw one of our breakouts from the left end. Each of the 5 slots gets moves beat by beat.

type Step = Breakout['slots'][number]['steps'][number];

export default function BreakoutEditor({ layoutId, id, library, onBack }: { layoutId: string; id: string; library: BunkerType[]; onBack: () => void }) {
  const [layout, setLayout] = useState<Layout | null>(null);
  const [b, setB] = useState<Breakout | null>(null);
  const [beat, setBeat] = useState(1);
  const [slot, setSlot] = useState(0);
  const [past, setPast] = useState<Breakout[]>([]);
  const [renaming, setRenaming] = useState<null | 'name' | number>(null);
  const [live, setLive] = useState<null | { slot: number; aim: boolean; pts: number[] }>(null);
  const [wrapRef, fit, wrapEl] = useFit();
  const g = useRef<null | { slot: number; aim: boolean; pts: number[]; sx: number; sy: number; moved: boolean; hold?: number }>(null);

  useEffect(() => {
    void loadLayout(layoutId).then((l) => setLayout(l ?? null));
    void loadBreakouts(layoutId).then((all) => setB(all.find((x) => x.id === id) ?? null));
  }, [layoutId, id]);

  const save = (next: Breakout) => {
    if (b) setPast((p) => [...p.slice(-50), b]);
    const n = { ...next, updatedAt: Date.now() };
    setB(n);
    void loadBreakouts(layoutId).then((all) => saveBreakouts(layoutId, all.map((x) => (x.id === n.id ? n : x))));
  };

  if (!b) return <div className="loading">Loading breakout…</div>;

  const maxBeat = Math.max(1, beat, ...b.slots.flatMap((s) => s.steps.map((st) => st.beat)));
  const posAt = (si: number, upTo: number, inclusive = true): [number, number] => {
    let p = startSpot('left', si, 5);
    for (const st of [...b.slots[si].steps].sort((a, c) => a.beat - c.beat)) {
      if (inclusive ? st.beat <= upTo : st.beat < upTo) p = [st.x, st.y];
    }
    return p;
  };
  const toField = (cx: number, cy: number): [number, number] => {
    const r = wrapEl.current!.getBoundingClientRect();
    return [Math.max(0, Math.min(FIELD_LENGTH, (cx - r.left - fit.ox) / fit.scale)), Math.max(0, Math.min(FIELD_WIDTH, (cy - r.top - fit.oy) / fit.scale))];
  };
  const iconR = Math.max(2.1, 15 / fit.scale);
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

  const down = (e: React.PointerEvent) => {
    const [x, y] = toField(e.clientX, e.clientY);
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
    const gs = { slot: best, aim: e.pointerType === 'pen', pts: [x, y], sx: e.clientX, sy: e.clientY, moved: false, hold: 0 };
    gs.hold = window.setTimeout(() => {
      if (!gs.moved) {
        gs.aim = true;
        setLive({ slot: gs.slot, aim: true, pts: gs.pts.slice() });
      }
    }, 450);
    g.current = gs;
  };
  const move = (e: React.PointerEvent) => {
    const gs = g.current;
    if (!gs) return;
    const [x, y] = toField(e.clientX, e.clientY);
    gs.pts.push(x, y);
    if (Math.hypot(e.clientX - gs.sx, e.clientY - gs.sy) > 9) {
      gs.moved = true;
      window.clearTimeout(gs.hold);
    }
    setLive({ slot: gs.slot, aim: gs.aim, pts: gs.pts.slice() });
  };
  const up = () => {
    const gs = g.current;
    g.current = null;
    setLive(null);
    if (!gs) return;
    window.clearTimeout(gs.hold);
    const n = gs.pts.length;
    const end: [number, number] = [gs.pts[n - 2], gs.pts[n - 1]];
    const [px, py] = posAt(gs.slot, beat);
    if (gs.aim) {
      if (Math.hypot(end[0] - px, end[1] - py) > 2) setStep(gs.slot, { x: px, y: py, tx: end[0], ty: end[1] });
    } else if (gs.moved) {
      setStep(gs.slot, { x: end[0], y: end[1] });
    }
  };

  const cur = b.slots[slot];
  const stepHere = cur?.steps.find((st) => st.beat === beat);

  return (
    <div className="match">
      <header className="topbar match-top">
        <HomeButton />
        <button className="btn" onClick={onBack}>‹ Done</button>
        <button className="title-btn" onClick={() => setRenaming('name')}>{b.name} ✎</button>
        <button
          className="btn icon"
          disabled={!past.length}
          onClick={() => {
            const prev = past[past.length - 1];
            setPast(past.slice(0, -1));
            setB(prev);
            void loadBreakouts(layoutId).then((all) => saveBreakouts(layoutId, all.map((x) => (x.id === prev.id ? prev : x))));
          }}
        >
          <UndoIcon />
        </button>
        <PageTools page="breakout" />
      </header>
      <div className="match-body">
        <div className="field-area">
          <div ref={wrapRef} className="field-wrap" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
            <FieldView fit={fit} layout={layout} library={library}>
              {b.slots.map((s, i) => {
                const [x0, y0] = posAt(i, beat, false);
                const [x, y] = posAt(i, beat);
                const st = s.steps.find((q) => q.beat === beat);
                return (
                  <Group key={'r' + i}>
                    {(x0 !== x || y0 !== y) && <Line points={[x0, y0, x, y]} stroke="#3a9dff" strokeWidth={0.35} dash={st?.shooting ? [0.6, 0.6] : undefined} />}
                    {st?.tx !== undefined && <Arrow points={[x, y, st.tx, st.ty ?? y]} stroke="#3a9dff" fill="#3a9dff" strokeWidth={0.4} pointerLength={1.6} pointerWidth={1.6} dash={[1.2, 0.6]} />}
                  </Group>
                );
              })}
              {b.slots.map((s, i) => {
                const drag = live && live.slot === i && !live.aim;
                const n = live?.pts.length ?? 0;
                const [x, y] = drag ? [live!.pts[n - 2], live!.pts[n - 1]] : posAt(i, beat);
                return (
                  <Group key={'p' + i} x={x} y={y}>
                    {slot === i && <Circle radius={iconR * 1.5} stroke="#ffe14a" strokeWidth={0.4} />}
                    <Circle radius={iconR} fill="#3a9dff" stroke="#fff" strokeWidth={0.35} />
                    <Label text={s.label} size={iconR * 0.9} color="#05121c" bold w={iconR * 4} />
                  </Group>
                );
              })}
              {live?.aim && (() => {
                const [x, y] = posAt(live.slot, beat);
                const n = live.pts.length;
                return <Arrow points={[x, y, live.pts[n - 2], live.pts[n - 1]]} stroke="#fff" fill="#fff" strokeWidth={0.45} pointerLength={1.8} pointerWidth={1.8} dash={[1.2, 0.6]} />;
              })()}
            </FieldView>
          </div>
          <div className="phasebar">
            <div className="beat-ctl">
              <button className="btn icon" disabled={beat <= 1} onClick={() => setBeat(beat - 1)}>◀</button>
              <span className="beat-num">Breakout moment {beat}</span>
              <button className="btn primary next-beat" onClick={() => setBeat(beat + 1)}>{beat < maxBeat ? `Moment ${beat + 1} ▶` : '+ Next moment'}</button>
            </div>
          </div>
          <div className="gesture-help">Drag a player to where they go this moment · Hold then drag to aim · Things in the same moment happen together</div>
        </div>
        <aside className="side-panel">
          <div className="side-scroll">
            <h3>Players</h3>
            <div className="chips">
              {b.slots.map((s, i) => (
                <button key={i} className={'chip' + (slot === i ? ' on' : '')} onClick={() => setSlot(i)}>
                  {s.label}
                </button>
              ))}
            </div>
            {cur && (
              <>
                <button className="btn" onClick={() => setRenaming(slot)}>Rename {cur.label} (e.g. Snake, Dorito)</button>
                <h4>
                  {cur.label}, moment {beat}
                </h4>
                {stepHere ? (
                  <div className="menu-list">
                    <label className="row gap check-row">
                      <input type="checkbox" checked={!!stepHere.shooting} onChange={(e) => setStep(slot, { x: stepHere.x, y: stepHere.y, shooting: e.target.checked || undefined })} />
                      Moving while shooting
                    </label>
                    {stepHere.tx !== undefined && (
                      <button className="btn" onClick={() => setStep(slot, { x: stepHere.x, y: stepHere.y, tx: undefined, ty: undefined })}>Remove aim line</button>
                    )}
                    <button
                      className="btn danger"
                      onClick={() => save({ ...b, slots: b.slots.map((s, i) => (i === slot ? { ...s, steps: s.steps.filter((q) => q.beat !== beat) } : s)) })}
                    >
                      Remove this moment's move
                    </button>
                  </div>
                ) : (
                  <p className="muted small">No move this moment. Drag {cur.label} on the field.</p>
                )}
                <h4>All of {cur.label}'s moments</h4>
                <ol className="small">
                  {[...cur.steps].sort((a, c) => a.beat - c.beat).map((st) => (
                    <li key={st.beat}>
                      <button className="link-btn" onClick={() => setBeat(st.beat)}>
                        Moment {st.beat}: moves{st.shooting ? ' shooting' : ''}{st.tx !== undefined ? ', aims' : ''}
                      </button>
                    </li>
                  ))}
                </ol>
              </>
            )}
          </div>
        </aside>
      </div>
      {renaming !== null && (
        <TextPrompt
          title={renaming === 'name' ? 'Breakout name' : 'Player spot name'}
          initial={renaming === 'name' ? b.name : b.slots[renaming].label}
          okLabel="Save"
          onOk={(v) => {
            const t = v.trim();
            if (t) {
              if (renaming === 'name') save({ ...b, name: t });
              else save({ ...b, slots: b.slots.map((s, i) => (i === renaming ? { ...s, label: t.slice(0, 8) } : s)) });
            }
            setRenaming(null);
          }}
          onClose={() => setRenaming(null)}
        />
      )}
    </div>
  );
}
