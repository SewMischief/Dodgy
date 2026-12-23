import { useEffect, useRef, type CSSProperties } from 'react';

/**
 * One slider with its name and value (Shot sim, and the heights on a picked shot). `onDone` comes once, when the
 * finger lifts, so a whole slide is one Undo step.
 */
export default function Slide({ name, says, value, v, min, max, step = 1, onSet, onDone }: { name: string; says: string; value: string; v: number; min: number; max: number; step?: number; onSet: (v: number) => void; onDone?: (v: number) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    // React's onChange is the browser's "input" (every step); the browser's own "change" is the finger lifting.
    const el = ref.current!;
    const end = () => done.current?.(Number(el.value));
    el.addEventListener('change', end);
    return () => el.removeEventListener('change', end);
  }, []);
  return (
    <label className="sim-slide">
      <span>{name}</span>
      <b>{value}</b>
      <input ref={ref} type="range" aria-label={says} aria-valuetext={value} min={min} max={max} step={step} value={v} style={{ '--at': Math.max(0, Math.min(1, (v - min) / (max - min))) } as CSSProperties} onChange={(e) => onSet(Number(e.target.value))} />
    </label>
  );
}
