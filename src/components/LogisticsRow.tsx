import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * The team's flights, rides, and house live in their own private app (repo team-logistics), which signs people in
 * itself. Dodgy only shows it. It must stay a sewmischief.com address: an iPhone blocks sign-in cookies for any
 * other site shown inside a page.
 */
const LOGISTICS = 'https://logistics.sewmischief.com/';

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const SUITCASE = (
  <svg viewBox="0 0 24 24" {...S} aria-hidden="true">
    <rect x="3.5" y="8" width="17" height="12" rx="2" />
    <path d="M9 8V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V8M8 8v12M16 8v12" />
  </svg>
);

/** Logistics on the Team page (Goldy, Dec 23: "so that we only need to download and use one app"). */
export function LogisticsRow() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="team-row" onClick={() => setOpen(true)}>
        {SUITCASE}
        <span>
          <b>Logistics</b>
          <small>Flights, rides, and the house</small>
        </span>
      </button>
      {open && <LogisticsPage onClose={() => setOpen(false)} />}
    </>
  );
}

/** The whole screen, with a way back. The app inside loads only now. */
function LogisticsPage({ onClose }: { onClose: () => void }) {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    window.addEventListener('online', on);
    return () => window.removeEventListener('online', on);
  }, []);
  return createPortal(
    <div className="lg-page" role="dialog" aria-modal="true" aria-label="Logistics">
      <header>
        <button className="fm-back" onClick={onClose} autoFocus>
          <span aria-hidden="true">‹</span> Team
        </button>
        <b>Logistics</b>
      </header>
      {online ? (
        <iframe src={LOGISTICS} title="Team logistics" allow="clipboard-write" />
      ) : (
        <p>Logistics needs internet. It opens here once you have signal.</p>
      )}
    </div>,
    document.body,
  );
}
