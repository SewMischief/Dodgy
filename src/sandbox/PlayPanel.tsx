import { useRef, useState } from 'react';
import FloatCard from '../components/FloatCard';
import type { BreakRep, Rep } from './play';
import PlayIcon from '../components/PlayIcon';
import type { ControlStyle, PlayView } from './controls';

/** Small line icons (Lucide style) for the Play card. */
const svg = (d: string) => (
  <svg className="pc-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);
const IC = {
  stop: svg('M18 6 6 18M6 6l12 12'),
  lanes: svg('M12 20 4 6M12 20 20 6M12 20V4'),
  sound: svg('M11 5 6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14'),
  mute: svg('M11 5 6 9H2v6h4l5 4zM22 9l-6 6M16 9l6 6'),
  target: svg('M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M12 7a5 5 0 1 0 0 10 5 5 0 1 0 0-10M12 11.5v1'),
  run: svg('M14 2.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 1 0 0-3M6 20l4-6 3 2 2 4M8 11l3-3 4 2 3 3'),
  move: svg('M12 2v20M2 12h20M12 2l-3 3M12 2l3 3M12 22l-3-3M12 22l3-3M2 12l3-3M2 12l3 3M22 12l-3-3M22 12l-3 3'),
  timer: svg('M12 5a8 8 0 1 0 0 16 8 8 0 1 0 0-16M12 9v4l2 2M10 2h4'),
  users: svg('M9 4a3.5 3.5 0 1 0 0 7 3.5 3.5 0 1 0 0-7M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14a6 6 0 0 1 3.5 6'),
};

export type Drill = 'off' | 'placing' | 'ready' | 'running' | 'done';
export type DrillKind = 'shoot' | 'breakout';
/** A round against computer opponents. */
export type OppRound = { phase: 'off' | 'loading' | 'playing' | 'won' | 'lost'; count: number; left: number; note: string };
const OPP_COUNTS = [1, 3, 5];

/** The Play panel (Sandbox › Walk › 3D): view, lanes from here, and two drills (shooting and breakout) with their reps. */
export default function PlayPanel({
  view,
  onView,
  controls,
  onControls,
  motion,
  onMotion,
  lanes,
  onLanes,
  sound,
  onSound,
  drill,
  kind,
  onKind,
  targetCount,
  targetH,
  onTargetH,
  onStartDrill,
  onArrange,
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
  opp,
  onOppCount,
  onOpp,
  onOppEnd,
}: {
  view: PlayView;
  onView: (v: PlayView) => void;
  controls: ControlStyle;
  onControls: (c: ControlStyle) => void;
  /** Moving the iPhone aims and leans. Undefined where there's no choice (iPad). */
  motion?: boolean;
  onMotion: (on: boolean) => void;
  lanes: boolean;
  onLanes: () => void;
  sound: boolean;
  onSound: () => void;
  drill: Drill;
  kind: DrillKind;
  onKind: (k: DrillKind) => void;
  targetCount: number;
  /** Height of the targets' centers, in feet, and a half-foot nudge up (1) or down (-1). */
  targetH: number;
  onTargetH: (step: number) => void;
  onStartDrill: () => void;
  /** Opens Arrange, to drag the stick and Shoot to new spots. */
  onArrange?: () => void;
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
  opp: OppRound;
  onOppCount: (n: number) => void;
  onOpp: () => void;
  onOppEnd: () => void;
}) {
  const [all, setAll] = useState(false);
  const list: Array<Rep | BreakRep> = kind === 'shoot' ? reps : breakReps;
  const best = list.length ? Math.min(...list.map((r) => r.secs)) : 0;
  const shown = (all ? list : list.slice(-4)).slice().reverse();
  const chipNote =
    opp.phase === 'playing'
      ? `${opp.left} left`
      : opp.phase === 'won' || opp.phase === 'lost'
        ? opp.phase === 'won' ? 'Won' : 'Hit'
        : drill === 'placing'
      ? `Targets ${targetCount} of 3`
      : drill === 'ready'
        ? 'Ready'
        : drill === 'running'
          ? 'Go!'
          : list.length
            ? `Best ${best.toFixed(2)} s`
            : '';
  const chip = (
    <>
      <span className="fc-ic"><PlayIcon /></span>
      <span className="fc-name">Play</span>
      {chipNote && <span className="pc-note">{chipNote}</span>}
    </>
  );
  return (
    <FloatCard id="play" title="Play" chip={chip} start={{ open: true, fx: 0, fy: 0 }} zoneClass="z-3d z-play" className="play-card">
    <div className="play-panel">
      <div className="v3-row pc-top">
        <span className="pc-seg">
          <button className={'pc-s' + (view === 'eyes' ? ' on' : '')} onClick={() => onView('eyes')}>Eyes</button>
          <button className={'pc-s' + (view === 'behind' ? ' on' : '')} onClick={() => onView('behind')}>Behind</button>
        </span>
        <button className={'pc-ib lanes-btn' + (lanes ? ' on' : '')} onClick={onLanes} aria-pressed={lanes} aria-label="Lanes from here" title="Lanes from here">
          {IC.lanes}
        </button>
        <button className={'pc-ib sound-btn' + (sound ? ' on' : '')} onClick={onSound} aria-pressed={sound} aria-label={sound ? 'Sound on' : 'Muted'} title={sound ? 'Sound on' : 'Muted'}>
          {sound ? IC.sound : IC.mute}
        </button>
        {onArrange && (
          <button className="pc-ib pc-arrange arrange-btn" onClick={onArrange} aria-label="Arrange the stick, Shoot, and minimap" title="Arrange">
            {IC.move}
          </button>
        )}
        <button className="pc-ib pc-stop" onClick={onStop} aria-label="Stop playing" title="Stop playing">
          {IC.stop}
        </button>
      </div>
      {opp.phase === 'off' && drill === 'off' && (
        <div className="v3-row pc-opp">
          <span className="pc-seg" aria-label="How many opponents">
            {OPP_COUNTS.map((n) => (
              <button key={n} className={'pc-s' + (n === opp.count ? ' on' : '')} onClick={() => onOppCount(n)}>{n}</button>
            ))}
          </span>
          <button className="pc-go opp-btn" onClick={onOpp}>{IC.users} Play {opp.count === 1 ? '1 opponent' : `${opp.count} opponents`}</button>
        </div>
      )}
      {opp.phase === 'loading' && (
        <div className="play-note">
          <span>Getting opponents ready…</span>
          <div className="pc-load"><i /></div>
        </div>
      )}
      {opp.phase === 'playing' && (
        <div className="play-note">
          <span>They break out from the far start box. Hit them all before they hit you.</span>
          <div className="v3-row">
            <button className="btn small" onClick={onOppEnd}>End round</button>
          </div>
        </div>
      )}
      {(opp.phase === 'won' || opp.phase === 'lost') && (
        <div className="play-note">
          <b className={'opp-result ' + opp.phase}>{opp.note}</b>
          <div className="v3-row">
            <button className="pc-go" onClick={onOpp}>{IC.users} Again</button>
            <button className="btn small" onClick={onOppEnd}>Done</button>
          </div>
        </div>
      )}
      {opp.phase === 'off' && drill === 'off' && (
        <>
          {motion !== undefined && (
            <span className="pc-seg pc-wide motion-pick" title="Turn the phone to aim, and tip it to lean">
              <button className={'pc-s' + (motion ? ' on' : '')} onClick={() => onMotion(true)}>Move phone</button>
              <button className={'pc-s' + (motion ? '' : ' on')} onClick={() => onMotion(false)}>Thumb only</button>
            </span>
          )}
          <span className="pc-seg pc-wide controls-pick" title="Smooth: new stick and gliding camera. Classic: the old stick.">
            <button className={'pc-s' + (controls === 'smooth' ? ' on' : '')} onClick={() => onControls('smooth')}>Smooth</button>
            <button className={'pc-s' + (controls === 'classic' ? ' on' : '')} onClick={() => onControls('classic')}>Classic</button>
          </span>
          <span className="pc-seg pc-wide drill-pick">
            <button className={'pc-s' + (kind === 'shoot' ? ' on' : '')} onClick={() => onKind('shoot')}>{IC.target} Shooting</button>
            <button className={'pc-s' + (kind === 'breakout' ? ' on' : '')} onClick={() => onKind('breakout')}>{IC.run} Breakout</button>
          </span>
          <button className="pc-go drill-btn" onClick={onStartDrill}>{IC.timer} Start {kind === 'shoot' ? 'shooting' : 'breakout'} drill</button>
        </>
      )}
      {drill === 'placing' && (
        <div className="play-note">
          <span>Tap the field to stand up to <b>3 targets</b> ({targetCount} of 3). Drag one to move it, or tap it to take it away.</span>
          <TargetHeight h={targetH} onStep={onTargetH} />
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
              <>Drag a target to move it. Your first shot starts the clock, and it stops when <b>every target is hit</b>.</>
            ) : (
              <>Push the stick to go. The clock stops when you <b>crouch at a bunker</b>.</>
            )}
          </span>
          <div className="v3-row">
            {kind === 'shoot' && <button className="btn small" onClick={onPlace}>Move targets</button>}
            <button className="btn small" onClick={onCancelDrill}>Cancel</button>
          </div>
          {kind === 'shoot' && <TargetHeight h={targetH} onStep={onTargetH} />}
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
          <button className="pc-go" onClick={onStartDrill}>{IC.timer} Next rep</button>
          <button className="btn small" onClick={onCancelDrill}>Done</button>
        </div>
      )}
      {opp.phase === 'off' && list.length > 0 && (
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
    </FloatCard>
  );
}

/** Shoot: tap for one paintball, hold to keep firing. While held, dragging the finger turns the view, like dragging the field. Sits on the right, above the 2D/3D switch. */
export function ShootButton({ onFire, onLook, style }: { onFire: (on: boolean) => void; onLook?: (dx: number, dy: number, ms: number) => void; style?: React.CSSProperties }) {
  const [on, setOn] = useState(false);
  // The knob follows the finger a little while aiming, like the move stick's knob.
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const last = useRef<{ id: number; x: number; y: number; x0: number; y0: number; t: number } | null>(null);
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
        last.current = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: e.timeStamp };
        set(true);
      }}
      onPointerMove={(e) => {
        const l = last.current;
        if (!l || l.id !== e.pointerId) return;
        onLook?.(e.clientX - l.x, e.clientY - l.y, Math.max(4, e.timeStamp - l.t));
        last.current = { ...l, x: e.clientX, y: e.clientY, t: e.timeStamp };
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

/** Target height (center, from the ground) with half-foot − and + buttons. */
function TargetHeight({ h, onStep }: { h: number; onStep: (step: number) => void }) {
  return (
    <div className="v3-row">
      <span>Target height</span>
      <button className="btn small" onClick={() => onStep(-0.5)} aria-label="Lower the targets">−</button>
      <b>
        {Math.floor(h)}'{Math.round((h % 1) * 12)}"
      </b>
      <button className="btn small" onClick={() => onStep(0.5)} aria-label="Raise the targets">+</button>
    </div>
  );
}
