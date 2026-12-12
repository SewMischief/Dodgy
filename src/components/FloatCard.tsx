import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * Floating menus (Goldy picked "B", Dec 11): a menu is a card you can hold and drag anywhere over the
 * field, and the – button folds it into a small chip. Let go near an edge and it snaps there. Each
 * card remembers its spot and whether it's folded, separately for phones and iPads.
 *
 * The spot is kept as fractions of the free space (0 = left/top edge, 1 = right/bottom edge), so a
 * card on the right edge stays on the right edge when the screen turns or the window changes size.
 * Dragging writes the position straight to the element (no React redraw per finger move).
 */
export interface FloatSpot {
  fx: number;
  fy: number;
}

interface Saved extends FloatSpot {
  open: boolean;
}

const device = () => (typeof document !== 'undefined' && document.documentElement.classList.contains('phone') ? 'phone' : 'wide');
const keyOf = (id: string) => `dodgy:float:${id}:${device()}`;

export function loadFloat(id: string, fallback: Saved): Saved {
  try {
    const raw = localStorage.getItem(keyOf(id));
    if (!raw) return fallback;
    const s = JSON.parse(raw) as Partial<Saved>;
    const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d);
    return { open: typeof s.open === 'boolean' ? s.open : fallback.open, fx: num(s.fx, fallback.fx), fy: num(s.fy, fallback.fy) };
  } catch {
    return fallback;
  }
}

function saveFloat(id: string, s: Saved) {
  try {
    localStorage.setItem(keyOf(id), JSON.stringify(s));
  } catch {
    /* private mode: just don't remember */
  }
}

/** How close (px) to an edge a card must be let go to snap onto it. */
const SNAP = 56;
/** Finger travel (px) before a press on a chip or a card's title counts as a drag instead of a tap. */
const SLOP = 6;

export const GRIP = (
  <svg className="fc-grip" viewBox="0 0 10 16" aria-hidden="true">
    {[2, 8].map((x) => [2, 8, 14].map((y) => <circle key={x + '-' + y} cx={x} cy={y} r="1.6" fill="currentColor" />))}
  </svg>
);

export default function FloatCard({
  id,
  title,
  chip,
  children,
  start,
  className,
  zoneClass,
  open: openProp,
  onOpenChange,
}: {
  /** Storage name, e.g. 'bunkers'. */
  id: string;
  title: ReactNode;
  /** What the folded chip shows (picture + name). */
  chip: ReactNode;
  children: ReactNode;
  /** Where it starts the very first time, and whether it starts open. */
  start: Saved;
  className?: string;
  /** Extra class on the area the card may move in (sets its margins). */
  zoneClass?: string;
  /** Optional outside control of open/folded (the side bar's Menu uses it). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [saved, setSaved] = useState<Saved>(() => loadFloat(id, start));
  const open = openProp ?? saved.open;
  const zoneRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const drag = useRef<null | { id: number; sx: number; sy: number; x0: number; y0: number; fw: number; fh: number; moved: boolean }>(null);
  const [settling, setSettling] = useState(false);

  // The id can change (e.g. 2D ↔ 3D share the component): load that card's own spot.
  useEffect(() => setSaved(loadFloat(id, start)), [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const setOpen = (o: boolean) => {
    if (onOpenChange) onOpenChange(o);
    const next = { ...saved, open: o };
    setSaved(next);
    saveFloat(id, next);
  };

  const place = (fx: number, fy: number) => {
    const el = boxRef.current;
    if (!el) return;
    el.style.left = fx * 100 + '%';
    el.style.top = fy * 100 + '%';
    el.style.transform = `translate(${-fx * 100}%, ${-fy * 100}%)`;
  };

  const down = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const zone = zoneRef.current;
    const el = boxRef.current;
    if (!zone || !el) return;
    const z = zone.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    drag.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x0: b.left - z.left, y0: b.top - z.top, fw: Math.max(1, z.width - b.width), fh: Math.max(1, z.height - b.height), moved: false };
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      /* gone */
    }
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.sx;
    const dy = e.clientY - d.sy;
    if (!d.moved) {
      if (Math.hypot(dx, dy) < SLOP) return;
      d.moved = true;
      setSettling(false);
      boxRef.current?.classList.add('lifted');
    }
    place(clamp((d.x0 + dx) / d.fw), clamp((d.y0 + dy) / d.fh));
  };
  const up = (e: React.PointerEvent, tap?: () => void) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    boxRef.current?.classList.remove('lifted');
    if (!d.moved) {
      tap?.();
      return;
    }
    let x = Math.min(d.fw, Math.max(0, d.x0 + e.clientX - d.sx));
    let y = Math.min(d.fh, Math.max(0, d.y0 + e.clientY - d.sy));
    if (x < SNAP) x = 0;
    else if (d.fw - x < SNAP) x = d.fw;
    if (y < SNAP) y = 0;
    else if (d.fh - y < SNAP) y = d.fh;
    const next = { ...saved, open, fx: x / d.fw, fy: y / d.fh };
    setSettling(true);
    place(next.fx, next.fy);
    setSaved(next);
    saveFloat(id, next);
  };
  const cancel = () => {
    drag.current = null;
    boxRef.current?.classList.remove('lifted');
    place(saved.fx, saved.fy);
  };

  const style = { left: saved.fx * 100 + '%', top: saved.fy * 100 + '%', transform: `translate(${-saved.fx * 100}%, ${-saved.fy * 100}%)` };
  return (
    <div ref={zoneRef} className={'fc-zone' + (zoneClass ? ' ' + zoneClass : '')}>
      <div
        ref={boxRef}
        className={'fc' + (open ? ' fc-open' : ' fc-folded') + (settling ? ' settling' : '') + (className ? ' ' + className : '')}
        style={style}
        onTransitionEnd={() => setSettling(false)}
      >
        {open ? (
          <>
            <div className="fc-head" onPointerDown={down} onPointerMove={move} onPointerUp={(e) => up(e)} onPointerCancel={cancel}>
              {GRIP}
              <span className="fc-title">{title}</span>
              <button
                className="fc-fold"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => setOpen(false)}
                aria-label="Fold into a chip"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /></svg>
              </button>
            </div>
            <div className="fc-body">{children}</div>
          </>
        ) : (
          <button
            className="fc-chip"
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={(e) => up(e, () => setOpen(true))}
            onPointerCancel={cancel}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setOpen(true)}
            aria-expanded={false}
          >
            {chip}
          </button>
        )}
      </div>
    </div>
  );
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));
