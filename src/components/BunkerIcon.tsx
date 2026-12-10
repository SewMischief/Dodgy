import type { BunkerType, Orientation } from '../lib/types';
import { palette, footprint, modelOf, scaleOutline } from '../lib/library';
import { familyIndex, look, tint } from '../lib/look';

/** Small top-down picture of a bunker, used in the library. Cartoon themes give each family its own color. */
export default function BunkerIcon({ t, o = 'upright', size = 44, byType = false }: { t: BunkerType; o?: Orientation; size?: number; byType?: boolean }) {
  const toon = look.cartoon && !byType && t.shape !== 'startbase';
  const fill = byType ? t.color : t.shape === 'startbase' ? '#f4f4f4' : toon ? look.family[familyIndex(t.shape)] : palette.body;
  const capColor = toon ? tint(fill, 0.45) : palette.cap;
  const cap = !byType && !t.plain && o === 'upright' && !['triangle', 'beam', 'wing', 'giantwedge'].includes(t.shape);
  const f = footprint(t, o);
  let ext = 1;
  if (f.kind === 'circle') ext = f.r;
  else for (let i = 0; i < f.pts.length; i++) ext = Math.max(ext, Math.abs(f.pts[i]));
  // Scale so the biggest bunker (12 ft clover) fills the icon and small ones stay readable.
  const scale = Math.max(ext, 3) * 1.15;
  const stroke = toon ? look.ink : '#0008';
  const sw = scale * (toon ? 0.07 : 0.04);
  const shadow = toon ? `drop-shadow(${scale * 0.04}px ${scale * 0.05}px 0 ${look.ink}55)` : undefined;
  return (
    <svg width={size} height={size} viewBox={`${-scale} ${-scale} ${scale * 2} ${scale * 2}`} aria-hidden style={{ overflow: 'visible' }}>
      <g style={{ filter: shadow }}>
        {f.kind === 'circle' ? (
          <>
            <circle r={f.r} fill={fill} stroke={stroke} strokeWidth={sw} />
            {cap && <circle r={f.r * 0.68} fill={capColor} />}
            {toon && <circle cx={-f.r * 0.4} cy={-f.r * 0.4} r={f.r * 0.2} fill="#fff" opacity={0.6} />}
          </>
        ) : (
          <>
            <polygon points={f.pts.join(' ')} fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
            {cap && (
              <polygon
                points={(t.shape === 'pyramid' && modelOf(t)?.top.length ? scaleOutline(modelOf(t)!.top, t.length, t.width) : f.pts.map((v) => v * (t.shape === 'pyramid' ? 0.5 : 0.68))).join(' ')}
                fill={capColor}
              />
            )}
            {toon && <ellipse cx={-ext * 0.4} cy={-ext * 0.3} rx={ext * 0.16} ry={ext * 0.09} transform={`rotate(-30 ${-ext * 0.4} ${-ext * 0.3})`} fill="#fff" opacity={0.55} />}
          </>
        )}
      </g>
    </svg>
  );
}
