import { useState } from 'react';
import { FIELD_WIDTH } from '../lib/types';
import type { BunkerType, Layout, Mark } from '../lib/types';
import { bunkerTopAt } from '../lib/bounce';
import { heightNames, layerInfo, markHeights, setMarkHeight } from '../lib/marks';
import { feetInches } from './ShotPanel';
import Slide from './Slide';
import { Ic } from '../lib/lineIcons';
import { WALK_ICON } from './WalkColumn';
import { LANE_HEIGHTS } from '../lib/solo';

/** Slides in inches: barrel and target as in Shot sim, and a bounce only as high as the bunker it hits. */
const BARREL = [6, 84], TARGET = [3, 96];

interface HeightsProps {
  m: Mark;
  layout: Layout;
  library: BunkerType[];
  /** Where lanes start unless they have their own barrel height (Shot Dynamics). */
  gun: number;
  /** `final` once, when the finger lifts. */
  onChange: (m: Mark, final: boolean) => void;
}

/** A height slider for each end of a lane or bounce shot, and the bounce spot (Goldy, Dec 22). */
export function MarkHeights({ m, layout, library, gun, onChange }: HeightsProps) {
  const names = heightNames(m);
  if (!names.length) return null;
  const heights = markHeights(m, gun);
  return (
    <div className="mark-heights">
      {names.map((name, i) => {
        const v = Math.round(heights[i] * 12);
        const mid = i > 0 && i < names.length - 1;
        const top = mid ? bunkerTopAt(layout, library, m.points[i * 2], m.points[i * 2 + 1]) : null;
        const [min, max] = i === 0 ? BARREL : TARGET;
        const set = (inches: number, final: boolean) => onChange(setMarkHeight(m, i, inches / 12, gun), final);
        return <Slide key={m.id + i} name={name} says={name + ' height'} value={feetInches(heights[i])} v={v} min={Math.min(min, v)} max={Math.max(v, top === null ? max : Math.floor(top * 12))} onSet={(h) => set(h, false)} onDone={(h) => set(h, true)} />;
      })}
    </div>
  );
}

/**
 * The picked lane, bounce, or breakout (Goldy, Dec 20): a new one stays picked so you can drag its points and check
 * it in 2D and 3D, until Set locks it in place or + New starts the next one. Its heights slide here. Same card in 2D
 * and 3D. `flat`: over the 2D field, where on a wide screen it opens at the bottom for a line in the top half, so it
 * doesn't cover the points you drag. Without `onLock` it's only to look at and shoot (Walk, and a plan someone sent).
 */
export default function MarkCard({ m, flat = false, layout, library, gun, onChange, onLock, onNew, onDelete, onName, onNote, onShoot, onClose }: Omit<HeightsProps, 'onChange'> & { flat?: boolean; onChange?: HeightsProps['onChange']; onLock?: (locked: boolean) => void; onNew?: () => void; onDelete?: () => void; onName?: () => void; /** Starts a note on this line. */ onNote?: () => void; /** Opens the game as this line's shooter. */ onShoot?: () => void; onClose?: () => void }) {
  const info = layerInfo(m.layer);
  // Decided when a line is picked, so the card doesn't jump while that line is dragged.
  const [low, setLow] = useState({ id: '', on: false });
  if (low.id !== m.id) {
    const ys = m.points.filter((_, i) => i % 2);
    setLow({ id: m.id, on: Math.min(...ys) < FIELD_WIDTH - Math.max(...ys) });
  }
  const says = m.layer === 'lane' ? 'Shoot this lane' : 'Shoot from the end of this breakout';
  const card = (
    <div className={'mark-card' + (flat ? ' flat' : '') + (flat && low.on ? ' low' : '') + (onLock ? '' : ' look')} role="group" aria-label={'Picked ' + info.one.toLowerCase()}>
      <span className="mark-card-name">
        <i style={{ background: info.color }} />
        <span>
          {onName ? <button className="mark-card-rename" onClick={onName} aria-label="Name this breakout"><b>{m.name || info.one} <Ic n="edit" /></b></button> : <b>{m.name || info.one}</b>}
          <small><span>{!onLock ? 'Tap Shoot to try it' : m.locked ? 'Locked in place' : 'Drag its points to adjust'}{m.by && ' · '}</span>{m.by && 'by ' + m.by}</small>
        </span>
        {onNote && <button className="mark-card-note" onClick={onNote} aria-label="Note on this line"><Ic n="note" /></button>}
      </span>
      {LANE_HEIGHTS && !m.locked && onChange && onLock && <MarkHeights m={m} layout={layout} library={library} gun={gun} onChange={onChange} />}
      <span className="mark-card-btns">
        {!onLock && onShoot && <button className="btn mark-shoot" onClick={onShoot} aria-label={says}>Shoot</button>}
        {onLock ? (
          <>
            {m.locked ? (
              <button className="btn" onClick={() => onLock(false)}>Unlock</button>
            ) : (
              <button className="btn mark-set" onClick={() => onLock(true)}>Set</button>
            )}
            <button className="btn" onClick={onNew}>+ New</button>
            <button className="btn mark-del" onClick={onDelete} aria-label={'Delete this ' + info.one.toLowerCase()}>Delete</button>
          </>
        ) : (
          <button className="btn" onClick={onClose}>Close</button>
        )}
      </span>
    </div>
  );
  if (!onLock || !onShoot) return card;
  // Beside Note, so the card keeps all its room.
  return (
    <>
      {card}
      <button className="mark-shoot round" onClick={onShoot} aria-label={says}>{WALK_ICON.shoot}<small>Shoot</small></button>
    </>
  );
}
