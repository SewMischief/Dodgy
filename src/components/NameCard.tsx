import { useState, type ReactNode } from 'react';
import { standsOnEnd } from './FieldCanvas';

/**
 * The card over the 2D field for a picked bunker's or zone's name, `x` feet along the field. With the field on end, a
 * card at the bottom hides our half, so for one there it opens at the top, and the name you turn and move stays in sight.
 * Decided as it opens, so it doesn't jump while a zone is dragged.
 */
export default function NameCard({ x, children }: { x: number; children: ReactNode }) {
  const [up] = useState(() => standsOnEnd() && x < 50);
  return <div className={'inspector' + (up ? ' up' : '')}>{children}</div>;
}
