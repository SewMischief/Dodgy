import { useState } from 'react';
import type { Backdrop } from '../lib/types';
import { FIELD_LENGTH, FIELD_WIDTH } from '../lib/types';
import { Ic } from '../lib/lineIcons';

/** Feet per pixel that makes the photo as long as the field. */
export const fitFtPerPx = (w: number) => FIELD_LENGTH / Math.max(1, w);

/** A new photo, centered and stretched to the field's length, ready to line up. */
export function fittedBackdrop(photo: string, w: number, h: number): Backdrop {
  return { photo, w, h, x: FIELD_LENGTH / 2, y: FIELD_WIDTH / 2, ftPerPx: fitFtPerPx(w), rot: 0, fade: 0, set: false };
}

/** A picture that is exactly the field (an NXL map cut to its field): placed and set, nothing to line up. */
export function exactBackdrop(photo: string, w: number, h: number): Backdrop {
  return { photo, w, h, x: FIELD_LENGTH / 2, y: FIELD_WIDTH / 2, ftPerPx: FIELD_LENGTH / Math.max(1, w), rot: 0, fade: 0, set: true, nxl: true };
}

const norm = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180;

/**
 * Lining up the photo: a small pill over the field. The photo itself has handles
 * (corners zoom, the round one turns), and one finger drags it.
 */
export default function PhotoLineUp({ bd, onChange }: { bd: Backdrop; onChange: (patch: Partial<Backdrop>) => void }) {
  const [more, setMore] = useState<'' | 'fade' | 'more'>('');
  return (
    <div className="photo-pill-wrap">
      <div className="photo-pill" role="dialog" aria-label="Line up the photo">
        <span className="photo-pill-label">Line up the photo</span>
        <button className={'btn' + (more === 'fade' ? ' on' : '')} onClick={() => setMore(more === 'fade' ? '' : 'fade')}>
          See-through {Math.round(bd.fade * 100)}%
        </button>
        <button className={'btn' + (more === 'more' ? ' on' : '')} onClick={() => setMore(more === 'more' ? '' : 'more')} aria-label="More photo controls"><Ic n="dots" /></button>
        <button className="btn primary" onClick={() => onChange({ set: true })}><Ic n="check" /> Set</button>
      </div>
      {more === 'fade' && (
        <div className="photo-pill-pop">
          <input type="range" min={0} max={90} value={Math.round(bd.fade * 100)} onChange={(e) => onChange({ fade: parseInt(e.target.value, 10) / 100 })} aria-label="See-through" />
        </div>
      )}
      {more === 'more' && (
        <div className="photo-pill-pop">
          <button className="btn" onClick={() => onChange({ rot: norm(bd.rot - 90) })}>⟲ 90°</button>
          <button className="btn" onClick={() => onChange({ rot: norm(bd.rot + 90) })}>⟳ 90°</button>
          <button className="btn" onClick={() => onChange({ x: FIELD_LENGTH / 2, y: FIELD_WIDTH / 2, ftPerPx: fitFtPerPx(bd.w), rot: 0 })}>Start over</button>
        </div>
      )}
    </div>
  );
}
