import { MODE_NAMES, type Mode, type ModeTab } from './modes';

/** The pages inside the mode you're in, as one row of tabs along the top. */
export default function ModeTabs({ mode, tabs, on, onGo }: { mode: Mode; tabs: ModeTab[]; on?: string; onGo: (t: ModeTab) => void }) {
  return (
    <nav className={'mode-tabs mode-' + mode} aria-label={MODE_NAMES[mode]}>
      <b className="mode-name">{MODE_NAMES[mode]}</b>
      {tabs.map((t) => (
        <button key={t.key} className={'mode-tab' + (t.key === on ? ' on' : '')} aria-current={t.key === on ? 'page' : undefined} onClick={() => onGo(t)}>
          {t.label}
        </button>
      ))}
    </nav>
  );
}
