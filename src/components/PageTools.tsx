import { createContext, useContext, useState } from 'react';
import type { ViewStyle } from '../lib/types';
import { LOOKS, lookById } from '../lib/look';
import type { GuidePage } from '../lib/guide';
import { useGuidePage } from './Guide';

/** The current theme and a way to change it, for every page. */
export const ThemeContext = createContext<{ theme?: ViewStyle; setTheme: (t: ViewStyle) => void }>({ setTheme: () => {} });

/**
 * Theme picker. Put one in every page's header: it also tells the ? guide (top left) which page this is.
 */
export default function PageTools({ page, noTheme = false }: { page: GuidePage; compact?: boolean; noTheme?: boolean }) {
  const { theme, setTheme } = useContext(ThemeContext);
  const [open, setOpen] = useState<'theme' | null>(null);
  useGuidePage(page);
  if (noTheme) return null;
  const cur = lookById(theme);
  return (
    <span className="page-tools">
      {!noTheme && (<button className={'btn tool-btn theme-btn' + (open === 'theme' ? ' on' : '')} onClick={() => setOpen(open === 'theme' ? null : 'theme')} aria-label={'Theme (now ' + cur.name + '). Tap to pick a theme.'} aria-expanded={open === 'theme'}>
        <span className="tool-name">Theme</span>
        <span className="tool-caret" aria-hidden>▾</span>
      </button>)}
      {open === 'theme' && (
        <>
          <div className="pop-backdrop" onPointerDown={() => setOpen(null)} />
          <div className="theme-pop" role="dialog" aria-label="Pick a theme">
            <div className="theme-pop-title">Theme</div>
            {LOOKS.map((l) => (
              <button
                key={l.id}
                className={'theme-choice' + (l.id === cur.id ? ' on' : '')}
                onClick={() => {
                  setTheme(l.id);
                  setOpen(null);
                }}
              >
                <span className="theme-swatch" style={{ background: `linear-gradient(135deg, ${l.body} 0 50%, ${l.cap} 50% 100%)` }} />
                <span className="theme-text">
                  <b>
                    {l.icon} {l.name}
                  </b>
                  <span>{l.blurb}</span>
                </span>
              </button>
            ))}
            <p className="theme-note">Themes only change the look. Bunker shapes and everything you can do stay the same.</p>
          </div>
        </>
      )}
    </span>
  );
}
