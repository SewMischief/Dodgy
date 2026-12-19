import { useRef } from 'react';
import type { SunSpot } from '../lib/types';
import { FIELD_LENGTH, FIELD_WIDTH } from '../lib/types';
import { look } from '../lib/look';

/** The sun the app uses: the one placed by hand, or else the theme's own. */
export const sunOf = (spot: SunSpot | undefined): SunSpot => spot ?? { az: look.sunAzimuth, el: look.sunElevation };

const R = 84; // dial radius in px
const MIN_EL = 3;

/**
 * The sun set by hand, inside the Weather card (Goldy, Dec 18: sun and shadows live in Weather).
 * A sky dial seen from above, with the field in the middle: drag the sun around to change its direction;
 * toward the middle is higher in the sky, toward the rim is low on the horizon (long shadows).
 */
export default function SunDial({ spot, onChange }: { spot: SunSpot | undefined; onChange: (s: SunSpot | undefined) => void }) {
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
  const len = Math.min(1, 1 / Math.max(0.25, Math.tan((Math.max(sun.el, MIN_EL) * Math.PI) / 180))) * 26;
  const S = R * 2 + 24;

  return (
    <div className="sun-box">
      <div
        ref={dialRef}
        className="sun-dial"
        style={{ width: S, height: S }}
        onPointerDown={(e) => {
          drag.current = e.pointerId;
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          at(e);
        }}
        onPointerMove={(e) => drag.current === e.pointerId && at(e)}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        <svg width={S} height={S} viewBox={`${-S / 2} ${-S / 2} ${S} ${S}`}>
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
          <circle cx={sx} cy={sy} r={11} className="sun-dot" />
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
      <button className="wx-small" onClick={() => onChange(undefined)} disabled={!spot}>
        Theme's sun
      </button>
    </div>
  );
}
