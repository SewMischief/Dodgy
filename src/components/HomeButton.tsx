import { createContext, useContext } from 'react';
import { GuideButton } from './Guide';

/** Jumps straight back to the home page from anywhere. App provides the handler. */
export const GoHomeContext = createContext<() => void>(() => {});

/** House button, with the ? guide right next to it. Top left on every page. */
export default function HomeButton() {
  const goHome = useContext(GoHomeContext);
  return (
    <>
    <button className="btn home-btn" onClick={goHome} aria-label="Home" title="Home">
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <path d="M3 11.2 12 3.5l9 7.7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M5.5 9.6V20h4.6v-5.6h3.8V20h4.6V9.6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
      </svg>
    </button>
    <GuideButton />
    </>
  );
}
