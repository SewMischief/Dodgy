import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import FloatCard from './FloatCard';
import { ThemePop } from './PageTools';

/**
 * The side bar (Clear layout, Goldy Dec 11): every section in one fixed column on the left of every page,
 * so things are always in the same place. On phones the same bar sits along the bottom with the
 * five main sections and a More menu. Plain icons and words; nothing animates.
 */
export type RailKey = 'home' | 'build' | 'plan' | 'review' | 'track' | 'stats' | 'library' | 'archive' | 'sandbox' | 'rules' | 'profile';

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const ic = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" {...S} aria-hidden="true">
    {d}
  </svg>
);
const ICON: Record<RailKey | 'more' | 'theme' | 'fold' | 'pin', ReactNode> = {
  home: ic(<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />),
  build: ic(<><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M9 21V9" /></>),
  plan: ic(<><circle cx="5" cy="18" r="2" /><circle cx="19" cy="6" r="2" /><path d="M7 17c6-1 3-9 10-10" strokeDasharray="3 3" /></>),
  review: ic(<><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>),
  track: ic(<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.5" /></>),
  stats: ic(<path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />),
  library: ic(<path d="M4 4h4v16H4zM10 4h4v16h-4zM16 5l3.5-1 3 15.5-3.5 1z" />),
  archive: ic(<><rect x="3" y="4" width="18" height="5" rx="1" /><path d="M5 9v11h14V9M10 13h4" /></>),
  sandbox: ic(<><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" /><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" /></>),
  profile: ic(<><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4.5 4.2-7 8-7s7 2.5 8 7" /></>),
  rules: ic(<><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" /><path d="M5 17a3 3 0 0 1 3-3h11" /></>),
  theme: ic(<><circle cx="12" cy="12" r="9" /><path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor" /></>),
  fold: ic(<><path d="M11 6l-6 6 6 6M19 6l-6 6 6 6" /></>),
  pin: ic(<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16" /></>),
  more: ic(<><circle cx="5" cy="12" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="19" cy="12" r="1.4" /></>),
};

const MAIN: Array<[RailKey, string]> = [
  ['home', 'Home'],
  ['build', 'Build'],
  ['plan', 'Plan'],
  ['review', 'Review'],
  ['track', 'Track'],
  ['stats', 'Stats'],
  ['library', 'Library'],
  ['archive', 'Archive'],
  ['sandbox', 'The Field'],
];
/** Phones: these five along the bottom; the rest go under More. */
const PHONE_MAIN: RailKey[] = ['home', 'build', 'plan', 'track', 'stats'];

const foldKey = () => 'dodgy:rail-folded:' + (document.documentElement.classList.contains('phone') ? 'phone' : 'wide');
const readFolded = () => {
  try {
    return localStorage.getItem(foldKey()) === '1';
  } catch {
    return false;
  }
};

export default function SideRail({ current, onGo }: { current: RailKey; onGo: (k: RailKey) => void }) {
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
  const item = (k: RailKey, label: string, extra = '') => (
    <button
      key={k}
      className={'rail-item' + (k === current ? ' on' : '') + extra}
      onClick={() => {
        setPop(null);
        onGo(k);
      }}
      aria-current={k === current ? 'page' : undefined}
    >
      {ICON[k]}
      <span>{label}</span>
    </button>
  );
  const moreOn = !PHONE_MAIN.includes(current);
  if (folded) {
    const go = (k: RailKey, label: string) => (
      <button key={k} className={'rail-item' + (k === current ? ' on' : '')} onClick={() => { setMenuOpen(false); onGo(k); }} aria-current={k === current ? 'page' : undefined}>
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
            {go('rules', 'Rules')}
            {go('profile', 'Profile')}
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
      {MAIN.map(([k, label]) => item(k, label, PHONE_MAIN.includes(k) ? '' : ' wide-only'))}
      <span className="rail-gap" />
      {item('rules', 'Rules', ' wide-only')}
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
            {MAIN.filter(([k]) => !PHONE_MAIN.includes(k)).map(([k, label]) => item(k, label))}
            {item('rules', 'Rules')}
            {item('profile', 'Profile')}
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
