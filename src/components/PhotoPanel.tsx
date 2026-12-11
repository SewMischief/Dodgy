import type { Backdrop } from '../lib/types';
import { FIELD_LENGTH, FIELD_WIDTH } from '../lib/types';

/** Feet per pixel that makes the photo as long as the field. */
export const fitFtPerPx = (w: number) => FIELD_LENGTH / Math.max(1, w);

/** A new photo, centered and stretched to the field's length. */
export function fittedBackdrop(photo: string, w: number, h: number): Backdrop {
  return { photo, w, h, x: FIELD_LENGTH / 2, y: FIELD_WIDTH / 2, ftPerPx: fitFtPerPx(w), rot: 0, fade: 0, set: false };
}

const norm = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180;

/**
 * Field photo controls. While placing: turn, zoom, see-through, then Set.
 * Once set: show/hide, see-through, move again, change or remove.
 */
export default function PhotoPanel({
  bd,
  onChange,
  onClose,
  onPick,
  onRemove,
}: {
  bd: Backdrop;
  onChange: (patch: Partial<Backdrop>) => void;
  onClose: () => void;
  onPick: () => void;
  onRemove: () => void;
}) {
  const zoom = Math.log2(bd.ftPerPx / fitFtPerPx(bd.w));
  const placing = !bd.set;

  const fade = (
    <label className="sun-row">
      <span>See-through {Math.round(bd.fade * 100)}%</span>
      <input type="range" min={0} max={90} value={Math.round(bd.fade * 100)} onChange={(e) => onChange({ fade: parseInt(e.target.value, 10) / 100 })} />
    </label>
  );

  return (
    <div className="sun-panel photo-panel" role="dialog" aria-label="Field photo">
      <div className="sun-head">
        <strong>🖼 Field photo</strong>
        <span className="muted small">
          {placing ? 'Drag the photo with one finger. Pinch to zoom it, twist to turn it.' : 'The photo is set. Drag bunkers on top to trace it.'}
        </span>
        {!placing && (
          <button className="btn sun-close" onClick={onClose} aria-label="Close photo">
            ✕ Close
          </button>
        )}
      </div>

      {placing ? (
        <>
          <label className="sun-row">
            <span>Turn {Math.round(bd.rot)}°</span>
            <input type="range" min={-180} max={180} step={0.5} value={bd.rot} onChange={(e) => onChange({ rot: parseFloat(e.target.value) })} />
          </label>
          <div className="sun-row photo-turns">
            <button className="btn" onClick={() => onChange({ rot: norm(bd.rot - 90) })}>⟲ 90°</button>
            <button className="btn" onClick={() => onChange({ rot: norm(bd.rot - 1) })}>−1°</button>
            <button className="btn" onClick={() => onChange({ rot: norm(bd.rot + 1) })}>+1°</button>
            <button className="btn" onClick={() => onChange({ rot: norm(bd.rot + 90) })}>⟳ 90°</button>
          </div>
          <label className="sun-row">
            <span>Zoom {Math.round(2 ** zoom * 100)}%</span>
            <input
              type="range"
              min={-2}
              max={3}
              step={0.01}
              value={Math.max(-2, Math.min(3, zoom))}
              onChange={(e) => onChange({ ftPerPx: fitFtPerPx(bd.w) * 2 ** parseFloat(e.target.value) })}
            />
          </label>
          {fade}
          <div className="sun-row">
            <button className="btn" onClick={() => onChange({ x: FIELD_LENGTH / 2, y: FIELD_WIDTH / 2, ftPerPx: fitFtPerPx(bd.w), rot: 0 })}>Start over</button>
            <button className="btn" onClick={onPick}>Change photo</button>
          </div>
          <button className="btn primary photo-set" onClick={() => onChange({ set: true })}>
            ✓ Set photo
          </button>
        </>
      ) : (
        <>
          <button className={'btn toggle' + (!bd.hidden ? ' on' : '')} onClick={() => onChange({ hidden: !bd.hidden })} aria-pressed={!bd.hidden}>
            <span className="dot" />
            Show photo
          </button>
          {fade}
          <div className="sun-row">
            <button className="btn" onClick={() => onChange({ set: false, hidden: false })}>Move or zoom photo</button>
            <button className="btn" onClick={onPick}>Change photo</button>
          </div>
          <button className="btn danger" onClick={onRemove}>Remove photo</button>
        </>
      )}
    </div>
  );
}
