import { useRef } from 'react';
import type { SunSpot } from '../lib/types';
import { FIELD_LENGTH, FIELD_WIDTH } from '../lib/types';
import { look } from '../lib/look';

/** The sun the app uses: the one placed by hand, or else the theme's own. */
export const sunOf = (spot: SunSpot | undefined): SunSpot => spot ?? { az: look.sunAzimuth, el: look.sunElevation };

const R = 116; // dial radius in px
const MIN_EL = 3;

/**
 * Sun control: a sky dial seen from above, with the field in the middle.
 * Drag the sun around to change its direction; toward the middle is higher in the sky,
 * toward the rim is low on the horizon (long shadows).
 */
export default function SunPanel({
  spot,
  onChange,
  onClose,
  show2d,
  onShow2d,
}: {
  spot: SunSpot | undefined;
  onChange: (s: SunSpot | undefined) => void;
  onClose: () => void;
  /** 2D only: whether shadows are drawn on the 2D field. */
  show2d?: boolean;
  onShow2d?: (on: boolean) => void;
}) {
  const sun = sunOf(spot);
  const dialRef = useRef<HTMLDivElement>(null);
  const drag = useRef<number | null>(null);

  const r = ((90 - sun.el) / 90) * R;
  const a = (sun.az * Math.PI) / 180;
  const sx = Math.sin(a) * r;
  const sy = Math.cos(a) * r;

  const at = (e: React.PointerEvent) => {
    const box = dialRef.current!.getBoundingClientRect();
    const dx = e.clientX - (box.left + box.width / 2);
    const dy = e.clientY - (box.top + box.height / 2);
    const dist = Math.min(R, Math.hypot(dx, dy));
    const el = Math.max(MIN_EL, Math.round(90 - (dist / R) * 90));
    const az = dist < 2 ? sun.az : (((Math.atan2(dx, dy) * 180) / Math.PI) + 360) % 360;
    onChange({ az: Math.round(az), el });
  };

  const fw = R * 0.62;
  const fh = (fw * FIELD_WIDTH) / FIELD_LENGTH;
  // Shadow direction arrow, from the field center away from the sun.
  const len = Math.min(1, 1 / Math.max(0.25, Math.tan((Math.max(sun.el, MIN_EL) * Math.PI) / 180))) * 34;

  return (
    <div className="sun-panel" role="dialog" aria-label="Sun">
      <div className="sun-head">
        <strong>☀️ Sun</strong>
        <span className="muted small">Drag the sun. Middle = high, edge = low.</span>
        <button className="btn sun-close" onClick={onClose} aria-label="Close sun">
          ✕ Close
        </button>
      </div>
      <div
        ref={dialRef}
        className="sun-dial"
        style={{ width: R * 2 + 28, height: R * 2 + 28 }}
        onPointerDown={(e) => {
          drag.current = e.pointerId;
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          at(e);
        }}
        onPointerMove={(e) => drag.current === e.pointerId && at(e)}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        <svg width={R * 2 + 28} height={R * 2 + 28} viewBox={`${-R - 14} ${-R - 14} ${R * 2 + 28} ${R * 2 + 28}`}>
          <circle r={R} className="sun-sky" />
          <circle r={(R * 2) / 3} className="sun-ring" />
          <circle r={R / 3} className="sun-ring" />
          <text y={-R / 3 - 3} className="sun-ring-label">60°</text>
          <text y={(-R * 2) / 3 - 3} className="sun-ring-label">30°</text>
          <text y={-R + 12} className="sun-ring-label">low</text>
          <rect x={-fw / 2} y={-fh / 2} width={fw} height={fh} className="sun-field" rx={2} />
          <line x1={0} y1={-fh / 2} x2={0} y2={fh / 2} className="sun-fieldline" />
          <line x1={0} y1={0} x2={-Math.sin(a) * len} y2={-Math.cos(a) * len} className="sun-shadow" />
          <line x1={0} y1={0} x2={sx} y2={sy} className="sun-ray" />
          <circle cx={sx} cy={sy} r={13} className="sun-dot" />
        </svg>
      </div>
      <label className="sun-row">
        <span>Height {sun.el}°</span>
        <input type="range" min={MIN_EL} max={90} value={sun.el} onChange={(e) => onChange({ ...sun, el: parseInt(e.target.value, 10) })} />
      </label>
      <label className="sun-row">
        <span>Around {sun.az}°</span>
        <input type="range" min={0} max={359} value={sun.az} onChange={(e) => onChange({ ...sun, az: parseInt(e.target.value, 10) })} />
      </label>
      <div className="sun-row">
        {onShow2d && (
          <button className={'btn toggle' + (show2d ? ' on' : '')} onClick={() => onShow2d(!show2d)} aria-pressed={!!show2d}>
            <span className="dot" />
            Shadows on field
          </button>
        )}
        <button className="btn" onClick={() => onChange(undefined)} disabled={!spot}>
          Theme's sun
        </button>
      </div>
    </div>
  );
}
