import { useEffect, useState, type ReactNode } from 'react';
import { listEvents, liveEvent, loadEvent } from '../events/store';
import { CURRENT_EVENT, leadEvent } from '../events/pick';
import type { DodgyEvent } from '../events/types';
import FieldThumb from '../sandbox/FieldThumb';
import { GuideButton, useGuidePage } from './Guide';

/**
 * Home, "Field first" in Lodge by day (Goldy's picks I and J, Dec 16): the layout IS the home screen.
 * - Top: the event (Live, or the one being set up next); tap it to change events.
 * - The event's main layout; tap it to Plan on it. With no event layout, a Fields button takes its place.
 * - Bottom, in thumb reach: Walk in 3D and Change field, then Plan, Scout, and Review.
 * Fields, Library, and Rules are in the menu (side bar on iPad, tab bar on iPhone).
 */

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const ic = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" {...S} aria-hidden="true">
    {d}
  </svg>
);
const ICON = {
  plan: ic(<><path d="M4 20l4-12 4 6 4-9 4 15" /><circle cx="8" cy="8" r="1.5" /></>),
  scout: ic(<><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4h6v3H9zM9 13l2 2 4-4" /></>),
  review: ic(<path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />),
  walk: ic(<><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" /><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" /></>),
  fields: ic(<><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M12 5v14M3 12h3M18 12h3" /></>),
  pine: ic(<><path d="M12 2l5 7h-3l4 6h-4l3 5H7l3-5H6l4-6H7z" /><path d="M12 20v2" /></>),
};

export interface StartProps {
  /** Plan on a layout. */
  onPlan: (layoutId: string) => void;
  /** Walk a layout in 3D. */
  onWalk3d: (layoutId: string) => void;
  /** Scout: Live's Now page. */
  onScout: () => void;
  onReview: () => void;
  /** Change event: Prep › Events. */
  onEvents: () => void;
  /** Fields: its own page lists the layouts, their options, and New. */
  onFields: () => void;
}

export default function StartScreen(p: StartProps) {
  useGuidePage('home');
  const [live, setLive] = useState<DodgyEvent | null | undefined>(undefined);
  /** Normal days: the event being set up (the one picked last, else the newest). */
  const [next, setNext] = useState<DodgyEvent | null>(null);
  useEffect(() => {
    void liveEvent()
      .catch(() => undefined)
      .then((e) => setLive(e ?? null));
    void (async () => {
      const lead = leadEvent(await listEvents(), localStorage.getItem(CURRENT_EVENT));
      if (lead && lead.status !== 'closed') setNext((await loadEvent(lead.id)) ?? null);
    })().catch(() => {});
  }, []);
  if (live === undefined) return <div className="start" />;
  const ev = live ?? next;
  const main = ev?.layoutIds[0];
  const mode = (k: 'plan' | 'scout' | 'review', title: string, go: () => void) => (
    <button className="start-mode" onClick={go}>
      {ICON[k]}
      <span>{title}</span>
    </button>
  );
  return (
    <div className="start">
      <Ridge />
      <div className="start-bar">
        <button className="start-event" onClick={p.onEvents} aria-label="Change event">
          <b>{ev ? ev.name : 'No event yet'} <span aria-hidden="true">▾</span></b>
          <span>
            {ICON.pine} {live ? 'Live this weekend' : ev ? 'Next up · Off season' : 'Off season · Events'}
          </span>
        </button>
        <GuideButton />
      </div>
      {main ? (
        <button className="start-field" onClick={() => p.onPlan(main)} aria-label={'Plan on ' + ev!.name}>
          <FieldThumb id={main} tone="day" />
        </button>
      ) : (
        <button className="start-field start-fields" onClick={p.onFields}>
          <FieldsPic />
          <b>Fields</b>
          <span>Build a layout, or pick one to walk around on</span>
        </button>
      )}
      <div className="start-dock">
        <div className="start-tools">
          {main && (
            <button className="start-tool" onClick={() => p.onWalk3d(main)}>
              {ICON.walk}
              <span>Walk in 3D</span>
            </button>
          )}
          <button className="start-tool" onClick={p.onFields}>
            {ICON.fields}
            <span>{main ? 'Change field' : 'Fields'}</span>
          </button>
        </div>
        <div className="start-modes">
          {mode('plan', 'Plan', () => (main ? p.onPlan(main) : p.onEvents()))}
          {mode('scout', 'Scout', p.onScout)}
          {mode('review', 'Review', p.onReview)}
        </div>
      </div>
    </div>
  );
}

/**
 * The Fields button's picture (no event layout yet): a simple layout with a few bunkers in their real shapes,
 * a Dorito, cans, bricks, and a snake beam, on a 10 ft grid (the field is 150 by 120 ft).
 */
function FieldsPic() {
  const grid = [];
  for (let f = 10; f < 150; f += 10) grid.push(`M${f} 0V120`);
  for (let f = 10; f < 120; f += 10) grid.push(`M0 ${f}H150`);
  return (
    <svg className="start-fields-pic" viewBox="0 0 150 120" aria-hidden="true">
      <rect width="150" height="120" rx="6" fill="#e1e7d9" />
      <path d={grid.join('')} stroke="#8f9f8a59" strokeWidth="0.5" />
      <path d="M75 0V120" stroke="#6b7565aa" strokeWidth="0.8" strokeDasharray="3 3" />
      <g fill="#9a6a52" stroke="#2e261d66" strokeWidth="0.6">
        <rect x="18" y="22" width="34" height="4" rx="2" />
        <rect x="98" y="94" width="34" height="4" rx="2" />
        <polygon points="40,50 46,61 34,61" />
        <polygon points="110,70 116,59 104,59" />
        <rect x="71" y="52" width="8" height="16" rx="1.2" />
        <rect x="16" y="78" width="10" height="7" rx="1.2" />
        <rect x="124" y="35" width="10" height="7" rx="1.2" />
        <circle cx="56" cy="90" r="3" />
        <circle cx="94" cy="30" r="3" />
      </g>
    </svg>
  );
}

/** The faint pine ridge along the bottom. Drawn once, never animated. */
function Ridge() {
  return (
    <svg className="start-ridge" viewBox="0 0 902 70" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 70V50l30-18 20 12 26-30 22 22 18-10 30 24 40-36 22 20 26-14 34 26 30-22 24 14 28-30 26 24 22-8 36 26 30-30 24 18 26-12 30 22 28-28 22 16 30-20 26 26 34-32 22 22 26-10 30 20 24-16 28 18 34-30 26 28 22-12 30 20 24-14V70z" />
    </svg>
  );
}
