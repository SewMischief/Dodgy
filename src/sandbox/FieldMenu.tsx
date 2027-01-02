import { Children, createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import type { LayoutSummary } from '../lib/store';
import { savedWhen } from '../components/LayoutsScreen';
import { OPTIONS, type WalkItem, type WalkSection } from '../components/WalkColumn';
import FieldThumb from './FieldThumb';
import { DM_ICON, DodgyButton, DodgyShared, HomeBubble, MenuNews, useMenuCloser, type Fold, type FoldProps, type PageItem } from '../components/DodgyMenu';
import type { FieldMenuStore } from './fieldMenuStore';
import type { SandboxMode } from './store';
import { arrangeMenu, type ArrangedMenu } from './arrangeMenu';
import { mergeAdds } from '../lib/walkGrow';
import { PageUp } from '../components/PageHead';
import { ModeBubbles, UndoCircles, type FieldList } from './FieldChips';
import { SOLO } from '../lib/solo';

export { makeFieldMenuStore } from './fieldMenuStore';

/**
 * The field's one menu (Goldy's pick Menu-D, Dec 17; a drop-down from the Dodgy logo since Dec 19): the round
 * Dodgy button at the top left drops it down, with the field still showing beside it. The order is the same in Build,
 * Walk, and Plan (Goldy, Dec 22): the field (Switch layout has the others, New field, and Rename), Overhead View, Show Layers,
 * Options, then Underlay and Field settings (Build only), Save or send, App settings, and last,
 * breakouts to play (Goldy, Jan 1).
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

/** A page that takes the menu's card over while it's open. The field stays live beside it. */
export interface MenuPage {
  title: string;
  /** Where ‹ goes back to. */
  back: string;
  onBack: () => void;
  /** The menu closed, so this did too. */
  close: () => void;
  body: ReactNode;
}

export interface FieldMenuProps {
  page?: MenuPage;
  /** Undo for what that page does, in its usual corner. */
  pageUndo?: Parameters<typeof UndoCircles>[0]['undo'];
  id: string;
  name: string;
  up?: FieldList['up'];
  fields: LayoutSummary[];
  onPick: (id: string) => void;
  onNew: () => void;
  onAll: () => void;
  onRename: () => void;
  onSend: () => void;
  /** 2D ⇄ 3D, when this view can switch: a round button at the bottom right. */
  view?: { is3d: boolean; onSwitch: () => void };
  /** Build only: the field settings (snap, colors, codes), folded. */
  settings: ReactNode;
  /** Build only: the underlay (field photo), folded above the field settings. */
  underlay?: ReactNode;
  /** Build only, under Field settings: delete this field (an example starts over instead). Asks first. */
  onRemove?: { label: string; ask: () => void };
  /** In Plan, + Lane, + Bounce, and + Breakout also sit on the field, not only in this menu (FD-R3). */
  mode: SandboxMode;
  /** Not in Field Day: team notes, breakouts to play, and an event's details. */
  acts?: PageItem[];
}

export function FieldMenu(p: FieldMenuProps) {
  const [open, setOpen] = useState(false);
  useMenuCloser(() => setOpen(false));
  // This menu IS the Dodgy menu on a field, with App settings at the bottom, in Dodgy and Field Day alike.
  useEffect(() => {
    document.documentElement.dataset.fieldmenu = '';
    return () => {
      delete document.documentElement.dataset.fieldmenu;
    };
  }, []);
  // Closing the menu closes its page, which gives the field its usual taps back.
  const page = useRef(p.page);
  page.current = p.page;
  useEffect(() => {
    if (open) return () => page.current?.close();
  }, [open]);
  const store = useContext(FieldMenuContext);
  const raw = useSyncExternalStore(store?.subscribe ?? noSub, store?.get ?? none);
  const menu = arrangeMenu(raw, p.mode);
  const planBar = p.mode === 'plan';
  return (
    <>
      <DodgyButton onClick={() => setOpen(!open)} open={open} label={'Menu for ' + p.name} />
      {!open && !menu.weather && (planBar || p.view) && (
        <div className={'fm-plan' + (planBar && !p.view?.is3d ? ' flat' : '')} role="group" aria-label="Plan tools">
          {p.view && <DimButton is3d={p.view.is3d} onSwitch={p.view.onSwitch} />}
          {planBar && <PlanBar />}
        </div>
      )}
      {open && <FieldSheet {...p} menu={menu} onClose={() => setOpen(false)} />}
      {!open && menu.weather && <WeatherCard onDone={menu.weather.close}>{menu.weather.panel}</WeatherCard>}
    </>
  );
}

/**
 * Weather, open: a small card at the bottom instead of a panel in the menu, so the field stays in view while the sun
 * moves (Goldy, Dec 22: "the menu covers the whole screen (phones), so i can't adjust the sun effectively").
 */
function WeatherCard({ onDone, children }: { onDone: () => void; children: ReactNode }) {
  return (
    <div className="fm-weather" role="dialog" aria-label="Weather">
      <b className="fm-weather-h">Sun</b>
      <button className="fm-weather-done" onClick={onDone}>Done</button>
      {children}
    </div>
  );
}

function FieldSheet({ id, name, up, fields, onPick, onNew, onAll, onRename, onSend, settings, underlay, onRemove, mode, acts, page, pageUndo, menu, onClose }: FieldMenuProps & { menu: ArrangedMenu; onClose: () => void }) {
  const [switching, setSwitching] = useState(false);
  const [fold, setFold] = useState<Fold>(() => openingFold(menu.sections));
  const then = (fn: () => void) => () => {
    onClose();
    fn();
  };
  const row = (key: string, title: string, body: ReactNode) => (
    <>
      <button className="fm-fold" onClick={() => setFold(fold === key ? null : key)} aria-expanded={fold === key}>
        <b>{title}</b>
        <span className={fold === key ? 'up' : ''}>{DM_ICON.down}</span>
      </button>
      {fold === key && <div className="fm-settings">{body}</div>}
    </>
  );
  const tiles = (list: PageItem[] = [], end = '') => list.length > 0 && (
    <div className={'fm-acts' + end}>
      {list.map((it) => (
        <button key={it.key} className="fm-act" onClick={it.page ? it.onClick : then(it.onClick)}>
          {it.icon}
          {it.label}
        </button>
      ))}
    </div>
  );
  if (page)
    return (
      <div className="fm-backdrop through">
        <div className="fm-bar" />
        <HomeBubble onClose={onClose} />
        <ModeBubbles onClose={onClose} />
        {pageUndo && <UndoCircles undo={pageUndo} />}
        <div className="fm-sheet fm-one" data-mode={mode} role="dialog" aria-label={page.title}>
          <div className="fm-field">
            <span className="fm-name"><b>{page.title}</b></span>
            <button className="fm-link" onClick={page.onBack}>‹ {page.back}</button>
          </div>
          {page.body}
        </div>
      </div>
    );
  return (
    <div className="fm-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="fm-bar" />
      <HomeBubble onClose={onClose} />
      <ModeBubbles onClose={onClose} />
      <div className="fm-sheet fm-one" data-mode={mode} role="dialog" aria-label="Field menu">
        <MenuNews from={{ id, name }} onClose={onClose} />
        <div className="fm-field fm-where">
          <button className="fm-pick" onClick={() => setSwitching(!switching)} aria-expanded={switching}>
            <span className="fm-name">
              <b>{name}</b>
              <small>{switching ? 'Close' : 'Switch layout'}</small>
            </span>
            <span className={'fm-pick-arrow' + (switching ? ' up' : '')}>{DM_ICON.down}</span>
          </button>
          {up && <PageUp to={up.to} onClick={up.go} />}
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
              <button className="btn" onClick={then(onNew)}>New field</button>
              <button className="btn" onClick={onRename}>Rename</button>
              <button className="btn" onClick={then(onAll)}>All fields</button>
            </div>
          </div>
        )}

        {tiles(acts?.filter((it) => it.key !== 'play'))}

        <ArrangedSections menu={menu} fold={fold} onFold={setFold} onClose={onClose} />

        {underlay && row('underlay', SOLO ? 'Trace a picture' : 'Underlay', underlay)}
        {mode === 'make' && row('settings', 'Field settings', (
          <>
            {settings}
            {onRemove && <button className="fm-remove danger-text" onClick={onRemove.ask}>{onRemove.label}</button>}
          </>
        ))}
        <button className="fm-fold" onClick={onSend}>
          <b>Save or send</b>
          <span>{DM_ICON.send}</span>
        </button>
        <DodgyShared onClose={onClose} fold={fold} onFold={setFold} />
        {tiles(acts?.filter((it) => it.key === 'play'), ' end')}
      </div>
    </div>
  );
}

