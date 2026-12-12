import { useRef, useState } from 'react';
import type { BreakRep, Rep } from './play';
import PlayIcon from '../components/PlayIcon';

export type Drill = 'off' | 'placing' | 'ready' | 'running' | 'done';
export type DrillKind = 'shoot' | 'breakout';

/** The Play panel (Sandbox › Walk › 3D): view, lanes from here, and two drills (shooting and breakout) with their reps. */
export default function PlayPanel({
  view,
  onView,
  lanes,
  onLanes,
  sound,
  onSound,
  drill,
  kind,
  onKind,
  targetCount,
  onStartDrill,
  onArrange,
  style,
  onPlace,
  onDonePlacing,
  onCancelDrill,
  onFinish,
  reps,
  breakReps,
  routeId,
  onPickRep,
  onDeleteRep,
  onStop,
}: {
  view: 'behind' | 'eyes';
  onView: (v: 'behind' | 'eyes') => void;
  lanes: boolean;
  onLanes: () => void;
  sound: boolean;
  onSound: () => void;
  drill: Drill;
  kind: DrillKind;
  onKind: (k: DrillKind) => void;
  targetCount: number;
  onStartDrill: () => void;
  /** Opens Arrange, to drag the stick and Shoot to new spots. */
  onArrange?: () => void;
  /** Where Arrange put the panel. */
  style?: React.CSSProperties;
  onPlace: () => void;
  onDonePlacing: () => void;
  onCancelDrill: () => void;
  onFinish: () => void;
  reps: Rep[];
  breakReps: BreakRep[];
  routeId: string | null;
  onPickRep: (r: BreakRep | null) => void;
  onDeleteRep: (id: string) => void;
  onStop: () => void;
}) {
  const [all, setAll] = useState(false);
  const list: Array<Rep | BreakRep> = kind === 'shoot' ? reps : breakReps;
  const best = list.length ? Math.min(...list.map((r) => r.secs)) : 0;
  const shown = (all ? list : list.slice(-4)).slice().reverse();
  return (
    <div className="play-panel" style={style}>
      <div className="play-head">
        <b className="play-title"><PlayIcon /> Play</b>
        {onArrange && <button className="btn small arrange-btn" onClick={onArrange}>✥ Arrange</button>}
        <button className="btn small" onClick={onStop}>✕ Stop</button>
      </div>
      <div className="v3-row">
        <button className={'btn seg small' + (view === 'behind' ? ' on' : '')} onClick={() => onView('behind')}>Behind</button>
        <button className={'btn seg small' + (view === 'eyes' ? ' on' : '')} onClick={() => onView('eyes')}>Eyes</button>
        <button className={'btn toggle small lanes-btn' + (lanes ? ' on' : '')} onClick={onLanes}>
          <span className="dot" />
          Lanes from here
        </button>
        <button className={'btn toggle small sound-btn' + (sound ? ' on' : '')} onClick={onSound} aria-pressed={sound}>
          <span className="dot" />
          {sound ? '🔊 Sound' : '🔇 Muted'}
        </button>
      </div>
      {drill === 'off' && (
        <>
          <div className="v3-row drill-pick">
            <button className={'btn seg small' + (kind === 'shoot' ? ' on' : '')} onClick={() => onKind('shoot')}>🎯 Shooting</button>
            <button className={'btn seg small' + (kind === 'breakout' ? ' on' : '')} onClick={() => onKind('breakout')}>🏃 Breakout</button>
          </div>
          <button className="btn primary drill-btn" onClick={onStartDrill}>⏱ Start {kind === 'shoot' ? 'shooting' : 'breakout'} drill</button>
        </>
      )}
      {drill === 'placing' && (
        <div className="play-note">
          <span>Tap the field to stand up to <b>3 targets</b> ({targetCount} of 3). Drag one to move it, or tap it to take it away.</span>
          <div className="v3-row">
            <button className="btn primary" disabled={targetCount === 0} onClick={onDonePlacing}>✓ Done placing</button>
            <button className="btn small" onClick={onCancelDrill}>Cancel</button>
          </div>
        </div>
      )}
      {drill === 'ready' && (
        <div className="play-note">
          <span>
            {kind === 'shoot' ? (
              <>Drag a target to move it. Your first shot starts the clock, and it stops when <b>every target is down</b>.</>
            ) : (
              <>Push the stick to go. The clock stops when you <b>crouch at a bunker</b>.</>
            )}
          </span>
          <div className="v3-row">
            {kind === 'shoot' && <button className="btn small" onClick={onPlace}>Move targets</button>}
            <button className="btn small" onClick={onCancelDrill}>Cancel</button>
          </div>
        </div>
      )}
      {drill === 'running' && (
        <div className="v3-row">
          {kind === 'breakout' && <button className="btn primary" onClick={onFinish}>✓ I'm in</button>}
          <button className="btn small" onClick={onCancelDrill}>Cancel</button>
        </div>
      )}
      {drill === 'done' && (
        <div className="v3-row">
          <button className="btn primary drill-btn" onClick={onStartDrill}>↺ Next rep</button>
          <button className="btn small" onClick={onCancelDrill}>Done</button>
        </div>
      )}
      {list.length > 0 && (
        <div className="play-reps">
          <div className="play-reps-head">
            <span>{kind === 'shoot' ? 'Shooting' : 'Breakout'} reps ({list.length})</span>
            <span>Best {best.toFixed(2)} s</span>
          </div>
          {shown.map((r) => (
            <div key={r.id} className={'play-rep' + (r.id === routeId ? ' on' : '')}>
              <button
                className="play-rep-pick"
                onClick={() => 'route' in r && onPickRep(r.id === routeId ? null : r)}
                aria-label={'route' in r ? 'Show this route' : 'Rep'}
              >
                <b className={r.secs === best ? 'best' : ''}>{r.secs.toFixed(2)} s</b>
                <span>{'route' in r ? r.to : `${r.hits}/${r.shots} hits · ${r.targets} targets`}</span>
              </button>
              <button className="play-rep-x" onClick={() => onDeleteRep(r.id)} aria-label="Delete this rep">✕</button>
            </div>
          ))}
          {list.length > 4 && (
            <button className="btn small" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${list.length}`}</button>
          )}
        </div>
      )}
    </div>
  );
}

/** Shoot: tap for one paintball, hold to keep firing. While held, dragging the finger turns the view, like dragging the field. Sits on the right, above the 2D/3D switch. */
export function ShootButton({ onFire, onLook, style }: { onFire: (on: boolean) => void; onLook?: (dx: number, dy: number) => void; style?: React.CSSProperties }) {
  const [on, setOn] = useState(false);
  // The knob follows the finger a little while aiming, like the move stick's knob.
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const last = useRef<{ id: number; x: number; y: number; x0: number; y0: number } | null>(null);
  const set = (v: boolean) => {
    setOn(v);
    onFire(v);
  };
  const end = () => {
    last.current = null;
    setKnob({ x: 0, y: 0 });
    set(false);
  };
  return (
    <button
      className={'shoot-btn' + (on ? ' on' : '')}
      style={style}
      aria-label="Shoot"
      onPointerDown={(e) => {
        try {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        } catch {
          /* gone */
        }
        last.current = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY };
        set(true);
      }}
      onPointerMove={(e) => {
        const l = last.current;
        if (!l || l.id !== e.pointerId) return;
        onLook?.(e.clientX - l.x, e.clientY - l.y);
        last.current = { ...l, x: e.clientX, y: e.clientY };
        const dx = e.clientX - l.x0;
        const dy = e.clientY - l.y0;
        const k = Math.min(1, 45 / Math.max(1, Math.hypot(dx, dy)));
        setKnob({ x: dx * k, y: dy * k });
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className="shoot-knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}>
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="7" />
          <path d="M12 1.5v5M12 17.5v5M1.5 12h5M17.5 12h5" />
          <circle cx="12" cy="12" r="1.3" fill="#fff" />
        </svg>
      </span>
      <span className="shoot-label">Shoot · hold and drag to aim</span>
    </button>
  );
}
