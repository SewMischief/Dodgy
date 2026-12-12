import { useEffect, useRef } from 'react';

/**
 * The smooth-style move stick: a nipplejs (MIT) joystick fixed in the middle of the usual stick ring.
 * nipplejs loads on first show (about 6 KB zipped). x is right, y is up, both -1..1.
 */
export default function NippleStick({ onStart, onMove, onEnd }: { onStart: () => void; onMove: (x: number, y: number) => void; onEnd: () => void }) {
  const zone = useRef<HTMLDivElement>(null);
  const cb = useRef({ onStart, onMove, onEnd });
  cb.current = { onStart, onMove, onEnd };
  useEffect(() => {
    let gone = false;
    let destroy = () => {};
    void import('nipplejs').then(({ default: nipplejs }) => {
      if (gone || !zone.current) return;
      const m = nipplejs.create({
        zone: zone.current,
        mode: 'static',
        position: { left: '50%', top: '50%' },
        size: 170,
        restOpacity: 1,
        fadeTime: 0,
        color: { front: 'var(--knob, #fffc)', back: 'transparent' },
      });
      m.on('start', () => cb.current.onStart());
      m.on('move', (e) => {
        const v = e.data.vector;
        const n = Math.hypot(v.x, v.y);
        cb.current.onMove(n > 1 ? v.x / n : v.x, n > 1 ? v.y / n : v.y);
      });
      m.on('end', () => cb.current.onEnd());
      // The stick moves (Play spots, Arrange), and nipplejs only notices size changes: re-measure on each touch, before it reads it.
      const z = zone.current;
      const fresh = () => m.reposition();
      const evs = ['pointerdown', 'touchstart', 'mousedown'];
      for (const ev of evs) z.addEventListener(ev, fresh, true);
      destroy = () => {
        for (const ev of evs) z.removeEventListener(ev, fresh, true);
        m.destroy();
      };
    });
    return () => {
      gone = true;
      destroy();
    };
  }, []);
  return <div ref={zone} className="nipple-zone" />;
}
