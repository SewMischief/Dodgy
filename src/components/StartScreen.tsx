import { useEffect, useState, type ReactNode } from 'react';
import { listEvents, liveEvent, loadEvent } from '../events/store';
import { CURRENT_EVENT, leadEvent } from '../events/pick';
import type { DodgyEvent } from '../events/types';
import { formatDates } from '../lib/marks';
import FieldThumb from '../sandbox/FieldThumb';
import { GuideButton, useGuidePage } from './Guide';

/**
 * Home (Goldy's picks, Dec 15: the menu of four "H", drawn as "Lodge by day" Q). Two states:
 * - During a tournament (an event is Live): that event's layout, with Plan, Scout, and Review.
 * - Normal days: laid out like the tournament view, but a big Fields button takes the layout's place (Goldy, Dec 15:
 *   "Like R"); the layouts, their options, and New layout are inside Fields. Plan opens the event being set up.
 * Library and Rules are in the menu; the ? guide sits top right. The colors are fixed (warm paper, walnut, forest green) whatever the theme,
 * with a few faint woodsy touches: wood grain menu, topo lines, stitched cards, and a pine ridge.
 */

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const ic = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" {...S} aria-hidden="true">
    {d}
  </svg>
);
const ICON = {
  plan: ic(<><path d="M4 20l4-12 4 6 4-9 4 15" /><circle cx="8" cy="8" r="1.5" /></>),
  scout: ic(<><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4h6v3H9zM9 13l2 2 4-4" /></>),
  review: ic(<path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />),
  pine: ic(<><path d="M12 2l5 7h-3l4 6h-4l3 5H7l3-5H6l4-6H7z" /><path d="M12 20v2" /></>),
};

export interface StartProps {
  /** Plan on the live event's main field. */
  onPlan: (layoutId: string) => void;
  /** Scout: Live's Now page. */
  onScout: () => void;
  onReview: () => void;
  /** Change event / Events: Prep › Events. */
  onEvents: () => void;
  /** Fields: its own page lists the layouts, their options, and New. */
  onFields: () => void;
}

export default function StartScreen(p: StartProps) {
  useGuidePage('home');
  const [live, setLive] = useState<DodgyEvent | null | undefined>(undefined);
  /** Normal days: the event Plan opens (the one picked last, else the newest being set up). */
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
  const door = (k: 'plan' | 'scout' | 'review', tint: string, title: string, sub: string, go: () => void) => (
    <button className={'start-door tint-' + tint} onClick={go}>
      <span className="start-door-icon">{ICON[k]}</span>
      <b>{title}</b>
      <span>{sub}</span>
    </button>
  );
  const main = live?.layoutIds[0];
  return (
    <div className="start">
      <Decor />
      <div className="start-guide">
        <GuideButton />
      </div>
      <div className="start-body">
        {live ? (
          <>
            <div className="start-kicker">{ICON.pine} Live this weekend</div>
            <div className="start-title">
              <h1>{live.name}</h1>
              <button className="start-link" onClick={p.onEvents}>Change ›</button>
            </div>
            <p className="start-sub">{[formatDates(live.start, live.end), live.place].filter(Boolean).join(' · ')}</p>
            {main && (
              <button className="start-card start-big-field" onClick={() => p.onPlan(main)} aria-label={'Plan on ' + live.name}>
                <FieldThumb id={main} tone="lodge" />
              </button>
            )}
            <div className="start-doors">
              {door('plan', 'sage', 'Plan', 'Breakouts and lanes', () => main ? p.onPlan(main) : p.onEvents())}
              {door('scout', 'walnut', 'Scout', 'Track a game', p.onScout)}
              {door('review', 'plum', 'Review', 'Games and stats', p.onReview)}
            </div>
          </>
        ) : (
          <>
            <div className="start-title">
              <div className="start-kicker">{ICON.pine} Off season</div>
              <button className="start-link" onClick={p.onEvents}>Events ›</button>
            </div>
            <button className="start-card start-fields" onClick={p.onFields}>
              <FieldsPic />
              <b>Fields</b>
              <span>Build a layout, or pick one to walk around on</span>
            </button>
            <div className="start-doors">
              {door('plan', 'sage', 'Plan', next ? 'For ' + next.name : 'Breakouts and lanes', () => (next?.layoutIds[0] ? p.onPlan(next.layoutIds[0]) : p.onEvents()))}
              {door('scout', 'walnut', 'Scout', 'Track a game', p.onScout)}
              {door('review', 'plum', 'Review', 'Games and stats', p.onReview)}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/**
 * The Fields button's picture (Goldy, Dec 15): a simple layout with a few bunkers in their real shapes, a Dorito,
 * cans, bricks, and a snake beam, on a 10 ft grid (the field is 150 by 120 ft).
 */
function FieldsPic() {
  const grid = [];
  for (let f = 10; f < 150; f += 10) grid.push(`M${f} 0V120`);
  for (let f = 10; f < 120; f += 10) grid.push(`M0 ${f}H150`);
  return (
    <svg className="start-fields-pic" viewBox="0 0 150 120" aria-hidden="true">
      <rect width="150" height="120" rx="6" fill="#7d9670" />
      <path d={grid.join('')} stroke="#ffffff33" strokeWidth="0.5" />
      <path d="M75 0V120" stroke="#ffffffaa" strokeWidth="0.8" strokeDasharray="3 3" />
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

/** The faint woodsy touches: topo lines top right, a pine ridge along the bottom. Drawn once, never animated. */
function Decor() {
  return (
    <>
      <svg className="start-topo" viewBox="0 0 420 300" aria-hidden="true">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <ellipse key={i} cx="300" cy="120" rx={60 + i * 34} ry={34 + i * 22} transform={`rotate(${-12 + i * 3} 300 120)`} />
        ))}
      </svg>
      <svg className="start-ridge" viewBox="0 0 902 70" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 70V50l30-18 20 12 26-30 22 22 18-10 30 24 40-36 22 20 26-14 34 26 30-22 24 14 28-30 26 24 22-8 36 26 30-30 24 18 26-12 30 22 28-28 22 16 30-20 26 26 34-32 22 22 26-10 30 20 24-16 28 18 34-30 26 28 22-12 30 20 24-14V70z" />
      </svg>
    </>
  );
}
