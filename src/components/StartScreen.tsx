import { useEffect, useState, type ReactNode } from 'react';
import { homeEvent } from '../events/homeEvent';
import type { DodgyEvent } from '../events/types';
import FieldThumb from '../sandbox/FieldThumb';
import { useGuidePage } from './Guide';
import { useHomeLabel } from './DodgyMenu';
import { homeBlobs, useHomeBg } from '../lib/homeBg';

/**
 * Home (Goldy's pick from AC's outdoor package, Dec 18): the field, as big as the screen allows, and four big
 * buttons in thumb reach: Field, Plan, Scout, and Review (Goldy, Dec 20: Field replaced 3D and went first). Everything
 * else is in the Dodgy menu (top left).
 * - The field is the event's main layout (the Live event, or the one being set up next); tap it to Plan on it.
 *   With no event layout, a Fields button takes its place.
 * - The event's name shows over the field only when turned on in the Dodgy menu (off by default).
 * - Sideways and on iPad, the buttons stand in a column beside the field.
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
  field: ic(<><rect x="3" y="5" width="18" height="14" rx="1.5" /><path d="M12 5v14" /><path d="M7 9l1.5 2.5h-3zM16 15l1.5-2.5h-3z" /></>),
};

export interface StartProps {
  /** Plan on a layout. */
  onPlan: (layoutId: string) => void;
  /** Scout: Live's Now page. */
  onScout: () => void;
  onReview: () => void;
  /** Events (Prep): Plan goes here when there's no event layout yet. */
  onEvents: () => void;
  /** Fields: its own page lists the layouts, their options, and New. */
  onFields: () => void;
}

export default function StartScreen(p: StartProps) {
  useGuidePage('home');
  const [home, setHome] = useState<{ ev: DodgyEvent | null; live: boolean } | undefined>(undefined);
  const [label] = useHomeLabel();
  const bg = useHomeBg();
  const [pics, setPics] = useState<string[]>([]);
  useEffect(() => {
    void homeEvent()
      .catch(() => ({ ev: null, live: false }))
      .then(setHome);
  }, []);
  // Your picture or slide show (picked in the Dodgy menu): loaded from this device.
  useEffect(() => {
    let urls: string[] = [];
    let live = true;
    void homeBlobs(bg)
      .catch(() => [])
      .then((bs) => {
        if (!live) return;
        urls = bs.map((b) => URL.createObjectURL(b));
        setPics(urls);
      });
    return () => {
      live = false;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [bg]);
  if (home === undefined) return <div className="start" />;
  const ev = home.ev;
  const main = ev?.layoutIds[0];
  // A picked layout shows (and opens) instead of the event's.
  const shown = bg.kind === 'layout' ? bg.id : main;
  const mode = (k: keyof typeof ICON, title: string, go: () => void) => (
    <button className={'start-mode start-mode-' + k} onClick={go}>
      {ICON[k]}
      <span>{title}</span>
    </button>
  );
  return (
    <div className="start">
      <div className="start-top">
        {label && ev && <b className="start-label">{ev.name}</b>}
        {pics.length > 0 && bg.kind === 'slides' ? (
          <div className="start-field start-show" aria-label={bg.name}>
            {pics.map((u) => (
              <img key={u} src={u} alt="" />
            ))}
          </div>
        ) : pics.length > 0 ? (
          <button className="start-field" onClick={() => (main ? p.onPlan(main) : p.onFields())} aria-label={main ? 'Plan on ' + ev!.name : 'Fields'}>
            <img className="start-pic" src={pics[0]} alt="" />
          </button>
        ) : shown ? (
          <button className="start-field" onClick={() => p.onPlan(shown)} aria-label={bg.kind === 'layout' ? 'Plan on this layout' : 'Plan on ' + ev!.name}>
            <FieldThumb key={shown} id={shown} tone="day" fill />
          </button>
        ) : (
          <button className="start-field start-fields" onClick={p.onFields}>
            <FieldsPic />
            <b>Fields</b>
            <span>Build a layout, or pick one to walk around on</span>
          </button>
        )}
      </div>
      <div className="start-modes">
        {mode('field', 'Field', p.onFields)}
        {mode('plan', 'Plan', () => (main ? p.onPlan(main) : p.onEvents()))}
        {mode('scout', 'Scout', p.onScout)}
        {mode('review', 'Review', p.onReview)}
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