/** Overhead View, then the view's sections. */
function ArrangedSections({ menu: { top, sections, weather }, onClose, ...fold }: { menu: ArrangedMenu; onClose: () => void } & FoldProps) {
  const then = (fn: () => void) => () => {
    onClose();
    fn();
  };
  // Weather opens as its own card, so the menu gets out of its way.
  const shown = weather ? sections : sections.map((s) => ({ ...s, items: s.items.map((i) => (i.key === 'weather' ? { ...i, onClick: then(i.onClick) } : i)) }));
  return (
    <>
      {top && (
        <button className={'fm-li fm-top' + (top.on ? ' on' : '')} onClick={then(top.onClick)} aria-pressed={top.on}>
          <span className="fm-tile-ic">{top.icon}</span>
          <span>{top.label}</span>
        </button>
      )}
      <MenuSections sections={shown} {...fold} onClose={onClose} />
    </>
  );
}

/** The menu opens with its first group (usually Show Layers) unfolded; the rest stay folded until opened. */
const FIRST_FOLD = 'first';
/** ...or, while Shot sim's card is open, to that card, so a look at the field and back is one tap. */
const openingFold = (sections: WalkSection[]): string => {
  const s = sections.find((x) => x.card);
  return s ? 'sec:' + s.title : FIRST_FOLD;
};

