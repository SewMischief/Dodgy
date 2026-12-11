import { useEffect, useState } from 'react';
import { FIELD_LENGTH, FIELD_WIDTH, type Layout } from '../lib/types';
import { loadLayout } from '../lib/store';
import { palette } from '../lib/library';

const MARK = { lane: '#ffd24a', bounce: '#5ad1ff', breakout: '#ff7ad9' } as const;

/** A small top-down picture of a field: drawn, not stored, so it costs no space. */
export default function FieldThumb({ id, className, layout }: { id: string; className?: string; layout?: Layout }) {
  const [loaded, setL] = useState<Layout | null>(null);
  useEffect(() => { if (!layout) void loadLayout(id).then((x) => setL(x ?? null)); }, [id, layout]);
  const l = layout ?? loaded;
  return (
    <svg className={'field-thumb ' + (className ?? '')} viewBox={`0 0 ${FIELD_LENGTH} ${FIELD_WIDTH}`} preserveAspectRatio="xMidYMid meet" aria-hidden>
      <rect width={FIELD_LENGTH} height={FIELD_WIDTH} fill="#4f7a3e" />
      <line x1={FIELD_LENGTH / 2} y1={0} x2={FIELD_LENGTH / 2} y2={FIELD_WIDTH} stroke="#ffffffaa" strokeWidth={0.6} strokeDasharray="3 3" />
      {l?.marks?.map((m) => (
        <polyline key={m.id} points={m.points.join(' ')} fill="none" stroke={MARK[m.layer]} strokeWidth={0.9} opacity={0.85} />
      ))}
      {l?.bunkers.map((b) => (
        <circle key={b.id} cx={b.x} cy={b.y} r={2.2} fill={palette.body} stroke={palette.cap} strokeWidth={0.6} />
      ))}
    </svg>
  );
}
