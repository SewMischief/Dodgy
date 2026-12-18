import { useEffect, useState, type ReactNode } from 'react';
import { FIELD_LENGTH, FIELD_WIDTH, type Layout } from '../lib/types';
import { loadLayout } from '../lib/store';
import { DEFAULT_LIBRARY, palette, placedOutline, typeById } from '../lib/library';

const MARK = { lane: '#ffd24a', bounce: '#5ad1ff', breakout: '#ff7ad9' } as const;
/** Home's Lodge-by-day colors (Goldy's pick Q, Dec 15): sage field, walnut bunkers. */
/** Home's light field (Lodge by day, Goldy's pick J): the same light grass as the 2D field, in the bunker colors. */
const DAY = { field: '#e1e7d9', grid: '#8f9f8a59', mid: '#6b7565aa' };
const GRID: number[] = [];
for (let f = 10; f < Math.max(FIELD_LENGTH, FIELD_WIDTH); f += 10) GRID.push(f);

/**
 * A small top-down picture of a field: drawn, not stored, so it costs no space. Bunkers keep their real outlines
 * (Goldy: always real-world shapes), and the grid is 10 ft squares.
 */
export default function FieldThumb({ id, className, layout, tone, view, children }: { id: string; className?: string; layout?: Layout; tone?: 'day'; /** Part of the field to show, in feet: x, y, width, height. */ view?: [number, number, number, number]; /** Drawn on top, in field feet. */ children?: ReactNode }) {
  const [loaded, setL] = useState<Layout | null>(null);
  useEffect(() => { if (!layout) void loadLayout(id).then((x) => setL(x ?? null)); }, [id, layout]);
  const l = layout ?? loaded;
  const c = tone === 'day' ? { ...DAY, body: palette.body, edge: palette.cap } : { field: '#4f7a3e', grid: '#ffffff1f', mid: '#ffffffaa', body: palette.body, edge: palette.cap };
  return (
    <svg className={'field-thumb ' + (className ?? '')} viewBox={(view ?? [0, 0, FIELD_LENGTH, FIELD_WIDTH]).join(' ')} preserveAspectRatio="xMidYMid meet" aria-hidden>
      <rect width={FIELD_LENGTH} height={FIELD_WIDTH} fill={c.field} />
      <path d={GRID.map((f) => (f < FIELD_LENGTH ? `M${f} 0V${FIELD_WIDTH}` : '') + (f < FIELD_WIDTH ? `M0 ${f}H${FIELD_LENGTH}` : '')).join('')} stroke={c.grid} strokeWidth={0.35} />
      <line x1={FIELD_LENGTH / 2} y1={0} x2={FIELD_LENGTH / 2} y2={FIELD_WIDTH} stroke={c.mid} strokeWidth={0.6} strokeDasharray="3 3" />
      {l?.marks?.map((m) => (
        <polyline key={m.id} points={m.points.join(' ')} fill="none" stroke={MARK[m.layer]} strokeWidth={0.9} opacity={0.85} />
      ))}
      {l?.bunkers.map((b) => {
        const t = typeById(DEFAULT_LIBRARY, b.typeId);
        return t ? (
          <polygon key={b.id} points={placedOutline(b, t).join(' ')} fill={c.body} stroke={c.edge} strokeWidth={0.4} />
        ) : (
          <circle key={b.id} cx={b.x} cy={b.y} r={2.2} fill={c.body} stroke={c.edge} strokeWidth={0.4} />
        );
      })}
      {children}
    </svg>
  );
}
