import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { LayoutSummary } from '../lib/store';
import { savedWhen } from '../components/LayoutsScreen';
import { GuideLauncher } from '../components/Guide';
import type { WalkItem, WalkSection } from '../components/WalkColumn';
import FieldThumb from './FieldThumb';
import { DodgyButton, DodgyNavContext, DodgyShared } from '../components/DodgyMenu';
import type { FieldMenuStore } from './fieldMenuStore';

export { makeFieldMenuStore } from './fieldMenuStore';

/**
 * The field's one menu (Goldy's pick Menu-D, Dec 17): a round button at the top left opens a sheet from the
 * bottom, in thumb reach, with the field still showing above it. It holds what used to be three menus: the
 * field chip (your fields, new, rename, guide), the Options card (what shows, what to draw, view tools), and ⋯
 * (save or send, 2D/3D, and the field settings, folded at the bottom).
 *
 * The 2D field and the 3D walk each still build their own options; on Fields they hand them here instead of
 * showing their own floating card (see WalkColumn).
 */

export const FieldMenuContext = createContext<FieldMenuStore | null>(null);

/** Hands a view's options to the field menu while it's open. Returns true when there is a field menu to hand them to. */
export function useFieldMenuSections(owner: string, sections: WalkSection[]): boolean {
  const store = useContext(FieldMenuContext);
  // Every draw hands over the newest options (their on/off states change as you tap).
  useEffect(() => {
    store?.set(owner, sections);
  });
  useEffect(() => () => store?.set(owner, null), [store, owner]);
  return !!store;
}

export interface FieldMenuProps {
  id: string;
  name: string;
  fields: LayoutSummary[];
  onPick: (id: string) => void;
  onNew: () => void;
  onAll: () => void;
  onRename: () => void;
  onSend: () => void;
  /** 2D ⇄ 3D, when this view can switch. */
  view?: { is3d: boolean; onSwitch: () => void };
  /** The field settings (snap, colors, codes), folded at the bottom. */
  settings: ReactNode;
}

export function FieldMenu(p: FieldMenuProps) {
  const [open, setOpen] = useState(false);
  const [guide, setGuide] = useState(false);
  // In Dodgy this menu IS the Dodgy menu on Fields: the Dodgy button, plus Go to and More at the bottom.
  // Field Day (no Dodgy menu) keeps the plain round button.
  const inDodgy = !!useContext(DodgyNavContext);
  useEffect(() => {
    if (!inDodgy) return;
    document.documentElement.dataset.fieldmenu = '';
    return () => {
      delete document.documentElement.dataset.fieldmenu;
    };
  }, [inDodgy]);
  return (
    <>
      {inDodgy ? (
        <DodgyButton onClick={() => setOpen(true)} open={open} label={'Menu for ' + p.name} />
      ) : (
        <button className="fm-btn" onClick={() => setOpen(true)} aria-label={'Menu for ' + p.name} aria-expanded={open}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h10" />
          </svg>
        </button>
      )}
      {open && <FieldSheet {...p} onClose={() => setOpen(false)} onGuide={() => { setOpen(false); setGuide(true); }} />}
      <GuideLauncher open={guide} onClose={() => setGuide(false)} />
    </>
  );
}

function FieldSheet({ id, name, fields, onPick, onNew, onAll, onRename, onSend, view, settings, onClose, onGuide }: FieldMenuProps & { onClose: () => void; onGuide: () => void }) {
  const store = useContext(FieldMenuContext);
  const sections = useSyncExternalStore(store?.subscribe ?? noSub, store?.get ?? none);
  const [switching, setSwitching] = useState(false);
  const [more, setMore] = useState(false);
  const me = fields.find((f) => f.id === id);
  const then = (fn: () => void) => () => {
    onClose();
    fn();
  };
  // A tile that turns something on or off stays here; one that starts something (draw, slide) closes the menu.
  const tap = (it: WalkItem) => () => {
    if (it.on === undefined) onClose();
    it.onClick();
  };
  return (
    <div className="fm-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="fm-sheet" role="dialog" aria-label="Field menu">
        <div className="fm-handle" aria-hidden />
        <div className="fm-field">
          <span className="fm-thumb"><FieldThumb id={id} /></span>
          <span className="fm-name">
            <b>{name}</b>
            <small>{me ? `${me.count} bunkers · ` : ''}saved by itself</small>
          </span>
          <button className="fm-link" onClick={() => setSwitching(!switching)} aria-expanded={switching}>
            {switching ? 'Close' : 'Switch'}
            <svg viewBox="0 0 24 24" aria-hidden="true" className={switching ? 'up' : ''}><path d="M9 6l6 6-6 6" /></svg>
          </button>
        </div>

        {switching && (
          <div className="fm-switch">
            {fields.filter((f) => f.id !== id).map((f) => (
              <button key={f.id} className="fm-other" onClick={then(() => onPick(f.id))}>
                <span className="fm-thumb small"><FieldThumb id={f.id} /></span>
                <span className="fm-name">
                  <b>{f.name}</b>
                  <small>{savedWhen({ savedAt: f.updatedAt })}</small>
                </span>
              </button>
            ))}
            <div className="fm-row2">
              <button className="btn" onClick={then(onAll)}>All fields</button>
              <button className="btn" onClick={then(onRename)}>Rename this field</button>
            </div>
          </div>
        )}

        <div className="fm-acts">
          <button className="fm-act" onClick={then(onNew)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
            New field
          </button>
          <button className="fm-act" onClick={then(onSend)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5" /><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" /></svg>
            Save or send
          </button>
          {view ? (
            <button className="fm-act" onClick={then(view.onSwitch)}>
              {view.is3d ? (
                <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M4 12h16M12 4v16" /></svg>
              ) : (
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l9 5v10l-9 5-9-5V7z" /><path d="M12 22V12M21 7l-9 5-9-5" /></svg>
              )}
              {view.is3d ? '2D view' : '3D view'}
            </button>
          ) : (
            <button className="fm-act" onClick={onGuide}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6M12 17h0" /></svg>
              Guide
            </button>
          )}
        </div>

        {sections
          .filter((s) => s.items.length > 0 || s.extra)
          .map((s) => (
            <section key={s.title} className="fm-sec">
              <h3>{s.title === 'Show' ? 'Show on the field' : s.title}</h3>
              {s.items.length > 0 && (
                <div className="fm-grid">
                  {s.items.map((it) => (
                    <button key={it.key} className={'fm-tile' + (it.on ? ' on' : '')} onClick={tap(it)} disabled={it.disabled} aria-pressed={it.on === undefined ? undefined : it.on}>
                      <span className="fm-tile-ic" style={it.color && it.on ? { color: it.color } : undefined}>{it.icon}</span>
                      <span>{it.label}</span>
                    </button>
                  ))}
                </div>
              )}
              {s.extra && <div className="fm-extra">{s.extra}</div>}
            </section>
          ))}

        <button className="fm-fold" onClick={() => setMore(!more)} aria-expanded={more}>
          <span>
            <b>Field settings</b>
            <small>Snap, bunker colors, bunker codes{view ? '' : ', guide'}</small>
          </span>
          <svg viewBox="0 0 24 24" aria-hidden="true" className={more ? 'up' : ''}><path d="M6 9l6 6 6-6" /></svg>
        </button>
        {more && (
          <div className="fm-settings">
            {settings}
            {view && <button className="btn" onClick={onGuide}>? Guide</button>}
          </div>
        )}
        <DodgyShared onClose={onClose} />
      </div>
    </div>
  );
}

const noSub = () => () => {};
const none = (): WalkSection[] => [];
