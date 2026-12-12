import { useLayoutEffect, useRef, useState } from 'react';

type Spot = { x: number; y: number };
/** Where Goldy has put things in Play (left/top in px inside the 3D view). Unset = the usual spot. */
export type ControlSpots = Partial<Record<Key, Spot>>;
const KEY = 'dodgy.playControls.v1';

type Key = 'stick' | 'shoot' | 'minimap' | 'panel';
/** Everything Arrange can move (Goldy: "anything moveable gets the glow"). The lean buttons ride along with the stick. */
const PARTS: Array<{ key: Key; sel: string; label: string }> = [
  { key: 'stick', sel: '.stick', label: 'Move stick' },
  { key: 'shoot', sel: '.shoot-btn', label: 'Shoot' },
  { key: 'minimap', sel: '.minimap', label: 'Minimap' },
  { key: 'panel', sel: '.play-panel', label: 'Play menu' },
];

export function loadSpots(): ControlSpots {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '{}');
    const out: ControlSpots = {};
    for (const p of PARTS) {
      const s = v[p.key];
      if (s && typeof s.x === 'number' && typeof s.y === 'number') out[p.key] = { x: s.x, y: s.y };
    }
    return out;
  } catch {
    return {};
  }
}
export function saveSpots(s: ControlSpots) {
  localStorage.setItem(KEY, JSON.stringify(s));
}

const clamp = (p: Spot, w: number, h: number, root: { width: number; height: number }) => ({
  x: Math.max(0, Math.min(root.width - w, p.x)),
  y: Math.max(0, Math.min(root.height - h, p.y)),
});

/**
 * Arrange mode: a see-through layer over Play. Every movable thing gets a bold blue glow (static, Goldy);
 * drag one to move it, Done locks them, ↺ Reset puts them all back.
 */
export default function ArrangeControls({ spots, onChange, onDone }: { spots: ControlSpots; onChange: (s: ControlSpots) => void; onDone: () => void }) {
  const layer = useRef<HTMLDivElement>(null);
  const [rects, setRects] = useState<Partial<Record<Key, { x: number; y: number; w: number; h: number; r: string }>>>({});
  const drag = useRef<{ key: Key; id: number; dx: number; dy: number; w: number; h: number } | null>(null);

  useLayoutEffect(() => {
    const root = layer.current?.parentElement;
    if (!root) return;
    const r0 = root.getBoundingClientRect();
    const next: typeof rects = {};
    for (const p of PARTS) {
      const el = root.querySelector(p.sel) as HTMLElement | null;
      if (!el || el.offsetParent === null) continue;
      const r = el.getBoundingClientRect();
      next[p.key] = { x: r.left - r0.left, y: r.top - r0.top, w: r.width, h: r.height, r: getComputedStyle(el).borderRadius };
    }
    setRects(next);
  }, [spots]);

  return (
    <div ref={layer} className="arrange-layer">
      <div className="arrange-bar">
        <span>Drag anything that glows to a new spot</span>
        <button className="btn small" onClick={() => onChange({})}>↺ Reset to default</button>
        <button className="btn primary small" onClick={onDone}>Set</button>
      </div>
      {PARTS.map((p) => {
        const r = rects[p.key];
        if (!r) return null;
        return (
          <div
            key={p.key}
            className="arrange-ring"
            style={{ left: r.x, top: r.y, width: r.w, height: r.h, borderRadius: r.r }}
            onPointerDown={(e) => {
              drag.current = { key: p.key, id: e.pointerId, dx: e.clientX - r.x, dy: e.clientY - r.y, w: r.w, h: r.h };
              try {
                (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              } catch {
                /* gone */
              }
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (!d || d.id !== e.pointerId) return;
              const root = layer.current!.parentElement!.getBoundingClientRect();
              onChange({ ...spots, [d.key]: clamp({ x: e.clientX - d.dx, y: e.clientY - d.dy }, d.w, d.h, root) });
            }}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
          >
            <span>✥ {p.label}</span>
          </div>
        );
      })}
    </div>
  );
}
