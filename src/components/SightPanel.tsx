import FloatCard from './FloatCard';
import { WALK_ICON } from './WalkColumn';
import { MAX_WATCHERS, WATCH_WIDTHS, type WatchPose, type Watcher } from '../lib/sight';

const POSES: Array<[WatchPose, string]> = [
  ['standing', 'Stand'],
  ['kneeling', 'Kneel'],
  ['prone', 'Prone'],
];

/**
 * Watchers card (Goldy's list item A2): stand where a player would be, look their way, and drop a watcher there.
 * Each one's flashlight shows what they see; turn it, change how wide they see, or how low they are.
 */
export default function SightPanel({
  list,
  dusk,
  onAdd,
  onChange,
  onMoveHere,
  onRemove,
  onDusk,
}: {
  list: Watcher[];
  dusk: boolean;
  onAdd: () => void;
  onChange: (id: string, patch: Partial<Watcher>) => void;
  onMoveHere: (id: string) => void;
  onRemove: (id: string) => void;
  onDusk: (on: boolean) => void;
}) {
  const chip = (
    <>
      <span className="fc-ic">{WALK_ICON.watchers}</span>
      <span className="fc-name">Watchers</span>
      {list.length > 0 && <span className="pc-note">{list.filter((w) => w.on).length} on</span>}
    </>
  );
  return (
    <FloatCard id="watchers" title="Watchers" chip={chip} start={{ open: true, fx: 1, fy: 0.15 }} zoneClass="z-3d" className="play-card sight-card">
      <div className="play-panel sight-panel">
        {list.length === 0 && <div className="play-note">Stand where a player would be and look their way, then drop a watcher. Their light shows what they can see.</div>}
        {list.map((w, i) => (
          <div key={w.id} className="sight-row">
            <div className="v3-row">
              <span className="sight-dot" style={{ background: w.color }}>{i + 1}</span>
              <button className={'pc-ib' + (w.on ? ' on' : '')} onClick={() => onChange(w.id, { on: !w.on })} aria-pressed={w.on} aria-label={w.on ? 'Light on' : 'Light off'} title="Flashlight">
                {WALK_ICON.watchers}
              </button>
              <button className="pc-ib" onClick={() => onChange(w.id, { dir: w.dir - 15 })} aria-label="Turn left 15°" title="Turn left 15°">⟲</button>
              <button className="pc-ib" onClick={() => onChange(w.id, { dir: w.dir + 15 })} aria-label="Turn right 15°" title="Turn right 15°">⟳</button>
              <button className="btn small" onClick={() => onMoveHere(w.id)}>Move here</button>
              <button className="pc-ib" onClick={() => onRemove(w.id)} aria-label="Remove watcher" title="Remove">✕</button>
            </div>
            <div className="v3-row">
              <span className="pc-seg">
                {POSES.map(([p, label]) => (
                  <button key={p} className={'pc-s' + (w.pose === p ? ' on' : '')} onClick={() => onChange(w.id, { pose: p })}>{label}</button>
                ))}
              </span>
              <span className="pc-seg">
                {WATCH_WIDTHS.map((d) => (
                  <button key={d} className={'pc-s' + (w.width === d ? ' on' : '')} onClick={() => onChange(w.id, { width: d })}>{d}°</button>
                ))}
              </span>
            </div>
          </div>
        ))}
        <div className="v3-row">
          <button className="pc-go" disabled={list.length >= MAX_WATCHERS} onClick={onAdd}>+ Watcher here ({list.length} of {MAX_WATCHERS})</button>
          <button className={'btn small' + (dusk ? ' on' : '')} onClick={() => onDusk(!dusk)} aria-pressed={dusk}>Dusk</button>
        </div>
      </div>
    </FloatCard>
  );
}
