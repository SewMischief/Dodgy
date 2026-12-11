import { useState } from 'react';
import type { Rep } from './play';

type Drill = 'off' | 'ready' | 'running' | 'done';

/** The Play panel (Sandbox › Walk › 3D): view, lanes from here, and the breakout drill with its reps. */
export default function PlayPanel({
  view,
  onView,
  lanes,
  onLanes,
  drill,
  onStartDrill,
  onCancelDrill,
  onFinish,
  reps,
  routeId,
  onPickRep,
  onDeleteRep,
  onStop,
}: {
  view: 'behind' | 'eyes';
  onView: (v: 'behind' | 'eyes') => void;
  lanes: boolean;
  onLanes: () => void;
  drill: Drill;
  onStartDrill: () => void;
  onCancelDrill: () => void;
  onFinish: () => void;
  reps: Rep[];
  routeId: string | null;
  onPickRep: (r: Rep | null) => void;
  onDeleteRep: (id: string) => void;
  onStop: () => void;
}) {
  const [all, setAll] = useState(false);
  const best = reps.length ? Math.min(...reps.map((r) => r.secs)) : 0;
  const shown = (all ? reps : reps.slice(-4)).slice().reverse();
  return (
    <div className="play-panel">
      <div className="play-head">
        <b>🎮 Play</b>
        <button className="btn small" onClick={onStop}>✕ Stop</button>
      </div>
      <div className="v3-row">
        <button className={'btn seg small' + (view === 'behind' ? ' on' : '')} onClick={() => onView('behind')}>Behind</button>
        <button className={'btn seg small' + (view === 'eyes' ? ' on' : '')} onClick={() => onView('eyes')}>Eyes</button>
        <button className={'btn toggle small lanes-btn' + (lanes ? ' on' : '')} onClick={onLanes}>
          <span className="dot" />
          Lanes from here
        </button>
      </div>
      {drill === 'off' && <button className="btn primary drill-btn" onClick={onStartDrill}>⏱ Breakout drill</button>}
      {drill === 'ready' && (
        <div className="play-note">
          <span>Push the stick to go. The clock stops when you <b>crouch at a bunker</b>.</span>
          <button className="btn small" onClick={onCancelDrill}>Cancel</button>
        </div>
      )}
      {drill === 'running' && (
        <div className="v3-row">
          <button className="btn primary" onClick={onFinish}>✓ I'm in</button>
          <button className="btn small" onClick={onCancelDrill}>Cancel</button>
        </div>
      )}
      {drill === 'done' && (
        <div className="v3-row">
          <button className="btn primary drill-btn" onClick={onStartDrill}>↺ Next rep</button>
          <button className="btn small" onClick={onCancelDrill}>Done</button>
        </div>
      )}
      {reps.length > 0 && (
        <div className="play-reps">
          <div className="play-reps-head">
            <span>Reps ({reps.length})</span>
            <span>Best {best.toFixed(2)} s</span>
          </div>
          {shown.map((r) => (
            <div key={r.id} className={'play-rep' + (r.id === routeId ? ' on' : '')}>
              <button className="play-rep-pick" onClick={() => onPickRep(r.id === routeId ? null : r)} aria-label="Show this route">
                <b className={r.secs === best ? 'best' : ''}>{r.secs.toFixed(2)} s</b>
                <span>{r.to}</span>
              </button>
              <button className="play-rep-x" onClick={() => onDeleteRep(r.id)} aria-label="Delete this rep">✕</button>
            </div>
          ))}
          {reps.length > 4 && (
            <button className="btn small" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${reps.length}`}</button>
          )}
        </div>
      )}
    </div>
  );
}

/** Crouch and Sprint, beside the Move stick while playing. Both are tap on, tap off. */
export function PlayButtons({ crouch, onCrouch, sprint, onSprint }: { crouch: boolean; onCrouch: () => void; sprint: boolean; onSprint: () => void }) {
  return (
    <div className="play-btns">
      <button className={'play-act' + (sprint ? ' on' : '')} onClick={onSprint}>
        <span>⚡</span>Sprint
      </button>
      <button className={'play-act' + (crouch ? ' on' : '')} onClick={onCrouch}>
        <span>{crouch ? '🧎' : '🧍'}</span>{crouch ? 'Stand' : 'Crouch'}
      </button>
    </div>
  );
}
