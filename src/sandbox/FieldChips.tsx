import { useState, type ReactNode } from 'react';
import PlayIcon from '../components/PlayIcon';
import type { LayoutSummary } from '../lib/store';
import { savedWhen } from '../components/LayoutsScreen';
import { GuideLauncher } from '../components/Guide';
import ShoePrints from '../components/ShoePrints';
import FieldThumb from './FieldThumb';
import type { SandboxMode } from './store';

/** What the field chip needs from The Field screen: the other fields and how to open them. */
export interface FieldList {
  fields: LayoutSummary[];
  onPick: (id: string) => void;
  onNew: () => void;
  onAll: () => void;
}

/**
 * The Field's two small chips (Goldy's pick B, Dec 13): they replace the side list and the top bar, so the
 * field gets nearly the whole screen. This is the left one: the field's name, and a tap opens your fields,
 * New, All fields, Rename, and the guide.
 */
export function FieldChip({ id, name, list, onRename }: { id: string; name: string; list: FieldList; onRename: () => void }) {
  const [open, setOpen] = useState(false);
  const [guide, setGuide] = useState(false);
  const pick = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };
  return (
    <>
      <button className={'fchip fchip-field' + (open ? ' on' : '')} onClick={() => setOpen(!open)} aria-expanded={open} aria-label={name + ', your fields'}>
        <span className="fchip-ic" aria-hidden>☰</span>
        <span className="fchip-name">
          <b>{name}</b>
          <small>✓ Saved</small>
        </span>
        <span className="fchip-caret" aria-hidden>▾</span>
      </button>
      {open && (
        <>
          <div className="fchip-catch" onPointerDown={() => setOpen(false)} />
          <div className="fchip-menu" role="menu" aria-label="Your fields">
            <div className="ev-kicker">Your fields</div>
            <div className="fchip-list">
              {list.fields.map((f) => (
                <button key={f.id} role="menuitem" className={'sb-item' + (f.id === id ? ' on' : '')} onClick={pick(() => list.onPick(f.id))}>
                  <FieldThumb id={f.id} />
                  <span>
                    <b>{f.name}</b>
                    <span className="muted small">{f.id === id ? 'Open now' : savedWhen({ savedAt: f.updatedAt })}</span>
                  </span>
                </button>
              ))}
            </div>
            <button role="menuitem" className="btn fchip-row fchip-new" onClick={pick(list.onNew)}>+ New field</button>
            <button role="menuitem" className="btn fchip-row" onClick={pick(list.onAll)}>All fields ›</button>
            <hr />
            <button role="menuitem" className="btn fchip-row" onClick={pick(onRename)}>🏷️ Rename</button>
            <button role="menuitem" className="btn fchip-row" onClick={pick(() => setGuide(true))}>? Guide</button>
          </div>
        </>
      )}
      <GuideLauncher open={guide} onClose={() => setGuide(false)} />
    </>
  );
}

/**
 * The right chip: Make, Walk, Plan, and Play (Goldy, Dec 15), then whatever the view needs right now (undo,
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
      <button className="btn fchip-more" onClick={() => (onMore ? onMore() : setOpen(!open))} aria-label="More" aria-expanded={open}>⋯</button>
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
