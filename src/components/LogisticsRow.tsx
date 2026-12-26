import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { openedTeamApp } from '../lib/ticker';

/**
 * The team's flights, rides, and house live in their own private app (repo team-logistics), which signs people in
 * itself. Dodgy only shows it. It must stay a sewmischief.com address: an iPhone blocks sign-in cookies for any
 * other site shown inside a page.
 */
export const LOGISTICS = 'https://logistics.sewmischief.com/';

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const SUITCASE = (
  <svg viewBox="0 0 24 24" {...S} aria-hidden="true">
    <rect x="3.5" y="8" width="17" height="12" rx="2" />
    <path d="M9 8V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V8M8 8v12M16 8v12" />
  </svg>
);

const BUBBLE = (
  <svg viewBox="0 0 24 24" {...S} aria-hidden="true">
    <path d="M4 5h16v11H11l-4.5 4v-4H4zM8 9h8M8 12.5h5" />
  </svg>
);

const RECEIPT = (
  <svg viewBox="0 0 24 24" {...S} aria-hidden="true">
    <path d="M5 3h14v18l-2.5-1.6L14 21l-2-1.6L10 21l-2.5-1.6L5 21z" />
    <path d="M14.5 8.3c-.5-.8-1.4-1.2-2.5-1.2-1.4 0-2.5.7-2.5 1.9 0 2.7 5 1.2 5 3.9 0 1.2-1.1 1.9-2.5 1.9-1.2 0-2.1-.4-2.6-1.3M12 5.7v10.6" />
  </svg>
);
/** Logistics on the Team page (Goldy, Dec 23: "so that we only need to download and use one app"). */
export const LogisticsRow = () => <AppRow name="Logistics" about="Flights, rides, and the house" icon={SUITCASE} src={LOGISTICS} />;

/** The team's Discord messages, newest first (Goldy, Dec 23: "like an rss feed"). The same app shows them, to signed-in teammates only. */
export const MessagesRow = () => <AppRow name="Messages" about="What the team is saying in Discord" icon={BUBBLE} src={LOGISTICS + '#messages'} />;

/** Who paid, and who owes: our own list, in the same app (Goldy, Dec 25). */
export const ExpensesRow = () => <AppRow name="Expenses" about="Who paid, and who owes" icon={RECEIPT} src={LOGISTICS + '#expenses'} />;

interface AppPart {
  name: string;
  src: string;
}
function AppRow({ name, about, icon, src }: AppPart & { about: string; icon: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="team-row" onClick={() => setOpen(true)}>
        {icon}
        <span>
          <b>{name}</b>
          <small>{about}</small>
        </span>
      </button>
      {open && <AppPage name={name} src={src} back="Team" onClose={() => setOpen(false)} />}
    </>
  );
}

/** The whole screen, with a way back. The app inside loads only now. */
export function AppPage({ name, src, back, onClose }: AppPart & { back: string; onClose: () => void }) {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    openedTeamApp();
    const on = () => setOnline(true);
    window.addEventListener('online', on);
    return () => window.removeEventListener('online', on);
  }, []);
  return createPortal(
    <div className="lg-page" role="dialog" aria-modal="true" aria-label={name}>
      <header>
        <button className="fm-back" onClick={onClose} autoFocus>
          <span aria-hidden="true">‹</span> {back}
        </button>
        <b>{name}</b>
      </header>
      {online ? (
        <iframe src={src} title={`Team ${name.toLowerCase()}`} allow="clipboard-write" />
      ) : (
        <p>{name} needs internet. It opens here once you have signal.</p>
      )}
    </div>,
    document.body,
  );
}
