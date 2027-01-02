import { useEffect, useRef, useState } from 'react';
import { openSettings, useDodgyItems } from '../components/DodgyMenu';
import { useGuidePage } from '../components/Guide';
import PlayIcon from '../components/PlayIcon';
import { Sheet } from '../components/Sheet';
import { Ic, LINE_ICON } from '../lib/lineIcons';
import type { LayoutSummary } from '../lib/store';
import { MODE_ICON } from '../sandbox/FieldChips';
import FieldThumb from '../sandbox/FieldThumb';
import { shortName } from './examples';

const SETTINGS = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 7h8.4M17.6 7H20M4 17h2.4M11.6 17H20" />
    <circle cx="15" cy="7" r="2.6" />
    <circle cx="9" cy="17" r="2.6" />
  </svg>
);

/**
 * Field Day's Home (Goldy, Jan 1: "look more like Dodgy’s. but like “build/walk/plan/play/settings”"): one layout, as big as
 * the screen allows, over five big buttons, in Dodgy's own Home style. Every other layout is on the same page: in a row
 * on an iPad (Goldy's pick FH-D), and behind a Switch layout bar on a phone (FH-E).
 */
export default function FieldHome({ layouts, now, onPick, onOpen, onNew, onMore }: {
  /** In the order they're shown. */
  layouts: LayoutSummary[];
  /** The one the buttons open. */
  now: LayoutSummary;
  onPick: (id: string) => void;
  onOpen: (mode: 'make' | 'walk' | 'plan', play?: boolean) => void;
  onNew: () => void;
  /** Rename, share, duplicate, and the rest. */
  onMore: (id: string) => void;
}) {
  useGuidePage('sandbox-shelf');
  const [list, setList] = useState(false);
  useDodgyItems([{ key: 'more', label: 'Rename, share, or copy', icon: LINE_ICON.copy, as: 'row', page: true, onClick: () => onMore(now.id) }]);
  // The one in use is in sight, also when it's far along the row.
  const on = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    on.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [now.id]);
  const mode = (title: string, icon: React.ReactNode, go: () => void) => (
    <button className="start-mode" onClick={go}>
      {icon}
      <span>{title}</span>
    </button>
  );
  const close = (fn: () => void) => () => {
    setList(false);
    fn();
  };
  return (
    <div className="start field-start">
      <div className="start-top">
        <button className="start-field" onClick={() => onOpen('walk')} aria-label={'Walk ' + now.name}>
          <FieldThumb key={now.id} id={now.id} tone="day" fill />
        </button>
      </div>
      <div className="field-side">
        <div className="field-strip" role="group" aria-label="Layouts">
          {layouts.map((l) => (
            <button key={l.id} ref={l.id === now.id ? on : undefined} className={l.id === now.id ? 'now' : ''} aria-pressed={l.id === now.id} aria-label={l.name} onClick={() => onPick(l.id)}>
              <FieldThumb id={l.id} tone="day" />
              <span>{shortName(l)}</span>
            </button>
          ))}
          <button className="field-new" onClick={onNew}>
            <i>{LINE_ICON.plus}</i>
            <span>New</span>
          </button>
        </div>
        <button className="field-switch" onClick={() => setList(true)}>
          <b>{now.name}</b>
          <span>Switch layout ›</span>
        </button>
        <div className="start-modes">
          {mode('Build', MODE_ICON.make, () => onOpen('make'))}
          {mode('Walk', MODE_ICON.walk, () => onOpen('walk'))}
          {mode('Plan', MODE_ICON.plan, () => onOpen('plan'))}
          {mode('Play', <PlayIcon size={28} />, () => onOpen('walk', true))}
          {mode('Settings', SETTINGS, openSettings)}
        </div>
      </div>
      {list && (
        <Sheet title="Switch layout" onClose={() => setList(false)}>
          <div className="field-list">
            <button className="field-new" onClick={close(onNew)}>
              <i>{LINE_ICON.plus}</i>
              <b>New field</b>
            </button>
            {layouts.map((l) => (
              <div key={l.id} className={l.id === now.id ? 'now' : ''}>
                <button aria-pressed={l.id === now.id} onClick={close(() => onPick(l.id))}>
                  <FieldThumb id={l.id} tone="day" />
                  <b>{l.name}</b>
                </button>
                <button className="btn ghost" aria-label={'More for ' + l.name} onClick={close(() => onMore(l.id))}><Ic n="dots" /></button>
              </div>
            ))}
          </div>
        </Sheet>
      )}
    </div>
  );
}
