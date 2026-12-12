import { useLayoutEffect, useRef, useState } from 'react';

/** Where Goldy has put the move stick and Shoot in Play (left/top in px inside the 3D view). Unset = the usual corner. */
export type ControlSpots = { stick?: { x: number; y: number }; shoot?: { x: number; y: number } };
const KEY = 'dodgy.playControls.v1';

export function loadSpots(): ControlSpots {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '{}');
    const ok = (p: unknown): p is { x: number; y: number } => !!p && typeof (p as { x: unknown }).x === 'number' && typeof (p as { y: unknown }).y === 'number';
    return { stick: ok(v.stick) ? v.stick : undefined, shoot: ok(v.shoot) ? v.shoot : undefined };
  } catch {
    return {};
  }
}
export function saveSpots(s: ControlSpots) {
  localStorage.setItem(KEY, JSON.stringify(s));
}

/** Keeps a spot on screen after the iPad turns. */
export function clampSpot(p: { x: number; y: number }, size: number, root: { width: number; height: number }) {
  return { x: Math.max(0, Math.min(root.width - size, p.x)), y: Math.max(0, Math.min(root.height - size, p.y)) };
}

type Key = 'stick' | 'shoot';
const PARTS: Array<{ key: Key; sel: string; label: string }> = [
  { key: 'stick', sel: '.stick', label: 'Move stick' },
  { key: 'shoot', sel: '.shoot-btn', label: 'Shoot' },
];

/**
 * Arrange mode (Goldy): a see-through layer over Play with a dashed ring on the stick and on Shoot.
 * Drag a ring to move that control; Done locks them. Nothing fires or moves the player while arranging.
 */
export default function ArrangeControls({ spots, onChange, onDone }: { spots: ControlSpots; onChange: (s: ControlSpots) => void; onDone: () => void }) {
  const layer = useRef<HTMLDivElement>(null);
  const [rects, setRects] = useState<Partial<Record<Key, { x: number; y: number; w: number }>>>({});
  const drag = useRef<{ key: Key; id: number; dx: number; dy: number; w: number } | null>(null);

  useLayoutEffect(() => {
    const root = layer.current?.parentElement;
    if (!root) return;
    const r0 = root.getBoundingClientRect();
    const next: typeof rects = {};
    for (const p of PARTS) {
      const el = root.querySelector(p.sel);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      next[p.key] = { x: r.left - r0.left, y: r.top - r0.top, w: r.width };
    }
    setRects(next);
  }, [spots]);

  return (
    <div ref={layer} className="arrange-layer">
      <div className="arrange-bar">
        <span>Drag the stick or Shoot to a new spot</span>
        <button className="btn small" onClick={() => onChange({})}>↺ Corners</button>
        <button className="btn primary small" onClick={onDone}>Done</button>
      </div>
      {PARTS.map((p) => {
        const r = rects[p.key];
        if (!r) return null;
        return (
          <div
            key={p.key}
            className="arrange-ring"
            style={{ left: r.x, top: r.y, width: r.w, height: r.w }}
            onPointerDown={(e) => {
              drag.current = { key: p.key, id: e.pointerId, dx: e.clientX - r.x, dy: e.clientY - r.y, w: r.w };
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
              onChange({ ...spots, [d.key]: clampSpot({ x: e.clientX - d.dx, y: e.clientY - d.dy }, d.w, root) });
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
