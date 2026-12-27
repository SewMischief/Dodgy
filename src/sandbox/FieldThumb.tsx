import { useEffect, useState, type ReactNode } from 'react';
import { FIELD_LENGTH, FIELD_WIDTH, type Layout } from '../lib/types';
import { loadLayout } from '../lib/store';
import { colorsOf, DEFAULT_LIBRARY, palette, placedOutline, typeById } from '../lib/library';
import { HOME_VIEW } from './homeView';
import { look, OUTDOOR } from '../lib/look';

export const MARK = { lane: '#ffd24a', bounce: '#5ad1ff', breakout: '#ff7ad9' } as const;
/** Home's light field (Lodge by day, Goldy's pick J): the same light grass as the 2D field, in the bunker colors. */
const DAY = { field: '#e1e7d9', grid: '#8f9f8a59', mid: '#6b7565aa' };
const GRID: number[] = [];
for (let f = 10; f < Math.max(FIELD_LENGTH, FIELD_WIDTH); f += 10) GRID.push(f);
/** The grid past the field's edges, for a filled picture: still 10 ft squares. */
const WIDE: number[] = [];
for (let f = -150; f <= Math.max(FIELD_LENGTH, FIELD_WIDTH) + 150; f += 10) WIDE.push(f);


/**
 * A small top-down picture of a field: drawn, not stored, so it costs no space. Bunkers keep their real outlines
 * (Goldy: always real-world shapes), and the grid is 10 ft squares.
 */
export default function FieldThumb({ id, className, layout, tone, view, fill, children }: { id: string; className?: string; layout?: Layout; tone?: 'day'; /** Part of the field to show, in feet: x, y, width, height. */ view?: [number, number, number, number]; /** Home (Goldy, Dec 18): as big as the box allows, edge to edge: the whole field with its boundary line, and the
   * grass and 10 ft grid run on past it to the box's edges. */ fill?: boolean; /** Drawn on top, in field feet. */ children?: ReactNode }) {
  const [loaded, setL] = useState<Layout | null>(null);
  useEffect(() => { if (!layout) void loadLayout(id).then((x) => setL(x ?? null)); }, [id, layout]);
  const l = layout ?? loaded;
  const box = view ?? (fill ? HOME_VIEW : [0, 0, FIELD_LENGTH, FIELD_WIDTH]);
  // Filling: grass and grid reach well past the field, so the box never shows a border.
  const o = fill ? 150 : 0;
  const day = OUTDOOR.includes(look.id) ? { field: look.field2d, grid: look.grid2d, mid: look.line2d } : DAY;
  const c = tone === 'day' ? day : { field: '#4f7a3e', grid: '#ffffff1f', mid: '#ffffffaa' };
  return (
    <svg className={'field-thumb ' + (className ?? '')} viewBox={box.join(' ')} preserveAspectRatio="xMidYMid meet" aria-hidden>
      <rect x={-o} y={-o} width={FIELD_LENGTH + 2 * o} height={FIELD_WIDTH + 2 * o} fill={c.field} />
      <path d={(fill ? WIDE : GRID).map((f) => (fill ? `M${f} ${-o}V${FIELD_WIDTH + o}M${-o} ${f}H${FIELD_LENGTH + o}` : (f < FIELD_LENGTH ? `M${f} 0V${FIELD_WIDTH}` : '') + (f < FIELD_WIDTH ? `M0 ${f}H${FIELD_LENGTH}` : ''))).join('')} stroke={c.grid} strokeWidth={0.35} />
      {fill && <rect width={FIELD_LENGTH} height={FIELD_WIDTH} fill="none" stroke={c.mid} strokeWidth={0.8} />}
      <line x1={FIELD_LENGTH / 2} y1={-o} x2={FIELD_LENGTH / 2} y2={FIELD_WIDTH + o} stroke={c.mid} strokeWidth={0.6} strokeDasharray="0.01 2" strokeLinecap="round" />
      <line x1={-o} y1={FIELD_WIDTH / 2} x2={FIELD_LENGTH + o} y2={FIELD_WIDTH / 2} stroke={c.mid} strokeWidth={0.6} strokeDasharray="0.01 2" strokeLinecap="round" />
      {l?.marks?.map((m) => (
        <polyline key={m.id} points={m.points.join(' ')} fill="none" stroke={MARK[m.layer]} strokeWidth={0.9} opacity={0.85} />
      ))}
      {l?.bunkers.map((b) => {
        const t = typeById(DEFAULT_LIBRARY, b.typeId);
        return t ? (
          <polygon key={b.id} points={placedOutline(b, t).join(' ')} fill={colorsOf(b).body} stroke={colorsOf(b).cap} strokeWidth={0.4} />
        ) : (
          <circle key={b.id} cx={b.x} cy={b.y} r={2.2} fill={palette.body} stroke={palette.cap} strokeWidth={0.4} />
        );
      })}
      {children}
    </svg>
  );
}
