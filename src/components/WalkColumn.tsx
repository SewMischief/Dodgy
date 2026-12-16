import type { ReactNode } from 'react';
import FloatCard from './FloatCard';

/**
 * The field walk's options (Clear layout, Goldy Dec 11), in 2D and in 3D,
 * holding every walk option: what's shown (lanes, bounce shots, names...), what to draw, and view tools.
 * Small tiles with an icon over a word, like the side bar. Nothing animates.
 */
export interface WalkItem {
  key: string;
  label: string;
  icon: ReactNode;
  on?: boolean;
  /** The layer's own color, shown on the icon. */
  color?: string;
  onClick: () => void;
  disabled?: boolean;
}

export interface WalkSection {
  title: string;
  items: WalkItem[];
}

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const svg = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" {...S} aria-hidden="true">
    {d}
  </svg>
);

export const WALK_ICON = {
  dot: (color: string) => (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="7" fill={color} />
    </svg>
  ),
  plus: (color: string) => (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill={color} />
      <path d="M12 7.5v9M7.5 12h9" stroke="#fff" strokeWidth={2.4} strokeLinecap="round" />
    </svg>
  ),
  zone: svg(<rect x="4" y="5" width="16" height="14" rx="2" strokeDasharray="3 3" />),
  dead: svg(<><rect x="4" y="5" width="16" height="14" rx="2" /><path d="M8 19l8-14M4 15l6-10M14 19l6-10" /></>),
  names: svg(<><path d="M4 18l4.5-12L13 18M5.8 14h5.4" /><path d="M15 12.5a2.5 2.5 0 1 1 5 0V18M20 15.5c-3.5-.5-5 .2-5 1.3 0 1.4 2.6 1.6 5-.3" /></>),
  birdseye: svg(<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />),
  sun: svg(<><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5" /></>),
  shadows: svg(<><circle cx="10" cy="10" r="6" /><path d="M14 20c4 0 7-1.3 7-3s-3-3-7-3" /></>),
  minimap: svg(<><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M12 5v14" /><path d="M7 14l2-4 2 4z" /></>),
  picture: svg(<><path d="M4 7h3l2-3h6l2 3h3v13H4z" /><circle cx="12" cy="13" r="4" /></>),
  sight: svg(<><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>),
  watchers: svg(<><circle cx="5" cy="12" r="2.5" /><path d="M8 10.6L21 5v14L8 13.4" /></>),
  done: svg(<path d="M5 12l5 5 9-10" />),
  options: svg(<><path d="M4 6h16M4 12h16M4 18h16" /><circle cx="9" cy="6" r="2" fill="currentColor" /><circle cx="15" cy="12" r="2" fill="currentColor" /><circle cx="8" cy="18" r="2" fill="currentColor" /></>),
};

/** Phones start with the card folded into a chip, so it doesn't cover the field. */
const startOpen = () => typeof document === 'undefined' || !document.documentElement.classList.contains('phone');

/**
 * The walk options live in a floating card (Goldy's pick "B", Dec 11): drag it by its title anywhere,
 * – folds it into an "Options" chip whose dots show which layers are on. 2D, 3D, and Play each keep their own spot.
 */
export default function WalkColumn({ sections, className, where }: { sections: WalkSection[]; className?: string; where: '2d' | '3d' | 'play' }) {
  const showing = (sections.find((s) => s.title === 'Show')?.items ?? []).filter((i) => i.on);
  const chip = (
    <>
      <span className="fc-ic">{WALK_ICON.options}</span>
      <span className="fc-name">Options</span>
      {showing.length > 0 && (
        <span className="fc-dots" aria-label={showing.length + ' showing'}>
          {showing.slice(0, 6).map((i) => (
            <i key={i.key} style={{ background: i.color ?? 'var(--muted)' }} />
          ))}
        </span>
      )}
    </>
  );
  return (
    <FloatCard
      id={'walk-' + where}
      title="Options"
      chip={chip}
      start={{ open: where === 'play' ? false : startOpen(), fx: where === 'play' ? 1 : 0, fy: 0 }}
      zoneClass={where === '2d' ? 'z-field' : 'z-3d'}
    >
      <nav className={'walk-col' + (className ? ' ' + className : '')} aria-label="Field walk options">
        {sections
          .filter((s) => s.items.length > 0)
          .map((s) => (
            <div key={s.title} className="wc-sec">
              <div className="wc-head">{s.title}</div>
              <div className="wc-grid">
                {s.items.map((it) => (
                  <button
                    key={it.key}
                    className={'wc-tile' + (it.on ? ' on' : '')}
                    onClick={it.onClick}
                    disabled={it.disabled}
                    aria-pressed={it.on === undefined ? undefined : it.on}
                  >
                    <span className="wc-icon">{it.icon}</span>
                    <span className="wc-label">{it.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
      </nav>
    </FloatCard>
  );
}
