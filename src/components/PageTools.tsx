import { createContext, useContext, useEffect, useState } from 'react';
import type { ViewStyle } from '../lib/types';
import { LOOKS, lookById } from '../lib/look';
import { FONTS, fontId, fontReady, setFont as putFont, type FontId } from '../lib/font';
import type { GuidePage } from '../lib/guide';
import { useGuidePage } from './Guide';

/** The current theme and a way to change it, for every page. */
export const ThemeContext = createContext<{ theme?: ViewStyle; setTheme: (t: ViewStyle) => void; themeColors?: boolean; setThemeColors?: (on: boolean) => void; font?: FontId; setFont?: (f: FontId) => void }>({ setTheme: () => {} });

/** The app's font pick for ThemeContext. Canvas text (field labels, 3D signs) drawn before the font file arrived used
 * the fallback, so the app draws once more when it is ready. */
export function useFontPick(): { font: FontId; setFont: (f: FontId) => void } {
  const [font, setPick] = useState<FontId>(fontId);
  const [, redraw] = useState(0);
  useEffect(() => {
    let on = true;
    void fontReady().then(() => on && redraw((n) => n + 1));
    return () => {
      on = false;
    };
  }, [font]);
  return {
    font,
    setFont: (f) => {
      putFont(f);
      setPick(f);
    },
  };
}

/**
 * Theme picker. Put one in every page's header: it also tells the ? guide (top left) which page this is.
 */
export default function PageTools({ page, noTheme = false, corner = false }: { page: GuidePage; compact?: boolean; noTheme?: boolean; corner?: boolean }) {
  const { theme, setTheme } = useContext(ThemeContext);
  const [open, setOpen] = useState<'theme' | null>(null);
  useGuidePage(page);
  if (noTheme) return null;
  const cur = lookById(theme);
  return (
    <span className="page-tools">
      {corner ? (
        /* Square theme button for the top-left corner, next to the house and ? (Goldy, Dec 11). */
        <button className={'btn corner-sq theme-corner-btn' + (open === 'theme' ? ' on' : '')} onClick={() => setOpen(open === 'theme' ? null : 'theme')} aria-label={'Theme (now ' + cur.name + '). Tap to pick a theme.'} aria-expanded={open === 'theme'} title="Theme">
          <span className="corner-swatch" aria-hidden style={{ background: `linear-gradient(135deg, ${cur.body} 0 50%, ${cur.cap} 50% 100%)` }} />
          <span className="sq-label">Theme</span>
        </button>
      ) : (
        <button className={'btn tool-btn theme-btn' + (open === 'theme' ? ' on' : '')} onClick={() => setOpen(open === 'theme' ? null : 'theme')} aria-label={'Theme (now ' + cur.name + '). Tap to pick a theme.'} aria-expanded={open === 'theme'}>
          <span className="tool-name">Theme</span>
          <span className="tool-caret" aria-hidden>▾</span>
        </button>
      )}
      {open === 'theme' && <ThemePop corner={corner} onClose={() => setOpen(null)} />}
    </span>
  );
}

/** The theme list that pops up from a Theme button (page headers and the side bar). */
export function ThemePop({ corner = false, rail = false, page = false, onClose }: { corner?: boolean; rail?: boolean; page?: boolean; onClose: () => void }) {
  const { theme, setTheme, themeColors, setThemeColors, font = fontId(), setFont } = useContext(ThemeContext);
  const cur = lookById(theme);
  return (
        <>
          {!page && <div className="pop-backdrop" onPointerDown={() => onClose()} />}
          <div className={'theme-pop' + (corner ? ' left' : '') + (rail ? ' rail' : '') + (page ? ' in-menu' : '')} role="dialog" aria-label="Pick a theme">
            <div className="theme-pop-title">Theme</div>
            {LOOKS.map((l) => (
              <button
                key={l.id}
                className={'theme-choice' + (l.id === cur.id ? ' on' : '')}
                onClick={() => {
                  setTheme(l.id);
                  onClose();
                }}
              >
                <span className="theme-swatch" style={{ background: `linear-gradient(135deg, ${l.body} 0 50%, ${l.cap} 50% 100%)` }} />
                <span className="theme-text">
                  <b>
                    <span className="theme-icon">{l.icon} </span>{l.name}
                  </b>
                  <span>{l.blurb}</span>
                </span>
              </button>
            ))}
            {setThemeColors && (
              <label className="dm-row theme-colors">
                <span>Bunker colors match theme</span>
                <input type="checkbox" className="dm-switch" checked={!!themeColors} onChange={(e) => setThemeColors(e.target.checked)} />
              </label>
            )}
            {setFont && (
              <div className="font-pick" role="group" aria-label="Font">
                <div className="theme-pop-title">Font</div>
                <div className="font-pick-row">
                  {FONTS.map((f) => (
                    <button key={f.id} className={'font-choice' + (f.id === font ? ' on' : '')} aria-pressed={f.id === font} onClick={() => setFont(f.id)}>
                      {f.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <p className="theme-note">Themes only change the look. Bunker shapes and everything you can do stay the same.</p>
          </div>
        </>
  );
}
