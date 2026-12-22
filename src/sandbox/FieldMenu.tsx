import { createContext, useContext, useEffect, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import type { LayoutSummary } from '../lib/store';
import { savedWhen } from '../components/LayoutsScreen';
import { GuideLauncher } from '../components/Guide';
import { OPTIONS, type WalkItem, type WalkSection } from '../components/WalkColumn';
import FieldThumb from './FieldThumb';
import { DM_ICON, DodgyButton, DodgyNavContext, DodgyShared, FieldDayShared, HomeBubble, type Fold, type FoldProps } from '../components/DodgyMenu';
import type { FieldMenuStore } from './fieldMenuStore';
import { mergeAdds } from '../lib/walkGrow';
import { ModeBubbles } from './FieldChips';

export { makeFieldMenuStore } from './fieldMenuStore';

/**
 * The field's one menu (Goldy's pick Menu-D, Dec 17; a drop-down from the Dodgy logo since Dec 19): the round
 * Dodgy button at the top left drops it down, with the field still showing beside it. It holds what used to be three menus: the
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
  /** 2D ⇄ 3D, when this view can switch: a round button at the bottom right. */
  view?: { is3d: boolean; onSwitch: () => void };
  /** The field settings (snap, colors, codes), folded at the bottom. */
  settings: ReactNode;
  /** Build only: the underlay (field photo), folded above the field settings. */
  underlay?: ReactNode;
  /** Build only: delete this field (an example starts over instead). Asks first. */
  onRemove?: { label: string; ask: () => void };
  /** Plan is open: its + Lane, + Bounce, and + Breakout also sit on the field, not only in this menu (FD-R3). */
  planBar?: boolean;
}

export function FieldMenu(p: FieldMenuProps) {
  const [open, setOpen] = useState(false);
  const [guide, setGuide] = useState(false);
  // In Dodgy this menu IS the Dodgy menu on Fields, with Other at the bottom; Field Day gets its own Other.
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
      {/* The Dodgy logo button, in Field Day too (Goldy, Dec 18: "Put the dodgy logo menu back. On fieldday"). */}
      <DodgyButton onClick={() => setOpen(!open)} open={open} label={'Menu for ' + p.name} />
      {!open && (p.planBar || p.view) && (
        <div className={'fm-plan' + (p.planBar && !p.view?.is3d ? ' flat' : '')} role="group" aria-label="Plan tools">
          {p.view && <DimButton is3d={p.view.is3d} onSwitch={p.view.onSwitch} />}
          {p.planBar && <PlanBar />}
        </div>
      )}
      {open && <FieldSheet {...p} onClose={() => setOpen(false)} onGuide={() => { setOpen(false); setGuide(true); }} />}
      <GuideLauncher open={guide} onClose={() => setGuide(false)} />
    </>
  );
}

function FieldSheet({ id, name, fields, onPick, onNew, onAll, onRename, onSend, view, settings, underlay, onRemove, onClose, onGuide }: FieldMenuProps & { onClose: () => void; onGuide: () => void }) {
  const store = useContext(FieldMenuContext);
  const sections = useSyncExternalStore(store?.subscribe ?? noSub, store?.get ?? none);
  const [switching, setSwitching] = useState(false);
  const [fold, setFold] = useState<Fold>(FIRST_FOLD);
  const me = fields.find((f) => f.id === id);
  const inDodgy = !!useContext(DodgyNavContext);
  const then = (fn: () => void) => () => {
    onClose();
    fn();
  };
  return (
    <div className="fm-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <HomeBubble onClose={onClose} onHome={onAll} />
      <ModeBubbles first={1} onClose={onClose} />
      <div className="fm-sheet" role="dialog" aria-label="Field menu">
        <div className="fm-field">
          <span className="fm-thumb"><FieldThumb id={id} /></span>
          <span className="fm-name">
            <b>{name}</b>
            <small>{me ? <span className="fm-count">{me.count} bunkers · </span> : null}saved on this device</small>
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
          <button className="fm-act" onClick={onGuide}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6M12 17h0" /></svg>
            Guide
          </button>
        </div>

        <MenuSections sections={sections} fold={fold} onFold={setFold} onClose={onClose} />

        {underlay && (
          <button className="fm-fold" onClick={() => setFold(fold === 'underlay' ? null : 'underlay')} aria-expanded={fold === 'underlay'}>
            <span>
              <b>Underlay</b>
              <small>A field photo under the field, to trace bunkers</small>
            </span>
            <svg viewBox="0 0 24 24" aria-hidden="true" className={fold === 'underlay' ? 'up' : ''}><path d="M6 9l6 6 6-6" /></svg>
          </button>
        )}
        {underlay && fold === 'underlay' && <div className="fm-settings">{underlay}</div>}
        <button className="fm-fold" onClick={() => setFold(fold === 'settings' ? null : 'settings')} aria-expanded={fold === 'settings'}>
          <span>
            <b>Field settings</b>
            <small>Snap, bunker colors, and bunker codes</small>
          </span>
          <svg viewBox="0 0 24 24" aria-hidden="true" className={fold === 'settings' ? 'up' : ''}><path d="M6 9l6 6 6-6" /></svg>
        </button>
        {fold === 'settings' && (
          <div className="fm-settings">
            {settings}
          </div>
        )}
        {onRemove && (
          <button className="fm-fold fm-remove danger-text" onClick={then(onRemove.ask)}>
            <b>{onRemove.label}</b>
          </button>
        )}
        {/* Dodgy's Go to and More; Field Day (no Dodgy menu) gets its own More: Theme, font, Guide, Refresh site. */}
        {inDodgy ? <DodgyShared onClose={onClose} fold={fold} onFold={setFold} /> : <FieldDayShared onClose={onClose} fold={fold} onFold={setFold} />}
      </div>
    </div>
  );
}

