import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ThemePop } from './PageTools';
import { GuideLauncher } from './Guide';
import { APP_VERSION } from '../lib/version';
import { homeEvent } from '../events/homeEvent';
import type { DodgyEvent } from '../events/types';
import type { Place } from '../shell/modes';

/**
 * The Dodgy menu (Goldy's pick from AC's outdoor package, Dec 18): one round Dodgy button, top left, is the whole
 * menu. It replaces the side bar (iPad) and tab bar (iPhone). Tapping it opens Menu-D's sheet from the bottom:
 * the event, this page's own items, Go to (Home, Plan, Scout, Review), and the rest folded under More.
 * Fields' own field menu (Menu-D) wears the same button and adds the same Go to and More (see FieldMenu).
 */

/** Where the menu can go. Plan opens the event's main layout. */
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

/* Home's label (the event's name over the field): off by default (Goldy via AC: "I think it wastes space"). */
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
  send: ic(<path d="M12 3v12M7 8l5-5 5 5M5 14v6h14v-6" />),
  lock: ic(<><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0" /></>),
  edit: ic(<path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" />),
  eye: ic(<><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>),
  more: ic(<><circle cx="5" cy="12" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="19" cy="12" r="1.4" /></>),
  down: ic(<path d="M6 9l6 6 6-6" />),
};

/** The round Dodgy button. Fields' field menu uses it too. */
export function DodgyButton({ onClick, open, label = 'Dodgy menu' }: { onClick: () => void; open: boolean; label?: string }) {
  return (
    <button className="dm-btn" onClick={onClick} aria-label={label} aria-expanded={open}>
      <img src={import.meta.env.BASE_URL + 'app-icon.svg'} alt="" width={44} height={44} draggable={false} />
    </button>
  );
}

/** Go to, then the rest folded under More: shared by the Dodgy menu and Fields' field menu. */
export function DodgyShared({ onClose }: { onClose: () => void }) {
  const nav = useContext(DodgyNavContext);
  const [more, setMore] = useState(false);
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
    <button key={k} className={'fm-tile' + (here(k) ? ' on' : '')} onClick={() => go(k)} aria-current={here(k) ? 'page' : undefined}>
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
      <div className="fm-sec dm-goto">
        <h3>Go to</h3>
        <div className="fm-grid">
          {tile('start', 'Home')}
          {tile('plan', 'Plan')}
          {tile('live', 'Scout')}
          {tile('review', 'Review')}
          {/* Goldy (Dec 18): "Put fields as a main menu item." */}
          {tile('sandbox', 'Fields')}
        </div>
      </div>
      <button className="fm-fold" onClick={() => setMore(!more)} aria-expanded={more}>
        <span>
          <b>More</b>
          <small>Library, Rules, Profile, Theme, Guide, and Refresh site</small>
        </span>
        <span className={more ? 'up' : ''}>{DM_ICON.down}</span>
      </button>
      {more && (
        <div className="fm-grid dm-more">
          {tile('library', 'Library')}
          {tile('rules', 'Rules')}
          {tile('profile', 'Profile')}
          <button className="fm-tile" onClick={() => setTheme(true)}>
            <span className="fm-tile-ic">{DM_ICON.theme}</span>
            Theme
          </button>
          <button className="fm-tile" onClick={() => setGuide(true)}>
            <span className="fm-tile-ic">{DM_ICON.guide}</span>
            Guide
          </button>
          <button className="fm-tile" onClick={doRefresh} disabled={refresh === 'busy'} title={'Get the newest Dodgy (this one is ' + APP_VERSION + ')'}>
            <span className="fm-tile-ic">{DM_ICON.refresh}</span>
            {refresh === 'offline' ? 'No internet' : refresh === 'busy' ? 'Refreshing' : 'Refresh site'}
          </button>
        </div>
      )}
      {theme && createPortal(<ThemePop rail onClose={() => setTheme(false)} />, document.body)}
      <GuideLauncher open={guide} onClose={() => setGuide(false)} />
    </>
  );
}

/**
 * Field Day's share of the Dodgy menu's More (Goldy, Dec 18: "I want to switch themes. But can't"): Theme (with the
 * Font pick), Guide, and Refresh site. Go to (with Fields) and the rest of More (Library, Rules, Profile) are Dodgy's own.
 */
export function FieldDayShared({ onClose }: { onClose: () => void }) {
  const [more, setMore] = useState(false);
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
      <button className="fm-fold" onClick={() => setMore(!more)} aria-expanded={more}>
        <span>
          <b>More</b>
          <small>Theme, font, Guide, and Refresh site</small>
        </span>
        <span className={more ? 'up' : ''}>{DM_ICON.down}</span>
      </button>
      {more && (
        <div className="fm-grid dm-more">
          <button className="fm-tile" onClick={() => setTheme(true)}>
            <span className="fm-tile-ic">{DM_ICON.theme}</span>
            Theme
          </button>
          <button className="fm-tile" onClick={() => setGuide(true)}>
            <span className="fm-tile-ic">{DM_ICON.guide}</span>
            Guide
          </button>
          <button className="fm-tile" onClick={doRefresh} disabled={refresh === 'busy'} title={'Get the newest Field Day (this one is ' + APP_VERSION + ')'}>
            <span className="fm-tile-ic">{DM_ICON.refresh}</span>
            {refresh === 'offline' ? 'No internet' : refresh === 'busy' ? 'Refreshing' : 'Refresh site'}
          </button>
        </div>
      )}
      {theme && createPortal(<ThemePop rail onClose={() => { setTheme(false); onClose(); }} />, document.body)}
      <GuideLauncher open={guide} onClose={() => setGuide(false)} />
    </>
  );
}

/** The app's one menu, on every page but Fields (which has its own) and a match (full screen). */
export default function DodgyMenu() {
  const nav = useContext(DodgyNavContext);
  const [open, setOpen] = useState(false);
  const items = useSyncExternalStore(subscribe, () => pageItems);
  return (
    <>
      <div className="dm-global">
        <DodgyButton open={open} onClick={() => setOpen(true)} />
      </div>
      {open && nav && <DodgySheet items={items} onHome={nav.current === 'start'} onClose={() => setOpen(false)} />}
    </>
  );
}

function DodgySheet({ items, onHome, onClose }: { items: PageItem[]; onHome: boolean; onClose: () => void }) {
  const nav = useContext(DodgyNavContext)!;
  const [ev, setEv] = useState<{ ev: DodgyEvent | null; live: boolean } | null>(null);
  const [label, setLabel] = useHomeLabel();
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
      <div className="fm-sheet" role="dialog" aria-label="Dodgy menu">
        <div className="fm-handle" />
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
            <h3>Home screen</h3>
            <label className="dm-row">
              <span>Show the event name</span>
              <input type="checkbox" className="dm-switch" checked={label} onChange={(e) => setLabel(e.target.checked)} />
            </label>
          </div>
        )}
        <DodgyShared onClose={onClose} />
      </div>
    </div>
  );
}
