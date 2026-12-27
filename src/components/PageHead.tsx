import type { ReactNode } from 'react';
import { LINE_ICON } from '../lib/lineIcons';
import type { GuidePage } from '../lib/guide';
import { useGuidePage } from './Guide';

/**
 * Every page's top line (Goldy, Dec 26: "These menus suck, and don't look like the rest of dodgy"): the title beside the
 * logo, a green line under it to pick the event or go back up, and one round + for adding. The page's other buttons
 * are in the Dodgy menu (useDodgyItems), and so is the guide.
 */
export default function PageHead({ page, title, sub, add, children }: {
  /** Which guide this page uses. */
  page?: GuidePage;
  title: ReactNode;
  /** Under the title: a PagePick, a PageUp, or a few words. */
  sub?: ReactNode;
  add?: { label: string; onClick: () => void; disabled?: boolean };
  children?: ReactNode;
}) {
  return (
    <header className="pg-head">
      {page && <GuideFor page={page} />}
      <div className="pg-title">
        <h1>{title}</h1>
        {sub && <div className="pg-sub">{sub}</div>}
      </div>
      {children}
      {add && (
        <button className="pg-add" onClick={add.onClick} disabled={add.disabled} aria-label={add.label} title={add.label}>
          {LINE_ICON.plus}
        </button>
      )}
    </header>
  );
}

function GuideFor({ page }: { page: GuidePage }) {
  useGuidePage(page);
  return null;
}

/** The green way back up to the page this one is part of. */
export function PageUp({ to, onClick }: { to: string; onClick: () => void }) {
  return (
    <button className="pg-link" onClick={onClick}>
      ‹ {to}
    </button>
  );
}

/** A picker that reads as its current value and an arrow. The real select lies over it, so the device shows its own list. */
export function PagePick({ label, text, value, onChange, filter = false, children }: {
  label: string;
  /** What it says now. */
  text: string;
  value: string;
  onChange: (v: string) => void;
  /** A full-width box above a list, not the green line under a title. */
  filter?: boolean;
  children: ReactNode;
}) {
  return (
    <span className={filter ? 'pg-filter' : 'pg-link pg-pick'}>
      <span>{text}</span>
      {LINE_ICON.down}
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        {children}
      </select>
    </span>
  );
}
