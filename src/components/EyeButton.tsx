import { useCallback, useEffect, useState } from 'react';
import { readHidden, toggled, writeHidden } from '../lib/hidden';

/**
 * The eye button (Goldy's list item, Dec 11): tap the eye, tap things to hide them, tap Done.
 * A glowing, slashed eye means something on this list is hidden. Hidden on this device only, never deleted.
 */

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
export const EyeOpen = () => (
  <svg viewBox="0 0 24 24" {...S} aria-hidden="true">
    <path d="M2.1 12.3a1 1 0 0 1 0-.7 10.8 10.8 0 0 1 19.8 0 1 1 0 0 1 0 .7 10.8 10.8 0 0 1-19.8 0" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);
/** Goldy's pick Icon-B (Dec 15): an eye with a slash through it means something is hidden. */
export const EyeOff = () => (
  <svg viewBox="0 0 24 24" {...S} aria-hidden="true">
    <path d="M10.7 5.1A10.8 10.8 0 0 1 21.9 11.7a1 1 0 0 1 0 .7 10.8 10.8 0 0 1-1.4 2.6M14.1 14.2a3 3 0 0 1-4.2-4.2M17.5 17.5a10.8 10.8 0 0 1-15.4-5.1 1 1 0 0 1 0-.7 10.8 10.8 0 0 1 4.4-5.2M2 2l20 20" />
  </svg>
);

const listeners = new Set<() => void>();

/** One saved set per kind ("teams"), shared by every screen that shows that kind, kept in step live. */
export function useHidden(kind: string) {
  const [hidden, setHidden] = useState(() => readHidden(localStorage, kind));
  useEffect(() => {
    const on = () => setHidden(readHidden(localStorage, kind));
    listeners.add(on);
    return () => void listeners.delete(on);
  }, [kind]);
  const toggle = useCallback(
    (id: string) => {
      writeHidden(localStorage, kind, toggled(readHidden(localStorage, kind), id));
      listeners.forEach((f) => f());
    },
    [kind],
  );
  return { hidden, toggle };
}

/** Open eye = nothing hidden. Glowing slashed eye + count = some hidden. While picking it reads "Done". */
export default function EyeButton({ picking, count, onClick }: { picking: boolean; count: number; onClick: () => void }) {
  if (picking)
    return (
      <button className="eye-btn picking" onClick={onClick} aria-pressed="true">
        <EyeOff /> Done
      </button>
    );
  return (
    <button className={'eye-btn' + (count ? ' shut' : '')} onClick={onClick} aria-label={count ? `${count} hidden. Tap to show or hide` : 'Hide things'} title={count ? `${count} hidden on this device` : 'Hide things'}>
      {count ? <EyeOff /> : <EyeOpen />}
      {count ? <b>{count}</b> : null}
    </button>
  );
}
