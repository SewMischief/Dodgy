import type { BunkerType, Orientation } from '../lib/types';
import { footprint } from '../lib/library';

/** Small top-down picture of a bunker, used in the tray and library. */
export default function BunkerIcon({ t, o = 'upright', size = 44 }: { t: BunkerType; o?: Orientation; size?: number }) {
  const f = footprint(t, o);
  let ext = 1;
  if (f.kind === 'circle') ext = f.r;
  else for (let i = 0; i < f.pts.length; i++) ext = Math.max(ext, Math.abs(f.pts[i]));
  // Scale so the biggest bunker (12 ft clover) fills the icon and small ones stay readable.
  const scale = Math.max(ext, 3) * 1.15;
  return (
    <svg width={size} height={size} viewBox={`${-scale} ${-scale} ${scale * 2} ${scale * 2}`} aria-hidden>
      {f.kind === 'circle' ? (
        <circle r={f.r} fill={t.color} stroke="#0008" strokeWidth={scale * 0.04} />
      ) : (
        <polygon points={f.pts.join(' ')} fill={t.color} stroke="#0008" strokeWidth={scale * 0.04} strokeLinejoin="round" />
      )}
    </svg>
  );
}