/**
 * The view's options in the drop-down: Show Layers and Options each fold, one
 * open at a time with Field settings and App settings (Goldy, Dec 19). Layers are full-width rows, each with a small + to add
 * one (Goldy's pick Exp-P); Options are a row of icon tiles.
 */
function MenuSections({ sections, onClose, fold, onFold }: { sections: WalkSection[]; onClose: () => void } & FoldProps) {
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
        .map((s) => ({ ...s, extra: Children.toArray(s.extra) }))
        .filter((s) => s.items.length > 0 || s.extra.length > 0)
        .map((s, n) => {
          const rows = s.items.filter((it) => merged.adds.has(it));
          const rest = s.items.filter((it) => !merged.adds.has(it));
          const key = 'sec:' + s.title;
          const open = fold === key || (fold === FIRST_FOLD && n === 0);
          const tiles = (
            <div className={s.title === OPTIONS ? 'fm-grid fm-icons' : 'fm-list'}>
              {rest.map((it) => (
                <button key={it.key} className={(s.title === OPTIONS ? 'fm-tile' : 'fm-li') + (it.on ? ' on' : '')} onClick={tap(it)} disabled={it.disabled} aria-pressed={it.on === undefined ? undefined : it.on}>
                  <span className="fm-tile-ic" style={it.color && it.on ? { color: it.color } : undefined}>{it.icon}</span>
                  <span>{it.label}</span>
                </button>
              ))}
            </div>
          );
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
              {open && rest.length > 0 && (s.card ? <div className="fm-split">{tiles}{s.card.body}</div> : tiles)}
              {open && s.card?.below}
              {open && s.extra.length > 0 && <div className="fm-extra">{s.extra}</div>}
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
