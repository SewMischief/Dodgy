import type { BunkerType, Orientation } from '../lib/types';
import { palette, footprint } from '../lib/library';

/** Small top-down picture of a bunker, used in the tray and library. */
export default function BunkerIcon({ t, o = 'upright', size = 44, byType = false }: { t: BunkerType; o?: Orientation; size?: number; byType?: boolean }) {
  const fill = byType ? t.color : t.shape === 'startbase' ? '#f4f4f4' : palette.body;
  const cap = !byType && !t.plain && o === 'upright' && !['triangle', 'beam', 'wing', 'giantwedge'].includes(t.shape);
  const f = footprint(t, o);
  let ext = 1;
  if (f.kind === 'circle') ext = f.r;
  else for (let i = 0; i < f.pts.length; i++) ext = Math.max(ext, Math.abs(f.pts[i]));
  // Scale so the biggest bunker (12 ft clover) fills the icon and small ones stay readable.
  const scale = Math.max(ext, 3) * 1.15;
  return (
    <svg width={size} height={size} viewBox={`${-scale} ${-scale} ${scale * 2} ${scale * 2}`} aria-hidden>
      {f.kind === 'circle' ? (
        <>
          <circle r={f.r} fill={fill} stroke="#0008" strokeWidth={scale * 0.04} />
          {cap && <circle r={f.r * 0.68} fill={palette.cap} />}
        </>
      ) : (
        <>
          <polygon points={f.pts.join(' ')} fill={fill} stroke="#0008" strokeWidth={scale * 0.04} strokeLinejoin="round" />
          {cap && <polygon points={f.pts.map((v) => v * (t.shape === 'pyramid' ? 0.5 : 0.68)).join(' ')} fill={palette.cap} />}
        </>
      )}
    </svg>
  );
}
