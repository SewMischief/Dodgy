import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { clampOffset, loadOffset, saveOffset, type Offset } from '../lib/logoPos';
import { setHomeBg, setHomePicture, setHomeSlides, useHomeBg } from '../lib/homeBg';
import { TEAM_DEFAULT } from '../lib/teamDefault';
import { AUTO, defaultIn, setDefaultLayout, useDefaultLayoutId } from '../lib/defaultLayout';
import { listLayouts, type LayoutSummary } from '../lib/store';
import { useSlides } from '../slides/store';
import { ThemePop } from './PageTools';
import { GuideLauncher } from './Guide';
import { APP_VERSION } from '../lib/version';
import { homeEvent } from '../events/homeEvent';
import type { DodgyEvent } from '../events/types';
import type { Place } from '../shell/modes';
import { makeFieldMenuStore } from '../sandbox/fieldMenuStore';
import { ArrangedSections, WeatherCard, openingFold } from '../sandbox/FieldMenu';
import { arrangeMenu, type ArrangedMenu } from '../sandbox/arrangeMenu';
import { MenuPage } from './Sheet';

/**
 * The Dodgy menu (Goldy's pick from AC's outdoor package, Dec 18): one round Dodgy button, top left, is the whole
 * menu. It replaces the side bar (iPad) and tab bar (iPhone). Tapping it drops a narrow menu down from the logo
 * (Goldy, Dec 19: drop-down, not a swipe-up sheet): the event, this page's own items, and the rest folded under App settings.
 * Home is a round button beside the logo while it's open; there's no switching sections from the menu.
 * Fields' own field menu (Menu-D) wears the same button and adds the same Go to and More (see FieldMenu).
 */

/** Where the menu can go. Plan opens the default layout, or the event's main one. */
export type GoKey = 'start' | 'plan' | 'live' | 'review' | 'sandbox' | 'library' | 'rules' | 'profile' | 'events';

export interface DodgyNav {
  current: Place;
  go: (k: GoKey) => void;
}
export const DodgyNavContext = createContext<DodgyNav | null>(null);

/** One of this page's own items in the menu. */
export interface PageItem {
  key: string;
  label: string;
  icon: ReactNode;
  onClick: () => void;
}

/** Plan's and Review's layers and options, handed to the Dodgy menu the same way Fields hands them to its own. */
export const dodgySections = makeFieldMenuStore();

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

