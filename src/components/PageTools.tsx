import { createContext, useContext, useEffect, useState } from 'react';
import type { ViewStyle } from '../lib/types';
import { LOOKS, lookById } from '../lib/look';
import { FONTS, fontId, fontReady, setFont as putFont, type FontId } from '../lib/font';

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

/** The theme list, a page of the Dodgy menu. */
export function ThemePop({ onClose }: { onClose: () => void }) {
  const { theme, setTheme, themeColors, setThemeColors, font = fontId(), setFont } = useContext(ThemeContext);
  const cur = lookById(theme);
  return (
    <div className="theme-pop" role="group" aria-label="Pick a theme">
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
            <b>{l.name}</b>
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
    </div>
  );
}
