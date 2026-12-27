import { useEffect, useRef, useState } from 'react';
import { clockMs, type GameClock } from './watch';
import { Ic } from '../lib/lineIcons';

/** Pixels per second of game time on the strip. */
const PX_PER_S = 8;

/**
 * The big game clock at the top of Track (Goldy, Dec 15, Time-E): it runs on its own, and a flick of the strip
 * fixes it or rewinds it. Only this strip redraws while the clock runs, not the tracking screen.
 */
export default function ClockStrip({ clock, onSet, onRun }: { clock?: GameClock; onSet: (ms: number) => void; onRun: (run: boolean) => void }) {
  const [, tick] = useState(0);
  const drag = useRef<null | { x: number; ms: number; lastX: number; lastT: number; v: number }>(null);
  const [dragMs, setDragMs] = useState<number | null>(null);
  const glide = useRef(0);
  const running = clock?.at !== undefined;
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => tick((n) => n + 1), 250);
    return () => window.clearInterval(id);
  }, [running]);
  useEffect(() => () => cancelAnimationFrame(glide.current), []);

  const ms = dragMs ?? clockMs(clock, Date.now());
  const width = 1200;
  const half = width / 2;
  const s0 = ms / 1000;
  // Ticks every second, taller every 5, labeled every 10, around the time now.
  const ticks: Array<{ x: number; s: number }> = [];
  for (let s = Math.floor(s0 - half / PX_PER_S); s <= s0 + half / PX_PER_S; s++) if (s >= 0) ticks.push({ x: half + (s - s0) * PX_PER_S, s });

  const down = (e: React.PointerEvent) => {
    cancelAnimationFrame(glide.current);
    // Capture on the strip itself: the tick marks under the finger are redrawn as it moves.
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { x: e.clientX, ms, lastX: e.clientX, lastT: performance.now(), v: 0 };
    setDragMs(ms);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const now = performance.now();
    const dt = Math.max(1, now - d.lastT);
    d.v = (e.clientX - d.lastX) / dt; // px per ms
    d.lastX = e.clientX;
    d.lastT = now;
    // Drag right = earlier (the strip moves with the finger, like a tape).
    setDragMs(Math.max(0, d.ms - ((e.clientX - d.x) / PX_PER_S) * 1000));
  };
  const up = () => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    let at = dragMs ?? d.ms;
    let v = performance.now() - d.lastT > 80 ? 0 : d.v;
    // A flick keeps sliding a little and slows down.
    if (Math.abs(v) < 0.15) {
      setDragMs(null);
      onSet(at);
      return;
    }
    const step = () => {
      at = Math.max(0, at - ((v * 16) / PX_PER_S) * 1000);
      v *= 0.92;
      if (Math.abs(v) < 0.05) {
        setDragMs(null);
        onSet(at);
        return;
      }
      setDragMs(at);
      glide.current = requestAnimationFrame(step);
    };
    glide.current = requestAnimationFrame(step);
  };

  return (
    <div className="clock-strip">
      <div className="cs-top">
        {/* The time drags like the strip: an upright phone has no room for the strip (Up-B, Dec 25). */}
        <span className="cs-time" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>{fmt(ms)}</span>
        <button className={'btn cs-run' + (running ? ' on' : '')} onClick={() => onRun(!running)} aria-label={running ? 'Pause the game clock' : 'Run the game clock'}>
          {running ? <Ic n="pause" /> : <Ic n="play" />}
        </button>
      </div>
      <div className="cs-tape" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label="Game clock strip: flick to fix or rewind">
        <svg viewBox={`0 0 ${width} 40`} preserveAspectRatio="xMidYMid slice" width="100%" height="40">
          {ticks.map(({ x, s }) => (
            <g key={s}>
              <line x1={x} x2={x} y1={s % 5 ? 28 : s % 10 ? 20 : 14} y2={40} stroke="currentColor" strokeWidth={s % 10 ? 1.5 : 2.5} opacity={s % 5 ? 0.35 : 0.7} />
              {s % 10 === 0 && (
                <text x={x} y={11} fontSize={11} textAnchor="middle" fill="currentColor" opacity={0.7}>
                  {fmt(s * 1000)}
                </text>
              )}
            </g>
          ))}
          <line x1={half} x2={half} y1={0} y2={40} stroke="#dc2626" strokeWidth={4} />
        </svg>
      </div>
    </div>
  );
}

function fmt(ms: number) {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
