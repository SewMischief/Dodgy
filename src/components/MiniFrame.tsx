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

/** The minimap's frame in the 3D walk: drag the grip to put it anywhere on the screen, and the size button makes it smaller.
 *  Until it is moved it sits in its usual corner (set in the CSS). The spot and size are kept on this device. */
export default function MiniFrame({ children, hidden = false }: { children: ReactNode; hidden?: boolean }) {
  const [saved, setSaved] = useState<Saved>(load);
  const [, setTick] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; dx: number; dy: number } | null>(null);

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
  const BAR = 30;
  const clampX = (x: number) => Math.max(4, Math.min(window.innerWidth - width - 4, x));
  const clampY = (y: number) => Math.max(BAR + 4, Math.min(window.innerHeight - height - 4, y));
  const placed = saved.x !== null && saved.y !== null;
  const style: React.CSSProperties = placed ? { width, left: clampX(saved.x!), top: clampY(saved.y!), right: 'auto', bottom: 'auto' } : { width };
  if (hidden) style.display = 'none';

  return (
    <div ref={box} className={'minimap' + (placed ? ' placed' : '')} style={style}>
      <div className="mini-bar">
        <span
          className="mini-grip"
          onPointerDown={(e) => {
            const r = box.current!.getBoundingClientRect();
            drag.current = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top };
            try {
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            } catch {
              /* gone */
            }
            e.stopPropagation();
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d || d.id !== e.pointerId) return;
            setSaved((s) => ({ ...s, x: clampX(e.clientX - d.dx), y: clampY(e.clientY - d.dy) }));
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
        >
          ✥ Move
        </span>
        <button className="mini-size" onClick={() => setSaved((s) => ({ ...s, size: (s.size + 1) % SIZES.length }))}>
          {saved.size === SIZES.length - 1 ? 'Bigger' : 'Smaller'}
        </button>
        {placed && (
          <button className="mini-size" title="Put the map back in its corner" onClick={() => setSaved((s) => ({ ...s, x: null, y: null }))}>
            ↺
          </button>
        )}
      </div>
      {children}
    </div>
  );
}
