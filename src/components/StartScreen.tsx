import { lazy, Suspense, useEffect, useState } from 'react';
import { homeField, type HomeField } from '../events/homeEvent';
import FieldThumb from '../sandbox/FieldThumb';
import { useGuidePage } from './Guide';
import { useHomeLabel } from './DodgyMenu';
import { homeBlobs, useHomeBg } from '../lib/homeBg';
import { SECTION_ICON } from '../lib/sectionIcons';
import { tickerState } from '../lib/ticker';
import { usesTeam } from '../plans/gate';

// Loads only on a device where the team's app was opened.
const MessageTicker = lazy(() => import('./MessageTicker'));

/**
 * Home (Goldy's pick from AC's outdoor package, Dec 18): the field, as big as the screen allows, and four big
 * buttons in thumb reach: Field, Scout, Review, and Team (Goldy, Dec 25: Plan went into Field, and Team became one of
 * the four). Everything else is in the Dodgy menu (top left).
 * - The field is the event's main layout (the Live event, or the one picked with Switch in the Dodgy menu), or the
 *   default one with no event; tap it, or Field, to Plan on it. With no layout to show, both open Fields.
 * - Until an event's layout is out, the "Waiting for layout" field stands in for it, and a tap on it opens Build.
 * - The event's name (or the layout's) shows over the field only when turned on in the Dodgy menu (off by default).
 * - The team's messages slide across the very bottom, only for people signed in to Logistics (MessageTicker.tsx).
 * - Sideways and on iPad, the buttons stand in a column beside the field.
 */

const ICON = SECTION_ICON;

export interface StartProps {
  /** Field: Plan on a layout, in Fields, where Build, Walk, Play, and the other fields are in the menu. */
  onPlan: (layoutId: string) => void;
  /** Build, on the "Waiting for layout" field. */
  onBuild: (layoutId: string) => void;
  /** Scout: Live's Now page. */
  onScout: () => void;
  onReview: () => void;
  /** Fields' own page (the layouts, their options, and New), when there's no layout to open yet. */
  onFields: () => void;
  /** Team: messages, logistics, expenses, and our roster. */
  onTeam: (page?: 'chat') => void;
}

export default function StartScreen(p: StartProps) {
  useGuidePage('home');
  const [home, setHome] = useState<HomeField | undefined>(undefined);
  const [label] = useHomeLabel();
  const bg = useHomeBg();
  const [pics, setPics] = useState<string[]>([]);
  useEffect(() => {
    const show = () => void homeField().catch(() => ({ ev: null })).then(setHome);
    show();
    // The team's default tournament, on a device that uses the team's app. It loads after Home is up.
    if (!usesTeam()) return;
    let here = true;
    const look = () => {
      if (!document.hidden) void import('../events/teamTournament').then((m) => m.followTeam(() => here)).then((changed) => changed && here && show());
    };
    look();
    document.addEventListener('visibilitychange', look);
    window.addEventListener('online', look);
    return () => {
      here = false;
      document.removeEventListener('visibilitychange', look);
      window.removeEventListener('online', look);
    };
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
  const { field, waiting, name } = home;
  const openField = () => (field ? p.onPlan(field) : p.onFields());
  const mode = (k: keyof typeof ICON, title: string, go: () => void) => (
    <button className={'start-mode start-mode-' + k} onClick={go}>
      {ICON[k]}
      <span>{title}</span>
    </button>
  );
  return (
    <div className="start">
      <div className="start-top">
        {label && name && <b className="start-label">{name}</b>}
        {pics.length > 0 && bg.kind === 'slides' ? (
          <div className="start-field start-show" aria-label={bg.name}>
            {pics.map((u) => (
              <img key={u} src={u} alt="" />
            ))}
          </div>
        ) : pics.length > 0 ? (
          <button className="start-field" onClick={openField} aria-label={field ? 'Plan on ' + name : 'Fields'}>
            <img className="start-pic" src={pics[0]} alt="" />
          </button>
        ) : field ? (
          <button className="start-field" onClick={() => p.onPlan(field)} aria-label={'Plan on ' + name}>
            <FieldThumb key={field} id={field} tone="day" fill />
          </button>
        ) : waiting ? (
          <button className="start-field" onClick={() => p.onBuild(waiting)} aria-label={`Waiting for the ${name} layout`}>
            <FieldThumb id={waiting} tone="day" fill />
          </button>
        ) : (
          <NoLayout event={name} onFields={p.onFields} />
        )}
      </div>
      <div className="start-modes">
        {mode('field', 'Field', openField)}
        {mode('scout', 'Scout', p.onScout)}
        {mode('review', 'Review', p.onReview)}
        {mode('team', 'Team', () => p.onTeam())}
      </div>
      {tickerState() && (
        <Suspense fallback={tickerState() === 'on' && navigator.onLine && <div className="ticker" />}>
          <MessageTicker onOpen={() => p.onTeam('chat')} />
        </Suspense>
      )}
    </div>
  );
}

/** In place of the field: with no layout for this event yet, or with no event at all. It opens Fields. */
function NoLayout({ event, onFields }: { event?: string; onFields: () => void }) {
  return (
    <button className="start-field start-fields" onClick={onFields}>
      <FieldsPic />
      <b>{event ?? 'Fields'}</b>
      <span>{event ? 'No layout yet. This opens Fields.' : 'Build a layout, or pick one to walk around on'}</span>
    </button>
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
