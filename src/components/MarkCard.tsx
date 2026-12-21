import type { Mark } from '../lib/types';
import { layerInfo } from '../lib/marks';

/**
 * The picked lane, bounce, or breakout (Goldy, Dec 20): a new one stays picked so you can drag its points and check
 * it in 2D and 3D, until Set locks it in place or + New starts the next one. Same card in 2D and 3D.
 */
export default function MarkCard({ m, onLock, onNew, onDelete }: { m: Mark; onLock: (locked: boolean) => void; onNew: () => void; onDelete: () => void }) {
  const info = layerInfo(m.layer);
  return (
    <div className="mark-card" role="group" aria-label={'Picked ' + info.one.toLowerCase()}>
      <span className="mark-card-name">
        <i style={{ background: info.color }} />
        <span>
          <b>{m.name || info.one}</b>
          <small>{m.locked ? 'Locked in place' : 'Drag its points to adjust'}{m.by ? ' · by ' + m.by : ''}</small>
        </span>
      </span>
      <span className="mark-card-btns">
        {m.locked ? (
          <button className="btn" onClick={() => onLock(false)}>Unlock</button>
        ) : (
          <button className="btn mark-set" onClick={() => onLock(true)}>Set</button>
        )}
        <button className="btn" onClick={onNew}>+ New</button>
        <button className="btn mark-del" onClick={onDelete} aria-label={'Delete this ' + info.one.toLowerCase()}>Delete</button>
      </span>
    </div>
  );
}
