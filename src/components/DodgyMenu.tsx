import { createContext, lazy, Suspense, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { clampOffset, loadOffset, saveOffset, type Offset } from '../lib/logoPos';
import { setHomeBg, setHomePicture, setHomeSlides, useHomeBg } from '../lib/homeBg';
import { useSlides } from '../slides/store';
import { ThemePop } from './PageTools';
import { GuideLauncher } from './Guide';
import { APP_VERSION } from '../lib/version';
import { homeEvent } from '../events/homeEvent';
import { isOver } from '../events/pick';
import type { DodgyEvent } from '../events/types';
import type { Place } from '../shell/modes';
import { Bubbles, type Bubble } from '../sandbox/FieldChips';
import { MenuPage } from './Sheet';
import ControlsPage from './ControlsPage';
import type { Settings } from '../lib/types';
import { PageUp } from './PageHead';
import { SECTION_ICON } from '../lib/sectionIcons';
import { APP_NAME, LIBRARY_PAGE, SOLO } from '../lib/solo';
import NoteButton from '../notes/NoteButton';
import { closeNote } from '../notes/box';
import type { NoteTo } from '../notes/all';
import { hasPlanNews, onPlanNews } from '../plans/gate';
import { updateNow, useUpdateWaiting, useWaitingRelease } from '../lib/update';
import { anyUnsaved, NOT_YET } from '../lib/wouldLose';

/** Dodgy's own, so public Field Day never ships it. */
const TeamNote = import.meta.env.MODE === 'field' ? null : lazy(() => import('./TeamNote'));
const PlanNews = import.meta.env.MODE === 'field' ? null : lazy(() => import('../plans/PlanNews'));
/** Quick notes are Dodgy's own too. */
const Note = import.meta.env.MODE === 'field' ? null : NoteButton;
/** What a note to Goldy calls the page it was sent from. */
const PAGE: Record<Place, string> = { start: 'Home', prep: 'Events', live: 'Scout', review: 'Review', library: 'Library', sandbox: 'Fields', rules: 'Rules', profile: 'Profile', team: 'Team' };

/**
 * The Dodgy menu (Goldy's pick from AC's outdoor package, Dec 18): one round Dodgy button, top left, is the whole
 * menu. It replaces the side bar (iPad) and tab bar (iPhone). Tapping it drops a narrow menu down from the logo
 * (Goldy, Dec 19: drop-down, not a swipe-up sheet): the event, this page's own items, and the rest folded under App settings.
 * Home is a round button beside the logo while it's open, then the pages of the section you're in (Goldy, Dec 26; they
 * were a row of tabs along the top). There's no switching sections from the menu.
 * Fields' own field menu (Menu-D) wears the same button and adds the same Go to and More (see FieldMenu).
 */

/** Where the menu can go. */
export type GoKey = 'start' | 'live' | 'review' | 'library' | 'rules' | 'profile' | 'events' | 'archive';

export interface DodgyNav {
  current: Place;
  go: (k: GoKey) => void;
  /** The pages inside Prep, Live, or Review, while in one. */
  tabs?: Bubble[];
  settings: Settings;
  onSettings: (p: Partial<Settings>) => void;
  /** Opens the page a note is kept on. */
  openNote?: (to: NoteTo) => void;
  /** Team plans, from the open field if there is one. Not in Field Day. */
  plans?: (get: boolean, from?: { id: string; name: string }) => void;
}
export const DodgyNavContext = createContext<DodgyNav | null>(null);

/** One of this page's own items in the menu. */
export interface PageItem {
  key: string;
  label: string;
  icon: ReactNode;
  onClick: () => void;
  /** Opens a pop-up, so the menu stays down and the pop-up slides in as its own page (see Sheet). */
  page?: boolean;
  /** One of the ways to look at this page (List, Tiles), shown together under View; or a full row for something seldom used. */
  as?: 'view' | 'row';
  /** The view in use, or a setting that's on. */
  on?: boolean;
  disabled?: boolean;
}

/* This page's items, handed to the menu while the page is open (the same way Fields hands its options to Menu-D). */
let pageItems: PageItem[] = [];
const subs = new Set<() => void>();
const setPageItems = (items: PageItem[]) => {
  pageItems = items;
  subs.forEach((f) => f());
};
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};
/** Hands this page's items to the Dodgy menu while the page is open. */
export function useDodgyItems(items: PageItem[] | null) {
  useEffect(() => {
    setPageItems(items ?? []);
  });
  useEffect(() => () => setPageItems([]), []);
}

