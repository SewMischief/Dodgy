import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import FloatCard from './FloatCard';
import { ThemePop } from './PageTools';
import { APP_VERSION } from '../lib/version';

/**
 * The side bar (Clear layout, Goldy Dec 11): every section in one fixed column on the left of every page,
 * so things are always in the same place. On phones the same bar sits along the bottom with the
 * same four places and a More menu. Plain icons and words; nothing animates.
 */
import type { Place } from '../shell/modes';

/** Plan B step 2: the three modes, then the top-bar places every mode can reach. */
export type RailKey = Place;

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const ic = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" {...S} aria-hidden="true">
    {d}
  </svg>
);
/** The places the menu shows (Prep, Live, and Review open from Home). */
type Shown = 'start' | 'sandbox' | 'library' | 'rules' | 'profile';
const ICON: Record<Shown | 'more' | 'theme' | 'fold' | 'pin' | 'refresh', ReactNode> = {
  refresh: ic(<><path d="M20 11a8 8 0 0 0-14.6-4.5M4 13a8 8 0 0 0 14.6 4.5" /><path d="M5 3v4h4M19 21v-4h-4" /></>),
  start: ic(<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />),
  library: ic(<path d="M4 4h4v16H4zM10 4h4v16h-4zM16 5l3.5-1 3 15.5-3.5 1z" />),
  sandbox: ic(<><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" /><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" /></>),
  profile: ic(<><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4.5 4.2-7 8-7s7 2.5 8 7" /></>),
  rules: ic(<><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" /><path d="M5 17a3 3 0 0 1 3-3h11" /></>),
  theme: ic(<><circle cx="12" cy="12" r="9" /><path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor" /></>),
  fold: ic(<><path d="M11 6l-6 6 6 6M19 6l-6 6 6 6" /></>),
  pin: ic(<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16" /></>),
  more: ic(<><circle cx="5" cy="12" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="19" cy="12" r="1.4" /></>),
};

/**
 * The menu of four (Goldy's pick "H", Dec 15): Home, Fields, Library, and Rules, the same on iPad and iPhone.
 * Prep, Live, and Review open from Home (Plan, Scout, Review, and Change event), and light Home while open.
 */
const MAIN: Array<[Shown, string]> = [
  ['start', 'Home'],
  ['sandbox', 'Fields'],
  ['library', 'Library'],
  ['rules', 'Rules'],
];
const UNDER_HOME: RailKey[] = ['start', 'prep', 'live', 'review'];

const foldKey = () => 'dodgy:rail-folded:' + (document.documentElement.classList.contains('phone') ? 'phone' : 'wide');
const readFolded = () => {
  try {
    return localStorage.getItem(foldKey()) === '1';
  } catch {
    return false;
  }
};

export default function SideRail({ current, onGo }: { current: RailKey; onGo: (k: RailKey) => void }) {
  // Refresh site (Goldy, Dec 15): the newest Dodgy right now, back on Home; saved data stays.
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
  const refreshBtn = (extra = '') => (
    <button className={'rail-item' + extra} onClick={doRefresh} disabled={refresh === 'busy'} title={'Get the newest Dodgy (this one is ' + APP_VERSION + ')'}>
      {ICON.refresh}
      <span>{refresh === 'offline' ? 'No internet' : refresh === 'busy' ? 'Refreshing' : 'Refresh site'}</span>
    </button>
  );
  const [pop, setPop] = useState<'theme' | 'more' | null>(null);
  // Folded (Goldy's pick "B", Dec 11): the side bar / phone tab bar becomes a small "Menu" chip you can drag anywhere.
  const [folded, setFoldedState] = useState(readFolded);
  const [menuOpen, setMenuOpen] = useState(false);
  const setFolded = (f: boolean) => {
    setFoldedState(f);
    setPop(null);
    setMenuOpen(false);
    try {
      localStorage.setItem(foldKey(), f ? '1' : '0');
    } catch {
      /* private mode */
    }
  };
  useEffect(() => {
    const html = document.documentElement;
    if (folded) html.dataset.rail = 'folded';
    else delete html.dataset.rail;
    // Pages size their fields from their box; tell them the box changed.
    window.dispatchEvent(new Event('resize'));
  }, [folded]);
  // Home stays lit on the pages it opens (Prep, Live, and Review).
  const lit = (k: RailKey) => k === current || (k === 'start' && UNDER_HOME.includes(current));
  const item = (k: Shown, label: string, extra = '') => (
    <button
      key={k}
      className={'rail-item' + (lit(k) ? ' on' : '') + extra}
      onClick={() => {
        setPop(null);
        onGo(k);
      }}
      aria-current={lit(k) ? 'page' : undefined}
    >
      {ICON[k]}
      <span>{label}</span>
    </button>
  );
  const moreOn = current === 'profile';
  if (folded) {
    const go = (k: Shown, label: string) => (
      <button key={k} className={'rail-item' + (lit(k) ? ' on' : '')} onClick={() => { setMenuOpen(false); onGo(k); }} aria-current={lit(k) ? 'page' : undefined}>
        {ICON[k]}
        <span>{label}</span>
      </button>
    );
    return (
      <>
        {menuOpen && <div className="pop-backdrop menu-backdrop" onPointerDown={() => setMenuOpen(false)} />}
        <FloatCard
          id="menu"
          title="Go to"
          className="fc-menu"
          zoneClass="z-screen"
          start={{ open: false, fx: 0, fy: 0.5 }}
          open={menuOpen}
          onOpenChange={setMenuOpen}
          chip={
            <>
              <img className="fc-logo" src={import.meta.env.BASE_URL + 'favicon.svg'} alt="" width={30} height={30} />
              <span className="fc-name">Menu</span>
            </>
          }
        >
          <div className="menu-grid" role="menu">
            {MAIN.map(([k, label]) => go(k, label))}
            {go('profile', 'Profile')}
            {refreshBtn()}
            <button className="rail-item" onClick={() => { setMenuOpen(false); setPop('theme'); }}>
              {ICON.theme}
              <span>Theme</span>
            </button>
            <button className="rail-item" onClick={() => setFolded(false)}>
              {ICON.pin}
              <span>{document.documentElement.classList.contains('phone') ? 'Tab bar' : 'Side bar'}</span>
            </button>
          </div>
        </FloatCard>
        {pop === 'theme' && <ThemePop rail onClose={() => setPop(null)} />}
      </>
    );
  }
  return (
    <nav className="side-rail" aria-label="Sections">
      {/* The logo opens your profile (Goldy, Dec 12). */}
      <button className={'rail-logo-btn' + (current === 'profile' ? ' on' : '')} onClick={() => { setPop(null); onGo('profile'); }} aria-label="Your profile" title="Your profile">
        <img className="rail-logo" src={import.meta.env.BASE_URL + 'app-icon.svg'} alt="" width={56} height={56} />
      </button>
      {MAIN.map(([k, label]) => item(k, label))}
      <span className="rail-gap" />
      {refreshBtn(' wide-only')}
      <button className={'rail-item wide-only' + (pop === 'theme' ? ' open' : '')} onClick={() => setPop(pop === 'theme' ? null : 'theme')} aria-expanded={pop === 'theme'}>
        {ICON.theme}
        <span>Theme</span>
      </button>
      <button className="rail-item wide-only rail-fold" onClick={() => setFolded(true)} aria-label="Fold the side bar into a Menu chip">
        {ICON.fold}
        <span>Fold</span>
      </button>
      <button className={'rail-item phone-only' + (moreOn ? ' on' : '')} onClick={() => setPop(pop === 'more' ? null : 'more')} aria-expanded={pop === 'more'}>
        {ICON.more}
        <span>More</span>
      </button>
      {/* Drawn on the page, not inside the bar: when the bar is taller than the screen it scrolls, and iPad Safari
          then clips anything inside it to the bar's 84 px, so the Theme list never showed (Goldy, Dec 12). */}
      {pop === 'theme' && createPortal(<ThemePop rail onClose={() => setPop(null)} />, document.body)}
      {pop === 'more' && (
        <>
          <div className="pop-backdrop" onPointerDown={() => setPop(null)} />
          <div className="rail-more" role="menu">
            {item('profile', 'Profile')}
            {refreshBtn()}
            <button className="rail-item" onClick={() => setPop('theme')}>
              {ICON.theme}
              <span>Theme</span>
            </button>
            <button className="rail-item" onClick={() => setFolded(true)}>
              {ICON.fold}
              <span>Fold bar</span>
            </button>
          </div>
        </>
      )}
    </nav>
  );
}