/** The menu opens with its first group (usually Show Layers) unfolded; the rest stay folded until opened. */
export const FIRST_FOLD = 'first';

/**
 * The view's options in the drop-down (Fields, and Plan and Review in Dodgy): Show Layers and Options each fold, one
 * open at a time with Field settings and Other (Goldy, Dec 19). Layers are full-width rows, each with a small + to add
 * one (Goldy's pick Exp-P); Options are a row of icon tiles.
 */
export function MenuSections({ sections, onClose, fold, onFold }: { sections: WalkSection[]; onClose: () => void } & FoldProps) {
  const merged = mergeAdds(sections);
  // A tile that turns something on or off stays here; one that starts something (draw, slide) closes the menu.
  const tap = (it: WalkItem) => () => {
    if (it.on === undefined) onClose();
    it.onClick();
  };
  return (
    <>
      {sections
        .map((s, n) => (n === merged.drawAt ? { ...s, items: merged.leftover } : s))
        .filter((s) => s.items.length > 0 || s.extra)
        .map((s, n) => {
          const rows = s.items.filter((it) => merged.adds.has(it));
          const rest = s.items.filter((it) => !merged.adds.has(it));
          const key = 'sec:' + s.title;
          const open = fold === key || (fold === FIRST_FOLD && n === 0);
          return (
            <section key={s.title} className="fm-sec">
              <button className="fm-fold fm-sec-fold" onClick={() => onFold?.(open ? null : key)} aria-expanded={open}>
                <b>{s.title}</b>
                <span className={open ? 'up' : ''}>{DM_ICON.down}</span>
              </button>
              {open && rows.length > 0 && (
                <div className="fm-rows">
                  {rows.map((it) => {
                    const add = merged.adds.get(it)!;
                    return (
                      <div key={it.key} className="fm-row" style={it.color ? ({ '--c': it.color } as CSSProperties) : undefined}>
                        <button className={'fm-tile' + (it.on ? ' on' : '')} onClick={tap(it)} disabled={it.disabled} aria-pressed={it.on}>
                          <span className="fm-tile-ic" style={it.color && it.on ? { color: it.color } : undefined}>{it.icon}</span>
                          <span>{it.label}</span>
                        </button>
                        <button className="fm-add" onClick={tap(add)} disabled={add.disabled} aria-label={'Add ' + add.label.replace(/^\+\s*/, '')}>
                          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v12M6 12h12" /></svg>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
              {open && rest.length > 0 && (
                <div className={s.title === OPTIONS ? 'fm-grid fm-icons' : 'fm-list'}>
                  {rest.map((it) => (
                    <button key={it.key} className={(s.title === OPTIONS ? 'fm-tile' : 'fm-li') + (it.on ? ' on' : '')} onClick={tap(it)} disabled={it.disabled} aria-pressed={it.on === undefined ? undefined : it.on}>
                      <span className="fm-tile-ic" style={it.color && it.on ? { color: it.color } : undefined}>{it.icon}</span>
                      <span>{it.label}</span>
                    </button>
                  ))}
                </div>
              )}
              {open && s.extra && <div className="fm-extra">{s.extra}</div>}
            </section>
          );
        })}
    </>
  );
}

const noSub = () => () => {};
const none = (): WalkSection[] => [];

/**
 * Plan's tools on the field itself (Field Day review FD-R3, Dec 19): Plan looked just like Walk, because + Lane,
 * + Bounce, and + Breakout lived only in the ☰ menu. While drawing or naming on the flat field, Done takes their place
 * (Field Day run-through A, Dec 22: the tools vanished and the only Done was folded inside the menu).
 */
function PlanBar() {
  const store = useContext(FieldMenuContext);
  const sections = useSyncExternalStore(store?.subscribe ?? noSub, store?.get ?? none);
  const { drawAt } = mergeAdds(sections);
  const done = drawAt < 0 && sections.flatMap((s) => s.items).find((it) => it.key === 'done');
  if (done)
    return (
      <button className="fm-plan-done" onClick={done.onClick}>
        {done.icon}
        <span>{done.label}</span>
      </button>
    );
  if (drawAt < 0) return null;
  return (
    <div className="fm-plan-tools">
      {sections[drawAt].items.map((it) => (
        <button key={it.key} className="fm-plan-add" onClick={it.onClick} disabled={it.disabled}>
          {it.icon}
          <span>{it.label.replace(/^\+\s*/, '')}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * 2D ⇄ 3D, bottom right where the player button was (Goldy, Dec 19). Build uses the same button for Overhead View,
 * its own top-down view.
 */
export function DimButton({ is3d, onSwitch, label }: { is3d: boolean; onSwitch: () => void; label?: string }) {
  return (
    <button className="fm-dim" onClick={onSwitch} aria-label={label ?? (is3d ? 'Switch to 2D' : 'Switch to 3D')}>
      <b>{is3d ? '2D' : '3D'}</b>
    </button>
  );
}
