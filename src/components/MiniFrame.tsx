import { useEffect, useState, type ReactNode } from 'react';

/** Sizes the minimap can be, as a share of its normal width. */
export const SIZES = [1, 0.72, 0.5];
const KEY = 'dodgy.minimap.v1';
/** Minimap on or off, kept on this device. Off unless turned on (Goldy, Dec 13); a new key so every device starts off. */
export const MINI_ON_KEY = 'dodgy.minimapOn.v2';
export const miniOn = () => localStorage.getItem(MINI_ON_KEY) === '1';
export const setMiniOn = (on: boolean) => localStorage.setItem(MINI_ON_KEY, on ? '1' : '0');
export const saveMiniSize = (size: number) => localStorage.setItem(KEY, JSON.stringify({ size }));

export const loadSize = (): number => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (v && typeof v.size === 'number') return Math.max(0, Math.min(SIZES.length - 1, v.size | 0));
  } catch {
    /* bad value */
  }
  return 0;
};

/** The minimap's frame in the 3D walk: see-through, with a small square button that steps it smaller. It's moved with
 *  Arrange in Play (pos); otherwise it sits in its usual corner (set in the CSS). The size is kept on this device. */
export default function MiniFrame({ children, hidden = false, pos }: { children: ReactNode; hidden?: boolean; pos?: { x: number; y: number } }) {
  const [size, setSize] = useState(loadSize);
  useEffect(() => {
    saveMiniSize(size);
  }, [size]);
  const phone = document.documentElement.classList.contains('phone');
  const width = Math.round((phone ? 150 : 230) * SIZES[size]);
  const style: React.CSSProperties = pos ? { width, left: pos.x, top: pos.y, right: 'auto', bottom: 'auto' } : { width };
  if (hidden) style.display = 'none';
  return (
    <div className={'minimap' + (pos ? ' placed' : '')} style={style}>
      {children}
      <button className="mini-size" aria-label={size === SIZES.length - 1 ? 'Bigger map' : 'Smaller map'} onClick={() => setSize((s) => (s + 1) % SIZES.length)}>
        {size === SIZES.length - 1 ? '+' : '−'}
      </button>
    </div>
  );
}
