// Saves a little after the last change (so a drag doesn't write on every step), and right away when the field is
// left or the app goes to the background. Before Dec 21 a change made just before leaving the field was dropped:
// leaving cancelled the waiting save instead of doing it.

export interface Saver<T, R = unknown> {
  /** Save this value soon (replaces any value still waiting). */
  later: (v: T) => void;
  /** Save the waiting value now, if there is one, and give what `save` says. */
  now: () => R | undefined;
  /** Drop the waiting value and never save again: the field is being deleted, and a late save would bring it back. */
  stop: () => void;
}

/** A save that answers false didn't land (the device is full): its value waits for the next chance, unless there's a newer one. */
export function makeSaver<T, R = unknown>(save: (v: T) => R, wait = 300): Saver<T, R> {
  let waiting: { v: T } | null = null;
  let h: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  const now = () => {
    if (h !== undefined) clearTimeout(h);
    h = undefined;
    if (!waiting) return;
    const { v } = waiting;
    waiting = null;
    const did = save(v);
    if (did instanceof Promise)
      void did.then((ok) => {
        if (ok === false && !waiting && !stopped) waiting = { v };
      });
    return did;
  };
  return {
    later: (v) => {
      if (stopped) return;
      waiting = { v };
      if (h !== undefined) clearTimeout(h);
      h = setTimeout(now, wait);
    },
    now,
    stop: () => {
      stopped = true;
      waiting = null;
      now();
    },
  };
}
