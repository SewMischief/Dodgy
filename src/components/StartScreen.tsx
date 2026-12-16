import { useEffect, useState, type ReactNode } from 'react';
import { liveEvent } from '../events/store';
import type { DodgyEvent } from '../events/types';
import { formatDates } from '../lib/marks';
import { listLayouts } from '../lib/store';
import FieldThumb from '../sandbox/FieldThumb';
import { listSandbox, newField } from '../sandbox/store';
import { recentLayouts, type Recent } from '../sandbox/recent';
import { GuideButton, useGuidePage } from './Guide';

/**
 * Home (Goldy's picks, Dec 15: the menu of four "H", drawn as "Lodge by day" Q). Two states:
 * - During a tournament (an event is Live): that event's layout, with Plan, Scout, and Review.
 * - Normal days: no specific layout. Fields leads: pick a layout to walk around on, or build a new one.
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
  build: ic(<><rect x="2.5" y="5" width="19" height="14" rx="2" /><path d="M12 5v14" /><circle cx="7" cy="12" r="1.6" /><path d="M16.5 10l2 3.2h-4z" /></>),
  walk: ic(<><circle cx="13" cy="4.5" r="1.6" /><path d="M10 21l2-6 3 3v3M9 12l2-4 4 2 2 3M11 8l-3 4" /></>),
  plus: ic(<path d="M12 5v14M5 12h14" />),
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
  /** Fields: walk a layout (a free one in Fields, an event's in its own editor), build (the shelf), or make a new one. */
  onWalk: (id?: string, free?: boolean) => void;
  onBuild: () => void;
  onMake: (id: string) => void;
}

export default function StartScreen(p: StartProps) {
  useGuidePage('home');
  const [live, setLive] = useState<DodgyEvent | null | undefined>(undefined);
  const [recent, setRecent] = useState<Recent[]>([]);
  useEffect(() => {
    void liveEvent()
      .catch(() => undefined)
      .then((e) => setLive(e ?? null));
    void Promise.all([listSandbox(), listLayouts()])
      .then(([free, all]) => setRecent(recentLayouts(free, all)))
      .catch(() => {});
  }, []);
  if (live === undefined) return <div className="start" />;
  const door = (k: 'plan' | 'scout' | 'review' | 'walk' | 'build', tint: string, title: string, sub: string, go: () => void) => (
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
            <div className="start-kicker">{ICON.pine} No tournament on</div>
            <div className="start-title">
              <h1>Fields</h1>
              <button className="start-link" onClick={p.onEvents}>Events ›</button>
            </div>
            <p className="start-sub">Build a layout, or pick one to walk around on</p>
            <div className="start-card start-layouts">
              {recent.map((l) => (
                <button key={l.id} className="start-layout" onClick={() => p.onWalk(l.id, l.free)}>
                  <FieldThumb id={l.id} tone="lodge" />
                  <b>{l.name}</b>
                </button>
              ))}
              <button className="start-layout start-new" onClick={() => void newField('New layout').then(p.onMake)}>
                <span className="start-new-box">{ICON.plus}</span>
                <b>New layout</b>
              </button>
            </div>
            <div className="start-doors">
              {door('walk', 'sage', 'Walk', 'Last layout, in 3D', () => p.onWalk())}
              {door('build', 'walnut', 'Build', 'Make or change one', p.onBuild)}
              {door('review', 'plum', 'Review', 'Past games and stats', p.onReview)}
            </div>
          </>
        )}
      </div>
    </div>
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
