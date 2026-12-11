import { createContext, useContext, useState } from 'react';
import type { ViewStyle } from '../lib/types';
import { LOOKS, lookById } from '../lib/look';
import { HOWTO, type HowPage } from '../lib/howto';

/** The current theme and a way to change it, for every page. */
export const ThemeContext = createContext<{ theme?: ViewStyle; setTheme: (t: ViewStyle) => void }>({ setTheme: () => {} });

/** Theme picker and How-to buttons. Put one in every page's header. */
export default function PageTools({ page, compact = false, noTheme = false }: { page: HowPage; compact?: boolean; noTheme?: boolean }) {
  const { theme, setTheme } = useContext(ThemeContext);
  const [open, setOpen] = useState<'theme' | 'how' | null>(null);
  const cur = lookById(theme);
  return (
    <span className="page-tools">
      {!noTheme && (<button className={'btn tool-btn theme-btn' + (open === 'theme' ? ' on' : '')} onClick={() => setOpen(open === 'theme' ? null : 'theme')} aria-label={'Theme (now ' + cur.name + '). Tap to pick a theme.'} aria-expanded={open === 'theme'}>
        <span className="tool-name">Theme</span>
        <span className="tool-caret" aria-hidden>▾</span>
      </button>)}
      <button className="btn tool-btn how-btn" onClick={() => setOpen('how')} aria-label="How to">
        <span className="tool-icon">?</span>
        {!compact && <span className="tool-name">How to</span>}
      </button>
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
      {open === 'how' && <HowTo page={page} onClose={() => setOpen(null)} />}
    </span>
  );
}

/** Step-by-step walk-through for the page you're on. Tap outside or ✕ to close. */
export function HowTo({ page, onClose }: { page: HowPage; onClose: () => void }) {
  const topics = HOWTO[page];
  const [topic, setTopic] = useState<number | null>(topics.length === 1 ? 0 : null);
  const [step, setStep] = useState(0);
  const t = topic === null ? null : topics[topic];
  return (
    <div className="sheet-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet howto" role="dialog" aria-label="How to">
        <div className="sheet-head">
          <h2>{t ? t.title : 'How to…'}</h2>
          <button className="btn ghost" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {!t ? (
          <div className="menu-list">
            {topics.map((x, i) => (
              <button
                key={x.title}
                className="btn howto-topic"
                onClick={() => {
                  setTopic(i);
                  setStep(0);
                }}
              >
                <span className="howto-emoji">{x.icon}</span>
                {x.title}
              </button>
            ))}
          </div>
        ) : (
          <>
            <div className="howto-step">
              <div className="howto-num">
                Step {step + 1} of {t.steps.length}
              </div>
              <p className="howto-text">{t.steps[step]}</p>
            </div>
            <div className="howto-dots">
              {t.steps.map((_, i) => (
                <span key={i} className={'howto-dot' + (i === step ? ' on' : '')} onClick={() => setStep(i)} />
              ))}
            </div>
            <div className="sheet-actions">
              {topics.length > 1 && (
                <button className="btn ghost-text" onClick={() => setTopic(null)}>
                  All topics
                </button>
              )}
              <span className="spacer" />
              <button className="btn" disabled={step === 0} onClick={() => setStep(step - 1)}>
                ‹ Back
              </button>
              {step < t.steps.length - 1 ? (
                <button className="btn primary" onClick={() => setStep(step + 1)}>
                  Next ›
                </button>
              ) : (
                <button className="btn primary" onClick={onClose}>
                  Got it
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
