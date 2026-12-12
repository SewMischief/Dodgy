import { useEffect, useRef, useState, type ReactNode } from 'react';

/** Sizes the minimap can be, as a share of its normal width. */
const SIZES = [1, 0.72, 0.5];
const KEY = 'dodgy.minimap.v1';

type Saved = { size: number; x: number | null; y: number | null };

const load = (): Saved => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (v && typeof v.size === 'number') return { size: Math.max(0, Math.min(SIZES.length - 1, v.size | 0)), x: typeof v.x === 'number' ? v.x : null, y: typeof v.y === 'number' ? v.y : null };
  } catch {
    /* bad value */
  }
  return { size: 0, x: null, y: null };
};

/** The minimap's frame in the 3D walk: press and hold to pick it up and put it anywhere; the small square button steps it smaller.
 *  Until it is moved it sits in its usual corner (set in the CSS). The spot and size are kept on this device. */
export default function MiniFrame({ children, hidden = false }: { children: ReactNode; hidden?: boolean }) {
  const [saved, setSaved] = useState<Saved>(load);
  const [, setTick] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; dx: number; dy: number } | null>(null);
  const hold = useRef<{ id: number; x: number; y: number; timer: number } | null>(null);
  const [lifted, setLifted] = useState(false);

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(saved));
  }, [saved]);
  // Turning the iPad keeps the map on screen.
  useEffect(() => {
    const on = () => setTick((t) => t + 1);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);

  const phone = document.documentElement.classList.contains('phone');
  const width = Math.round((phone ? 150 : 230) * SIZES[saved.size]);
  const height = Math.round((width * 120) / 150);
  const clampX = (x: number) => Math.max(4, Math.min(window.innerWidth - width - 4, x));
  const clampY = (y: number) => Math.max(4, Math.min(window.innerHeight - height - 4, y));
  const placed = saved.x !== null && saved.y !== null;
  const style: React.CSSProperties = placed ? { width, left: clampX(saved.x!), top: clampY(saved.y!), right: 'auto', bottom: 'auto' } : { width };
  if (hidden) style.display = 'none';
  const letGo = () => {
    if (hold.current) clearTimeout(hold.current.timer);
    hold.current = null;
    drag.current = null;
    setLifted(false);
  };

  // Press and hold the map to pick it up, then drag it anywhere. A quick tap still jumps there (handled by the 3D view,
  // which skips the tap when data-moved is set).
  return (
    <div
      ref={box}
      className={'minimap' + (placed ? ' placed' : '') + (lifted ? ' lifted' : '')}
      style={style}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('.mini-size')) return;
        const el = box.current!;
        delete el.dataset.moved;
        const id = e.pointerId;
        const timer = window.setTimeout(() => {
          const r = el.getBoundingClientRect();
          const h = hold.current;
          if (!h) return;
          drag.current = { id, dx: h.x - r.left, dy: h.y - r.top };
          el.dataset.moved = '1';
          setLifted(true);
          try {
            el.setPointerCapture(id);
          } catch {
            /* gone */
          }
        }, 400);
        hold.current = { id, x: e.clientX, y: e.clientY, timer };
      }}
      onPointerMove={(e) => {
        const h = hold.current;
        if (h && h.id === e.pointerId && !drag.current && Math.hypot(e.clientX - h.x, e.clientY - h.y) > 8) {
          clearTimeout(h.timer);
          hold.current = null;
          return;
        }
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        setSaved((s) => ({ ...s, x: clampX(e.clientX - d.dx), y: clampY(e.clientY - d.dy) }));
      }}
      onPointerUp={letGo}
      onPointerCancel={letGo}
    >
      {children}
      <button
        className="mini-size"
        aria-label={saved.size === SIZES.length - 1 ? 'Bigger map' : 'Smaller map'}
        onClick={() => setSaved((s) => ({ ...s, size: (s.size + 1) % SIZES.length }))}
      >
        {saved.size === SIZES.length - 1 ? '+' : '−'}
      </button>
    </div>
  );
}
