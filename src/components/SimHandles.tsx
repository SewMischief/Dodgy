import { useEffect, useRef, type MutableRefObject, type PointerEvent as RPointerEvent, type ReactNode, type RefObject } from 'react';
import { clampToField } from '../lib/edit';
import { HANDLE_R, handleSpot } from '../lib/simHandles';
import type { ShotSim } from '../physics/shotSim';

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const ENDS: Array<{ end: 'start' | 'target'; name: string; icon: ReactNode }> = [
  { end: 'start', name: 'Start', icon: <svg viewBox="0 0 24 24" {...S} aria-hidden="true"><circle cx="10" cy="6" r="2.4" fill="currentColor" stroke="none" /><path d="M3 11h18M10 11v4M10 15l-3 5M10 15l3 5" /></svg> },
  { end: 'target', name: 'Target', icon: <svg viewBox="0 0 24 24" {...S} aria-hidden="true"><circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="2.4" /><path d="M12 2v5M12 17v5M2 12h5M17 12h5" /></svg> },
];

/**
 * The shot simulator's Start and Target handles (AC's S-F2), over the 2D field and the 3D view: drag one to move that
 * end along the ground. Each stands off its spot, joined by a line, so your finger doesn't cover where it's going.
 */
export default function SimHandles({ sim, proj, ground, sync, host, onMove }: {
  sim: ShotSim;
  /** Field feet and feet up to the screen, and the screen to field feet on the ground. */
  proj: MutableRefObject<(x: number, y: number, h: number) => [number, number] | null>;
  ground: MutableRefObject<(clientX: number, clientY: number) => [number, number] | null>;
  /** Filled in here: puts the handles back over their spots, called whenever the view moves. */
  sync: MutableRefObject<() => void>;
  host: RefObject<HTMLElement | null>;
  onMove: (s: ShotSim, final: boolean) => void;
}) {
  const els = useRef<Partial<Record<'start' | 'target', HTMLDivElement | null>>>({});
  const live = useRef(sim);
  live.current = sim;
  const drag = useRef<null | { id: number; dx: number; dy: number; next: ShotSim | null; frame: number }>(null);

  sync.current = () => {
    const r = host.current?.getBoundingClientRect();
    if (!r) return;
    const s = live.current;
    const area = { left: r.left, right: r.right, bottom: r.bottom, top: Math.max(r.top, document.documentElement.classList.contains('phone') ? 96 : 64) };
    for (const { end } of ENDS) {
      const el = els.current[end];
      if (!el) continue;
      const p = end === 'start' ? proj.current(s.x, s.y, s.height) : proj.current(s.tx, s.ty, s.th);
      const h = p && handleSpot(end, p, area);
      el.style.visibility = h ? '' : 'hidden';
      if (!h || !p) continue;
      el.style.transform = `translate(${h[0]}px, ${h[1]}px)`;
      const line = el.firstElementChild as HTMLElement;
      line.style.width = Math.max(0, Math.hypot(p[0] - h[0], p[1] - h[1]) - 4) + 'px';
      line.style.transform = `rotate(${Math.atan2(p[1] - h[1], p[0] - h[0])}rad)`;
    }
  };
  useEffect(() => sync.current());
  useEffect(() => () => {
    sync.current = () => {};
    if (drag.current) cancelAnimationFrame(drag.current.frame);
  }, [sync]);

  const down = (end: 'start' | 'target') => (e: RPointerEvent<HTMLButtonElement>) => {
    const s = live.current;
    const foot = end === 'start' ? proj.current(s.x, s.y, 0) : proj.current(s.tx, s.ty, 0);
    if (!foot || drag.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, dx: e.clientX - foot[0], dy: e.clientY - foot[1], next: null, frame: 0 };
  };
  const move = (end: 'start' | 'target') => (e: RPointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const at = ground.current(e.clientX - d.dx, e.clientY - d.dy);
    if (!at) return;
    const [x, y] = clampToField(...at).map((v) => Math.round(v * 10) / 10);
    d.next = end === 'start' ? { ...live.current, x, y } : { ...live.current, tx: x, ty: y };
    // At most one new set of shots per drawn frame, however fast the finger reports.
    d.frame ||= requestAnimationFrame(() => {
      d.frame = 0;
      if (drag.current === d && d.next) onMove(d.next, false);
    });
  };
  const up = (e: RPointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (d.next) onMove(d.next, true);
  };
  return (
    <>
      {ENDS.map(({ end, name, icon }) => (
        <div key={end} className="sim-h" ref={(el) => void (els.current[end] = el)}>
          <i className="sim-h-line" />
          <span className="sim-h-name" style={{ bottom: HANDLE_R + 5 }}>{name}</span>
          <button className={'sim-h-b ' + end} aria-label={'Drag to move the ' + name.toLowerCase()} onPointerDown={down(end)} onPointerMove={move(end)} onPointerUp={up} onPointerCancel={up}>
            {icon}
          </button>
        </div>
      ))}
    </>
  );
}