/* Home's label (the default layout's name, or the event's, over the field): off by default (Goldy via AC: "I think it wastes space"). */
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
  start: ic(<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />),
  plan: ic(<><path d="M4 20l4-12 4 6 4-9 4 15" /><circle cx="8" cy="8" r="1.5" /></>),
  live: ic(<><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4h6v3H9zM9 13l2 2 4-4" /></>),
  review: ic(<path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />),
  sandbox: ic(<><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" /><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" /></>),
  library: ic(<path d="M4 4h4v16H4zM10 4h4v16h-4zM16 5l3.5-1 3 15.5-3.5 1z" />),
  rules: ic(<><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" /><path d="M5 17a3 3 0 0 1 3-3h11" /></>),
  profile: ic(<><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4.5 4.2-7 8-7s7 2.5 8 7" /></>),
  theme: ic(<><circle cx="12" cy="12" r="9" /><path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor" /></>),
  refresh: ic(<><path d="M20 11a8 8 0 0 0-14.6-4.5M4 13a8 8 0 0 0 14.6 4.5" /><path d="M5 3v4h4M19 21v-4h-4" /></>),
  guide: ic(<><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 0 1 5 0c0 2-2.5 2-2.5 4M12 17h.01" /></>),
  note: ic(<><path d="M5 4h10l4 4v12H5z" /><path d="M8 12h8M8 16h6" /></>),
  play: ic(<path d="M7 4v16l13-8z" />),
  send: ic(<path d="M12 3v12M7 8l5-5 5 5M5 14v6h14v-6" />),
  lock: ic(<><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0" /></>),
  edit: ic(<path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" />),
  eye: ic(<><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>),
  more: ic(<><circle cx="5" cy="12" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="19" cy="12" r="1.4" /></>),
  down: ic(<path d="M6 9l6 6 6-6" />),
};

/** The round Dodgy button. Fields' field menu uses it too. */
export function DodgyButton({ onClick, open, label = 'Dodgy menu' }: { onClick: () => void; open: boolean; label?: string }) {
  // Hold and drag to move it (Goldy's outdoor keepers, Dec 18); a tap still opens the menu, which opens from the corner,
  // so the button goes home while the menu is open.
  const [off, setOff] = useState<Offset>(loadOffset);
  const [dragging, setDragging] = useState(false);
  const hold = useRef<{ timer: number; x: number; y: number; ox: number; oy: number; moved: boolean } | null>(null);
  useEffect(() => () => window.clearTimeout(hold.current?.timer), []);
  const at = open ? { x: 0, y: 0 } : off;
  return (
    <button
      className={'dm-btn' + (dragging ? ' dragging' : '')}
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
        onClick();
      }}
      aria-label={label}
      aria-expanded={open}
    >
      <img src={import.meta.env.BASE_URL + 'app-icon.svg'} alt="" width={44} height={44} draggable={false} />
    </button>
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
 * Field Day has no Dodgy Home, so there it goes to its own home, the fields shelf (Goldy, Dec 20: "I see b/w/p, but not home").
 */
export function HomeBubble({ onClose, onHome }: { onClose: () => void; onHome?: () => void }) {
  const nav = useContext(DodgyNavContext);
  if (!nav && !onHome) return null;
  const on = !!nav && (nav.current === 'start' || nav.current === 'prep');
  const go = () => {
    onClose();
    if (nav) nav.go('start');
    else onHome?.();
  };
  return (
    <button className={'dm-bubble' + (on ? ' on' : '')} style={{ left: 'calc(env(safe-area-inset-left) + 72px)' }} onClick={go} aria-label="Home" aria-current={on ? 'page' : undefined}>
      {DM_ICON.start}
      <small>Home</small>
    </button>
  );
}

/** App settings (folded; Other until Dec 22): shared by the Dodgy menu and Fields' field menu. */
export function DodgyShared({ onClose, fold, onFold }: { onClose: () => void } & FoldProps) {
  const nav = useContext(DodgyNavContext);
  const [theme, setTheme] = useState(false);
  const [guide, setGuide] = useState(false);
  const [refresh, setRefresh] = useState<'idle' | 'busy' | 'offline'>('idle');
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
      if (res === 'offline') {
        setRefresh('offline');
        window.setTimeout(() => setRefresh('idle'), 3000);
      }
    });
  };
  return (
    <>
      {/* No switching sections from menus (Goldy, Dec 19): go back Home, then in. Home is the round button by the
          logo; the rest folds under App settings, with only its arrow showing until it's opened. */}
      <button className="fm-fold dm-other" onClick={() => onFold?.(fold === 'other' ? null : 'other')} aria-expanded={fold === 'other'}>
        <b>App settings</b>
        <span className={fold === 'other' ? 'up' : ''}>{DM_ICON.down}</span>
      </button>
      {fold === 'other' && (
        <div className="fm-list dm-more">
          {tile('sandbox', 'Fields')}
          {tile('library', 'Library')}
          {tile('rules', 'Rules')}
          {tile('profile', 'Profile')}
          <button className="fm-li" onClick={() => setTheme(true)}>
            <span className="fm-tile-ic">{DM_ICON.theme}</span>
            Theme
          </button>
          <button className="fm-li" onClick={() => setGuide(true)}>
            <span className="fm-tile-ic">{DM_ICON.guide}</span>
            Guide
          </button>
          <button className="fm-li" onClick={doRefresh} disabled={refresh === 'busy'} title={'Get the newest Dodgy (this one is ' + APP_VERSION + ')'}>
            <span className="fm-tile-ic">{DM_ICON.refresh}</span>
            {refresh === 'offline' ? 'No internet' : refresh === 'busy' ? 'Refreshing' : 'Refresh site'}
          </button>
        </div>
      )}
      {theme && (
        <MenuPage title="Theme" onClose={() => setTheme(false)}>
          <ThemePop page onClose={() => setTheme(false)} />
        </MenuPage>
      )}
      <GuideLauncher open={guide} onClose={() => setGuide(false)} />
    </>
  );
}

/**
 * Field Day's share of the Dodgy menu's More (Goldy, Dec 18: "I want to switch themes. But can't"), under App settings
 * (Goldy, Dec 20; was Other): Theme (with the Font pick), Guide, and Refresh site. Go to (with Fields) and the rest of More (Library, Rules, Profile) are Dodgy's own.
 */
export function FieldDayShared({ onClose, fold, onFold }: { onClose: () => void } & FoldProps) {
  const [theme, setTheme] = useState(false);
  const [guide, setGuide] = useState(false);
  const [refresh, setRefresh] = useState<'idle' | 'busy' | 'offline'>('idle');
  const doRefresh = () => {
    setRefresh('busy');
    void import('../lib/refresh').then((r) => r.refreshSite()).then((res) => {
      if (res === 'offline') {
        setRefresh('offline');
        window.setTimeout(() => setRefresh('idle'), 3000);
      }
    });
  };
  return (
    <>
      <button className="fm-fold dm-other" onClick={() => onFold?.(fold === 'other' ? null : 'other')} aria-expanded={fold === 'other'}>
        <b>App settings</b>
        <span className={fold === 'other' ? 'up' : ''}>{DM_ICON.down}</span>
      </button>
      {fold === 'other' && (
        <div className="fm-list dm-more">
          <button className="fm-li" onClick={() => setTheme(true)}>
            <span className="fm-tile-ic">{DM_ICON.theme}</span>
            Theme
          </button>
          <button className="fm-li" onClick={() => setGuide(true)}>
            <span className="fm-tile-ic">{DM_ICON.guide}</span>
            Guide
          </button>
          <button className="fm-li" onClick={doRefresh} disabled={refresh === 'busy'} title={'Get the newest Field Day (this one is ' + APP_VERSION + ')'}>
            <span className="fm-tile-ic">{DM_ICON.refresh}</span>
            {refresh === 'offline' ? 'No internet' : refresh === 'busy' ? 'Refreshing' : 'Refresh site'}
          </button>
        </div>
      )}
      {theme && (
        <MenuPage title="Theme" onClose={() => setTheme(false)}>
          <ThemePop page onClose={() => setTheme(false)} />
        </MenuPage>
      )}
      <GuideLauncher open={guide} onClose={() => setGuide(false)} />
    </>
  );
}

/** The app's one menu, on every page but Fields (which has its own) and a match (full screen). */
export default function DodgyMenu() {
  const nav = useContext(DodgyNavContext);
  const [open, setOpen] = useState(false);
  const items = useSyncExternalStore(subscribe, () => pageItems);
  // Plan's and Review's options, in the same order as Fields' menu. Review keeps its label switches, so it's never 'walk'.
  const menu = arrangeMenu(useSyncExternalStore(dodgySections.subscribe, dodgySections.get), 'plan');
  return (
    <>
      <div className="dm-global">
        <DodgyButton open={open} onClick={() => setOpen(!open)} />
      </div>
      {open && nav && <DodgySheet items={items} menu={menu} onHome={nav.current === 'start'} onClose={() => setOpen(false)} />}
      {!open && menu.weather && <WeatherCard onDone={menu.weather.close}>{menu.weather.panel}</WeatherCard>}
    </>
  );
}

function DodgySheet({ items, menu, onHome, onClose }: { items: PageItem[]; menu: ArrangedMenu; onHome: boolean; onClose: () => void }) {
  const nav = useContext(DodgyNavContext)!;
  const [ev, setEv] = useState<{ ev: DodgyEvent | null; live: boolean } | null>(null);
  const [label, setLabel] = useHomeLabel();
  const [fold, setFold] = useState<Fold>(() => openingFold(menu.sections));
  useEffect(() => {
    void homeEvent().then(setEv).catch(() => setEv({ ev: null, live: false }));
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="fm-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <HomeBubble onClose={onClose} />
      <div className="fm-sheet fm-one" data-mode="plan" role="dialog" aria-label="Dodgy menu">
        <div className="fm-field">
          <span className="fm-name">
            <b>{ev?.ev ? ev.ev.name : ev ? 'No event yet' : ' '}</b>
            <small>{ev?.live ? 'Live this weekend' : ev?.ev ? 'Next up' : 'Events'}</small>
          </span>
          <button className="fm-link" onClick={() => { onClose(); nav.go('events'); }}>
            Switch ›
          </button>
        </div>
        {items.length > 0 && (
          <div className="fm-acts">
            {items.map((it) => (
              <button key={it.key} className="fm-act" onClick={() => { onClose(); it.onClick(); }}>
                {it.icon}
                {it.label}
              </button>
            ))}
          </div>
        )}
        {onHome && (
          <div className="fm-sec">
            <h3>Default layout</h3>
            <DefaultPick />
            <h3>Home screen</h3>
            <label className="dm-row">
              <span>Show the name</span>
              <input type="checkbox" className="dm-switch" checked={label} onChange={(e) => setLabel(e.target.checked)} />
            </label>
            <HomeBgPick />
          </div>
        )}
        <ArrangedSections menu={menu} fold={fold} onFold={setFold} onClose={onClose} />
        <DodgyShared onClose={onClose} fold={fold} onFold={setFold} />
      </div>
    </div>
  );
}

/** Home's menu › Default layout (Goldy, Dec 22): the layout everything opens on, until it's changed here or in Fields. */
function DefaultPick() {
  const id = useDefaultLayoutId();
  const [layouts, setLayouts] = useState<LayoutSummary[]>([]);
  const [open, setOpen] = useState(false);
  useEffect(() => void listLayouts().then(setLayouts), []);
  const cur = defaultIn(layouts, id);
  const team = layouts.find((l) => l.id === TEAM_DEFAULT);
  const own = layouts.some((l) => l.id === id);
  const pick = (to: string | null) => () => {
    setDefaultLayout(to);
    setOpen(false);
  };
  const row = (key: string, on: boolean, text: string, to: string | null) => (
    <button key={key} className={'fm-li dm-radio' + (on ? ' on' : '')} role="radio" aria-checked={on} onClick={pick(to)}>
      <span className="dm-dot" aria-hidden />
      {text}
    </button>
  );
  return (
    <>
      <button className="fm-li dm-default" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span>{cur?.name ?? 'Active tournament'}</span>
        <span className={'dm-chev' + (open ? ' up' : '')}>{DM_ICON.down}</span>
      </button>
      {open && (
        <div className="dm-bg-list dm-default-list" role="radiogroup" aria-label="Default layout">
          {team && row('team', cur === team && !own, 'Team default: ' + team.name, null)}
          {row('auto', !cur, 'Active tournament', team ? AUTO : null)}
          {layouts.map((l) => row(l.id, l.id === id, l.name, l.id))}
        </div>
      )}
    </>
  );
}

/** Home screen › Background (Goldy's outdoor keepers, Dec 18, picture B6): the layout by default. */
function HomeBgPick() {
  const bg = useHomeBg();
  const tray = useSlides();
  const [err, setErr] = useState('');
  const row = (on: boolean, text: string, go: () => void, disabled = false) => (
    <button className={'fm-li dm-radio' + (on ? ' on' : '')} role="radio" aria-checked={on} disabled={disabled} onClick={go}>
      <span className="dm-dot" aria-hidden />
      {text}
    </button>
  );
  return (
    <div className="dm-bg" role="radiogroup" aria-label="Background">
      <small className="dm-bg-h">Background</small>
      {row(bg.kind === 'event', 'The layout', () => setHomeBg({ kind: 'event' }))}
      {row(
        bg.kind === 'slides',
        bg.kind === 'slides' ? `Slide show: ${bg.name}` : tray.length ? `Slide show of my ${tray.length} slides` : 'Slide show (make slides first)',
        () => void setHomeSlides(tray.map((t) => t.blob), 'My slides').catch(() => setErr('Could not save the slides')),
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
            if (f) void setHomePicture(f).catch(() => setErr('Could not save the picture'));
          }}
        />
      </label>
      {err && <small className="dm-bg-h">{err}</small>}
    </div>
  );
}