/* The app's one menu, for a page that finished what was asked in it, or opened another page. */
const closers = new Set<() => void>();
export const closeDodgyMenu = () => closers.forEach((f) => f());
export function useMenuCloser(close: () => void) {
  useEffect(() => {
    closers.add(close);
    return () => void closers.delete(close);
  });
}

/* Field Day's Settings button (Home) opens this same menu, at App settings. */
const settingsOpeners = new Set<() => void>();
export const openSettings = () => settingsOpeners.forEach((f) => f());

/* Home's label (the event's name, or the default layout's, over the field): off by default (Goldy via AC: "I think it wastes space"). */
const LABEL = 'dodgy:home-label';
const labelSubs = new Set<() => void>();
export function useHomeLabel(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(
    (f) => {
      labelSubs.add(f);
      return () => labelSubs.delete(f);
    },
    () => localStorage.getItem(LABEL) === '1',
  );
  const set = (v: boolean) => {
    try {
      localStorage.setItem(LABEL, v ? '1' : '0');
    } catch {
      /* private mode */
    }
    labelSubs.forEach((f) => f());
  };
  return [on, set];
}

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const ic = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" {...S} aria-hidden="true">
    {d}
  </svg>
);
export const DM_ICON = {
  start: SECTION_ICON.home,
  live: SECTION_ICON.scout,
  review: SECTION_ICON.review,
  sandbox: SECTION_ICON.field,
  library: SECTION_ICON.library,
  rules: SECTION_ICON.rules,
  profile: SECTION_ICON.profile,
  theme: ic(<><circle cx="12" cy="12" r="9" /><path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor" /></>),
  refresh: ic(<><path d="M20 11a8 8 0 0 0-14.6-4.5M4 13a8 8 0 0 0 14.6 4.5" /><path d="M5 3v4h4M19 21v-4h-4" /></>),
  guide: ic(<><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 0 1 5 0c0 2-2.5 2-2.5 4M12 17h.01" /></>),
  controls: ic(<><circle cx="12" cy="12" r="4" /><path d="M9.5 5L12 2.5 14.5 5M9.5 19l2.5 2.5 2.5-2.5M5 9.5L2.5 12 5 14.5M19 9.5l2.5 2.5-2.5 2.5" /></>),
  note: ic(<><path d="M5 4h10l4 4v12H5z" /><path d="M8 12h8M8 16h6" /></>),
  play: ic(<path d="M7 4v16l13-8z" />),
  send: ic(<path d="M12 3v12M7 8l5-5 5 5M5 14v6h14v-6" />),
  lock: ic(<><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0" /></>),
  edit: ic(<path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" />),
  eye: ic(<><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>),
  more: ic(<><circle cx="5" cy="12" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="19" cy="12" r="1.4" /></>),
  down: ic(<path d="M6 9l6 6 6-6" />),
};

/** While the Dodgy is red, the menu's first rows say why: a new version (first, since a plan may need it), then newer plans. */
export function MenuNews({ from, onClose }: { from?: { id: string; name: string }; onClose: () => void }) {
  const nav = useContext(DodgyNavContext);
  const newPlans = useSyncExternalStore(onPlanNews, hasPlanNews);
  const version = useUpdateWaiting();
  const release = useWaitingRelease();
  const [step, setStep] = useState<'' | 'going' | 'stuck'>('');
  // It normally restarts within a second or two.
  useEffect(() => {
    if (step !== 'going') return;
    const t = setTimeout(() => setStep('stuck'), 8000);
    return () => clearTimeout(t);
  }, [step]);
  return (
    <>
      {version && (
        <button className="fm-news" disabled={step === 'going'} onClick={() => updateNow() && setStep('going')}>
          {DM_ICON.refresh}
          <span><b>{step === 'going' ? 'Updating…' : 'Update ' + APP_NAME}</b><small>{anyUnsaved() ? NOT_YET : step === 'stuck' ? `It didn’t restart. Close ${APP_NAME} all the way, and open it again.` : `${release || 'A new version'} is ready. ${APP_NAME} restarts.`}</small></span>
        </button>
      )}
      {PlanNews && newPlans && nav?.plans && (
        <Suspense fallback={null}>
          <PlanNews onOpen={(get) => { onClose(); nav.plans!(get, from); }} />
        </Suspense>
      )}
    </>
  );
}

/** The round Dodgy button. Fields' field menu uses it too. It turns red when there's a new version or a newer team plan. */
export function DodgyButton({ onClick, open, label = 'Dodgy menu' }: { onClick: () => void; open: boolean; label?: string }) {
  // Hold and drag to move it (Goldy's outdoor keepers, Dec 18); a tap still opens the menu, which opens from the corner,
  // so the button goes home while the menu is open.
  const newPlans = useSyncExternalStore(onPlanNews, hasPlanNews);
  const version = useUpdateWaiting();
  const red = newPlans || version;
  const [off, setOff] = useState<Offset>(loadOffset);
  const [dragging, setDragging] = useState(false);
  const hold = useRef<{ timer: number; x: number; y: number; ox: number; oy: number; moved: boolean } | null>(null);
  useEffect(() => () => window.clearTimeout(hold.current?.timer), []);
  const at = open ? { x: 0, y: 0 } : off;
  return (
    <>
    <button
      className={'dm-btn' + (dragging ? ' dragging' : '') + (red ? ' red' : '')}
      style={at.x || at.y ? { transform: `translate(${at.x}px, ${at.y}px)` } : undefined}
      onPointerDown={(e) => {
        if (open) return;
        const h = { timer: 0, x: e.clientX, y: e.clientY, ox: off.x, oy: off.y, moved: false };
        h.timer = window.setTimeout(() => {
          setDragging(true);
          (e.target as Element).setPointerCapture?.(e.pointerId);
        }, 450);
        hold.current = h;
      }}
      onPointerMove={(e) => {
        const h = hold.current;
        if (!h) return;
        if (!dragging) {
          // Moving before the hold is done is a scroll or a slip, not a drag.
          if (Math.hypot(e.clientX - h.x, e.clientY - h.y) > 10) window.clearTimeout(h.timer);
          return;
        }
        h.moved = true;
        setOff({ x: h.ox + e.clientX - h.x, y: h.oy + e.clientY - h.y });
      }}
      onPointerUp={() => {
        const h = hold.current;
        if (h) window.clearTimeout(h.timer);
        if (dragging) {
          const o = clampOffset(off, window.innerWidth, window.innerHeight);
          setOff(o);
          saveOffset(o);
        }
        setDragging(false);
      }}
      onPointerCancel={() => {
        window.clearTimeout(hold.current?.timer);
        hold.current = null;
        setDragging(false);
      }}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => {
        // A drag isn't a tap.
        const h = hold.current;
        hold.current = null;
        if (h?.moved) return;
        closeNote();
        onClick();
      }}
      aria-label={label + (version ? ', a new version is ready' : '') + (newPlans ? ', team plans need a look' : '')}
      aria-expanded={open}
    >
      <img src={import.meta.env.BASE_URL + 'app-icon.svg'} alt="" width={44} height={44} draggable={false} />
    </button>
    {Note && !open && <Note at={off} />}
    </>
  );
}

/** Which fold of the menu is open: one at a time (Goldy, Dec 19: "Auto-collapse the menus not being shown"). */
export type Fold = string | null;
export interface FoldProps {
  fold?: Fold;
  onFold?: (f: Fold) => void;
}

/**
 * The round Home button beside the logo, shown while the menu is open (Goldy, Dec 19: Home closest to the Dodgy).
 * Field Day's home is the fields shelf (Goldy, Dec 20: "I see b/w/p, but not home").
 */
export function HomeBubble({ onClose }: { onClose: () => void }) {
  const nav = useContext(DodgyNavContext);
  if (!nav) return null;
  const on = nav.current === 'start';
  const go = () => {
    onClose();
    nav.go('start');
  };
  return (
    <button className={'dm-bubble' + (on ? ' on' : '')} style={{ left: 'calc(env(safe-area-inset-left) + 72px)' }} onClick={go} aria-label="Home" aria-current={on ? 'page' : undefined}>
      {DM_ICON.start}
      <small>Home</small>
    </button>
  );
}

/** App settings (folded; Other until Dec 22): shared by the Dodgy menu and Fields' field menu, in Dodgy and Field Day alike (Goldy, Dec 24). */
export function DodgyShared({ onClose, fold, onFold }: { onClose: () => void } & FoldProps) {
  const nav = useContext(DodgyNavContext);
  const [theme, setTheme] = useState(false);
  const [controls, setControls] = useState(false);
  const [guide, setGuide] = useState(false);
  const [note, setNote] = useState(false);
  const [refresh, setRefresh] = useState<'idle' | 'busy' | 'offline' | 'unsaved'>('idle');
  if (!nav) return null;
  const go = (k: GoKey) => {
    onClose();
    nav.go(k);
  };
  const here = (k: GoKey) => k === nav.current || (k === 'start' && nav.current === 'prep');
  const tile = (k: GoKey, label: string) => (
    <button key={k} className={'fm-li' + (here(k) ? ' on' : '')} onClick={() => go(k)} aria-current={here(k) ? 'page' : undefined}>
      <span className="fm-tile-ic">{DM_ICON[k as keyof typeof DM_ICON]}</span>
      {label}
    </button>
  );
  const doRefresh = () => {
    setRefresh('busy');
    void import('../lib/refresh').then((r) => r.refreshSite()).then((res) => {
      if (res !== 'reloading') {
        setRefresh(res);
        window.setTimeout(() => setRefresh('idle'), 3000);
      }
    });
  };
  return (
    <>
      {!SOLO && (
        <button className="fm-fold" onClick={() => setNote(true)}>
          <b>Suggest or report</b>
          <span>{DM_ICON.note}</span>
        </button>
      )}
      {TeamNote && note && (
        <Suspense fallback={null}>
          <TeamNote page={PAGE[nav.current]} onClose={() => setNote(false)} />
        </Suspense>
      )}
      {/* No switching sections from menus (Goldy, Dec 19): go back Home, then in. Home is the round button by the
          logo; the rest folds under App settings, with only its arrow showing until it's opened. */}
      <button className="fm-fold dm-other" onClick={() => onFold?.(fold === 'other' ? null : 'other')} aria-expanded={fold === 'other'}>
        <b>App settings</b>
        <span className={fold === 'other' ? 'up' : ''}>{DM_ICON.down}</span>
      </button>
      {fold === 'other' && (
        <div className="fm-list dm-more">
          {LIBRARY_PAGE && tile('library', 'Library')}
          {tile('rules', 'Rules')}
          {tile('profile', 'Profile')}
          <button className="fm-li" onClick={() => setTheme(true)}>
            <span className="fm-tile-ic">{DM_ICON.theme}</span>
            Theme
          </button>
          <button className="fm-li" onClick={() => setControls(true)}>
            <span className="fm-tile-ic">{DM_ICON.controls}</span>
            Controls
          </button>
          <button className="fm-li" onClick={() => setGuide(true)}>
            <span className="fm-tile-ic">{DM_ICON.guide}</span>
            Guide
          </button>
          <button className="fm-li" onClick={doRefresh} disabled={refresh === 'busy'} title={'Get the newest ' + APP_NAME + ' (this one is ' + APP_VERSION + ')'}>
            <span className="fm-tile-ic">{DM_ICON.refresh}</span>
            {refresh === 'offline' ? 'No internet' : refresh === 'unsaved' ? NOT_YET : refresh === 'busy' ? 'Refreshing' : 'Refresh site'}
          </button>
          {!SOLO && <p className="dm-told">Goldy can see your name, the days you open Dodgy, the sections you use, and your version. Never what you write or draw.</p>}
        </div>
      )}
      {theme && (
        <MenuPage title="Theme" onClose={() => setTheme(false)}>
          <ThemePop onClose={() => setTheme(false)} />
        </MenuPage>
      )}
      {controls && <ControlsPage settings={nav.settings} onSettings={nav.onSettings} onClose={() => setControls(false)} />}
      <GuideLauncher open={guide} onClose={() => setGuide(false)} />
    </>
  );
}

/** The app's one menu, on every page but Fields (which has its own) and a match (full screen). */
export default function DodgyMenu() {
  const nav = useContext(DodgyNavContext);
  const [open, setOpen] = useState<boolean | 'settings'>(false);
  useEffect(() => {
    const f = () => setOpen('settings');
    settingsOpeners.add(f);
    return () => void settingsOpeners.delete(f);
  }, []);
  const items = useSyncExternalStore(subscribe, () => pageItems);
  useMenuCloser(() => setOpen(false));
  return (
    <>
      <div className="dm-global">
        <DodgyButton open={!!open} onClick={() => setOpen(!open)} />
      </div>
      {open && nav && <DodgySheet settings={open === 'settings'} items={items} onHome={nav.current === 'start'} onClose={() => setOpen(false)} />}
    </>
  );
}

function DodgySheet({ items, onHome, settings, onClose }: { items: PageItem[]; onHome: boolean; /** Opens at App settings. */ settings: boolean; onClose: () => void }) {
  const nav = useContext(DodgyNavContext)!;
  const [ev, setEv] = useState<{ ev: DodgyEvent | null; live: boolean } | null>(null);
  const [label, setLabel] = useHomeLabel();
  const [fold, setFold] = useState<Fold>(settings ? 'other' : null);
  useEffect(() => {
    if (!SOLO) void homeEvent().then(setEv).catch(() => setEv({ ev: null, live: false }));
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="fm-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      {!onHome && <div className="fm-bar" />}
      <HomeBubble onClose={onClose} />
      {nav.tabs && <Bubbles list={nav.tabs} onClose={onClose} />}
      <div className="fm-sheet fm-one" data-mode="plan" role="dialog" aria-label="Dodgy menu">
        <MenuNews onClose={onClose} />
        {/* Field Day has no events. */}
        {!SOLO && <div className="fm-field">
          <span className="fm-name">
            <b>{ev?.ev ? ev.ev.name : ev ? 'Nothing coming up' : ' '}</b>
            <small>{ev?.live ? 'Live this weekend' : ev?.ev ? (isOver(ev.ev) ? 'Finished' : 'Next up') : 'Events'}</small>
          </span>
          <button className="fm-link" onClick={() => { onClose(); nav.go('events'); }}>
            Switch ›
          </button>
        </div>}
        <PageItems items={items} onClose={onClose} />
        {!SOLO && onHome && (
          <div className="fm-sec">
            <label className="dm-row">
              <span>Show the name</span>
              <input type="checkbox" className="dm-switch" checked={label} onChange={(e) => setLabel(e.target.checked)} />
            </label>
            <HomeBgPick open={fold === 'bg'} onOpen={(o) => setFold(o ? 'bg' : null)} />
          </div>
        )}
        <DodgyShared onClose={onClose} fold={fold} onFold={setFold} />
      </div>
    </div>
  );
}

/** A page's own menu where the app's is put away (a match fills the screen): it drops from the logo and looks the same. */
export function MenuDrop({ title, up, onClose, children }: { title: string; /** The page this one is part of. */ up: { to: string; go: () => void }; onClose: () => void; children: ReactNode }) {
  const nav = useContext(DodgyNavContext);
  return (
    <div className="fm-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="fm-bar" />
      <DodgyButton open onClick={onClose} label="Close the menu" />
      <HomeBubble onClose={onClose} />
      {nav?.tabs && <Bubbles list={nav.tabs} onClose={onClose} />}
      <div className="fm-sheet" role="dialog" aria-label={title}>
        <MenuNews onClose={onClose} />
        <div className="sheet in-menu">
          <div className="sheet-head">
            <div className="pg-title">
              <h2>{title}</h2>
              <div className="pg-sub"><PageUp to={up.to} onClick={up.go} /></div>
            </div>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}

/** What the page itself can do: tiles, then its views, then rows. */
function PageItems({ items, onClose }: { items: PageItem[]; onClose: () => void }) {
  const tap = (it: PageItem) => () => {
    if (!it.page) onClose();
    it.onClick();
  };
  const acts = items.filter((it) => !it.as);
  const views = items.filter((it) => it.as === 'view');
  return (
    <>
      {acts.length > 0 && (
        <div className="fm-acts">
          {acts.map((it) => (
            <button key={it.key} className="fm-act" onClick={tap(it)} disabled={it.disabled}>
              {it.icon}
              {it.label}
            </button>
          ))}
        </div>
      )}
      {views.length > 0 && (
        <div className="fm-sec">
          <h3>View</h3>
          <div className="fm-grid">
            {views.map((it) => (
              <button key={it.key} className={'fm-tile' + (it.on ? ' on' : '')} onClick={tap(it)} aria-pressed={!!it.on}>
                <span className="fm-tile-ic">{it.icon}</span>
                {it.label}
              </button>
            ))}
          </div>
        </div>
      )}
      {items.filter((it) => it.as === 'row').map((it) => (
        <button key={it.key} className="fm-fold" onClick={tap(it)} aria-pressed={it.on} disabled={it.disabled}>
          <b>{it.label}</b>
          <span>{it.icon}</span>
        </button>
      ))}
    </>
  );
}

/** Home's background (Goldy's outdoor keepers, Dec 18, picture B6), the layout by default: folded to one row that says what's picked (Goldy, Dec 26). */
function HomeBgPick({ open, onOpen }: { open: boolean; onOpen: (open: boolean) => void }) {
  const bg = useHomeBg();
  const tray = useSlides();
  const [err, setErr] = useState('');
  const close = () => onOpen(false);
  const row = (on: boolean, text: string, go: () => void, disabled = false) => (
    <button className={'fm-li dm-radio' + (on ? ' on' : '')} role="radio" aria-checked={on} disabled={disabled} onClick={go}>
      <span className="dm-dot" aria-hidden />
      {text}
    </button>
  );
  return (
    <>
      <button className="dm-row dm-bg" onClick={() => onOpen(!open)} aria-expanded={open}>
        <span>Background</span>
        <span className={'dm-bg-now' + (open ? ' up' : '')}>
          {BG_NAME[bg.kind]}
          {DM_ICON.down}
        </span>
      </button>
      {open && (
        <div className="fm-list" role="radiogroup" aria-label="Background">
          {row(bg.kind === 'event', BG_NAME.event, () => {
            setHomeBg({ kind: 'event' });
            close();
          })}
          {row(
            bg.kind === 'slides',
            bg.kind === 'slides' ? `Slide show: ${bg.name}` : tray.length ? `Slide show of my ${tray.length} slides` : 'Slide show (make slides first)',
            () => void setHomeSlides(tray.map((t) => t.blob), 'My slides').then(close, () => setErr('Could not save the slides')),
            !tray.length && bg.kind !== 'slides',
          )}
          <label className={'fm-li dm-radio' + (bg.kind === 'picture' ? ' on' : '')}>
            <span className="dm-dot" aria-hidden />
            {bg.kind === 'picture' ? 'My picture (tap to change)' : 'My picture…'}
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void setHomePicture(f).then(close, () => setErr('Could not save the picture'));
              }}
            />
          </label>
          {err && <small className="dm-bg-err">{err}</small>}
        </div>
      )}
    </>
  );
}
const BG_NAME = { event: 'The layout', slides: 'Slide show', picture: 'My picture' };
