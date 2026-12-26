import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import PlayIcon from '../components/PlayIcon';
import type { LayoutSummary } from '../lib/store';
import type { SandboxMode } from './store';
import { RedoIcon, UndoIcon } from '../components/UndoIcon';
import { SECTION_ICON } from '../lib/sectionIcons';

/** What the field menu needs from Fields: the other fields and how to open them. */
export interface FieldList {
  fields: LayoutSummary[];
  onPick: (id: string) => void;
  onNew: () => void;
  onAll: () => void;
  /** Deletes the open field (or starts an example over), after the "are you sure". Not for an event's field. */
  onRemove?: () => void;
  /** The open field is one of Field Day's built-in examples. */
  example: boolean;
  /** The open field belongs to an event: it locks once saved, keeps its details, and Walk never moves its bunkers. */
  event?: boolean;
}

/** The field's modes, handed to the Dodgy menu: Build, Walk, and Plan bubble out beside the logo (Goldy, Dec 19). */
interface Modes {
  mode: SandboxMode;
  onMode: (m: SandboxMode) => void;
  onPlay?: () => void;
}
let modes: Modes | null = null;
const modeSubs = new Set<() => void>();
const setModes = (m: Modes | null) => {
  modes = m;
  modeSubs.forEach((f) => f());
};

/** Where bubble slot `n` sits: slot 0 is Home, beside the logo. */
export const bubbleLeft = (n: number) => `calc(env(safe-area-inset-left) + 72px + ${n} * var(--dm-step, 64px))`;

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
/** Modern one-color icons (Goldy, Dec 19): a hammer for Build, steps for Walk, a clipboard for Plan. */
export const MODE_ICON = {
  make: (
    <svg viewBox="0 0 24 24" {...S} aria-hidden="true">
      <path d="M14 4l6 6-2.5 2.5-6-6zM11.5 6.5L4 14l2 2 7.5-7.5M6 16l-2 4 4-2" />
    </svg>
  ),
  walk: (
    <svg viewBox="0 0 24 24" {...S} aria-hidden="true">
      <path d="M8 3.5c1.6 0 2.4 1.6 2.2 3.6l-.3 3.4c-.1 1.1-1 1.9-2.1 1.8-1.1 0-1.9-1-1.8-2.1l.3-3.6C6.5 4.9 6.8 3.5 8 3.5zM7 15h3l-.2 2.2a1.5 1.5 0 0 1-3 0z" />
      <path d="M16 8.5c1.2 0 1.5 1.4 1.7 3.1l.3 3.6c.1 1.1-.7 2.1-1.8 2.1-1.1.1-2-.7-2.1-1.8l-.3-3.4c-.2-2 .6-3.6 2.2-3.6zM14.2 19.5h3l-.2 1a1.5 1.5 0 0 1-2.9 0z" />
    </svg>
  ),
  plan: SECTION_ICON.plan,
};

/** One round button in the logo's row. */
export interface Bubble {
  key: string;
  icon: ReactNode;
  label: string;
  on: boolean;
  go: () => void;
}

/**
 * Round buttons like the logo, in a row after Home while the menu is open: Fields' modes, and the pages inside Prep,
 * Live, and Review (Goldy, Dec 26: "Make the top stuff come out of the dodgy menu, sideways").
 * Slots are spaced by --dm-step, which shrinks on narrow phones so the row always fits
 * (review RV1, Dec 22: on an iPhone the Play bubble ran off the screen and over Undo).
 */
export function Bubbles({ list, onClose }: { list: Bubble[]; onClose: () => void }) {
  return (
    <>
      {list.map((b, i) => (
        <button
          key={b.key}
          className={'dm-bubble' + (b.on ? ' on' : '')}
          style={{ left: bubbleLeft(1 + i), animationDelay: i * 30 + 'ms' }}
          onClick={() => {
            onClose();
            b.go();
          }}
          aria-pressed={b.on}
        >
          {b.icon}
          <small>{b.label}</small>
        </button>
      ))}
    </>
  );
}

/** Build, Walk, and Plan (and Play in Dodgy). */
export function ModeBubbles({ onClose }: { onClose: () => void }) {
  const m = useSyncExternalStore(
    (f) => {
      modeSubs.add(f);
      return () => modeSubs.delete(f);
    },
    () => modes,
  );
  if (!m) return null;
  const mode = (key: SandboxMode, label: string): Bubble => ({ key, icon: MODE_ICON[key], label, on: m.mode === key, go: () => m.mode !== key && m.onMode(key) });
  const list = [mode('make', 'Build'), mode('walk', 'Walk'), mode('plan', 'Plan')];
  if (m.onPlay) list.push({ key: 'play', icon: <PlayIcon size={20} />, label: 'Play', on: false, go: m.onPlay });
  return <Bubbles list={list} onClose={onClose} />;
}

/**
 * The mode chip: what the view needs right now (undo, redo), then ⋯. Build, Walk, Plan, and Play moved into the
 * Dodgy menu (Goldy, Dec 19: "put the build/walk/plan switcher (top right) into the dodgy menu").
 */
export function ModeChip({ mode, onMode, onPlay, children, onMore, menu }: {
  mode: SandboxMode;
  onMode: (m: SandboxMode) => void;
  /** Play: opens the game on this field. */
  onPlay?: () => void;
  children?: ReactNode;
  /** ⋯ opens the view's own More sheet... */
  onMore?: () => void;
  /** ...or this short list. */
  menu?: Array<{ label: string; onClick: () => void }>;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setModes({ mode, onMode, onPlay });
  });
  useEffect(() => () => setModes(null), []);
  if (!children && !onMore && !menu) return null;
  return (
    <div className="fchip fchip-mode">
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

/**
 * Undo and Redo as round buttons in the top right (Goldy, Dec 20): matte red Undo, the size of the Dodgy logo and
 * ringed like it; green Redo shows up below it only after something is undone.
 */
export function UndoCircles({ undo }: { undo: { can: boolean; canRedo: boolean; undo: () => void; redo: () => void } }) {
  return (
    <div className="ur-circles">
      <button className="ur-c undo" onClick={undo.undo} disabled={!undo.can} aria-label="Undo"><UndoIcon size={28} /></button>
      {undo.canRedo && <button className="ur-c redo" onClick={undo.redo} aria-label="Redo"><RedoIcon size={28} /></button>}
    </div>
  );
}
