import { useState, type ReactNode } from 'react';
import PlayIcon from '../components/PlayIcon';
import type { LayoutSummary } from '../lib/store';
import ShoePrints from '../components/ShoePrints';
import type { SandboxMode } from './store';

/** What the field menu needs from Fields: the other fields and how to open them. */
export interface FieldList {
  fields: LayoutSummary[];
  onPick: (id: string) => void;
  onNew: () => void;
  onAll: () => void;
}

/**
 * The mode chip: Make, Walk, Plan, and Play (Goldy, Dec 15), then whatever the view needs right now (undo,
 * Bird's-eye), then ⋯. 2D/3D lives under ⋯.
 */
export function ModeChip({ mode, onMode, playing = false, onPlay, children, onMore, menu }: {
  mode: SandboxMode;
  onMode: (m: SandboxMode) => void;
  /** Play is on: it lights instead of Walk, and any other tap stops it. */
  playing?: boolean;
  /** Play: the playable player on this field. */
  onPlay?: () => void;
  children?: ReactNode;
  /** ⋯ opens the view's own More sheet... */
  onMore?: () => void;
  /** ...or this short list. */
  menu?: Array<{ label: string; onClick: () => void }>;
}) {
  const [open, setOpen] = useState(false);
  const seg = (m: SandboxMode, icon: ReactNode, label: string) => {
    const on = !playing && mode === m;
    return (
      <button className={'btn' + (on ? ' on' : '')} onClick={() => !on && onMode(m)} aria-pressed={on}>
        {icon} <span className="fchip-label">{label}</span>
      </button>
    );
  };
  return (
    <div className="fchip fchip-mode">
      <span className="fchip-seg" role="group" aria-label="Make, Walk, Plan, or Play">
        {seg('make', <span aria-hidden>✎</span>, 'Make')}
        {seg('walk', <ShoePrints />, 'Walk')}
        {seg('plan', <span aria-hidden>✏️</span>, 'Plan')}
        {onPlay && (
          <button className={'btn play-seg' + (playing ? ' on' : '')} onClick={onPlay} aria-pressed={playing}>
            <PlayIcon size={16} /> <span className="fchip-label">Play</span>
          </button>
        )}
      </span>
      {children}
      {(onMore || menu) && <button className="btn fchip-more" onClick={() => (onMore ? onMore() : setOpen(!open))} aria-label="More" aria-expanded={open}>⋯</button>}
      {open && menu && (
        <>
          <div className="fchip-catch" onPointerDown={() => setOpen(false)} />
          <div className="fchip-menu right" role="menu">
            {menu.map((m) => (
              <button key={m.label} role="menuitem" className="btn fchip-row" onClick={() => { setOpen(false); m.onClick(); }}>{m.label}</button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
