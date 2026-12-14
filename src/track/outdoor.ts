// Outdoor look (Plan B step 3): one switch, saved with Track's high-contrast colors, so the Live page, Track, and
// Stats all read well in bright sun. A tiny shared store, so the Live page and Track stay in step.
import { useSyncExternalStore } from 'react';
import { loadPrefs, savePrefs } from './store';

let on = false;
const subs = new Set<() => void>();
const tell = (v: boolean) => {
  if (v === on) return;
  on = v;
  subs.forEach((f) => f());
};

/** Reads the saved switch once at startup. */
export const loadOutdoor = () => loadPrefs().then((p) => tell(!!p.highContrast));

/** Track's own high-contrast switch calls this, so the Live page follows. */
export const outdoorChanged = tell;

export async function setOutdoor(v: boolean): Promise<void> {
  tell(v);
  await savePrefs({ ...(await loadPrefs()), highContrast: v });
}

export const useOutdoor = () =>
  useSyncExternalStore(
    (f) => (subs.add(f), () => void subs.delete(f)),
    () => on,
  );
