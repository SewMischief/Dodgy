// App updates (Plan B step 1). A new version downloads in the background, then waits:
// - no event Live: it goes in the next time Dodgy is out of sight (switched away from or locked), so it never
//   reloads in the middle of what's on screen;
// - the lock screen showing: it goes in right away, or a phone would keep an old lock until Dodgy is fully closed;
// - an event Live: it waits until the event closes, or until someone taps Update now on Your profile.
// Until the app has checked for a Live event, updates wait too, so a launch mid-event never updates.
// Note: if every Dodgy window is closed, the browser itself may start the new version on the next open.
import { useSyncExternalStore } from 'react';
import { registerSW } from 'virtual:pwa-register';

let apply: ((reload?: boolean) => Promise<void>) | undefined;
let waiting = false;
/** undefined = not known yet, so hold. */
let held: boolean | undefined;
let lockIdle = false;
const seen = new Set<() => void>();
const tell = () => seen.forEach((f) => f());

export function startUpdates() {
  apply = registerSW({
    immediate: true,
    // An app kept open (or resumed from the iPad's app switcher) never reloads, so look for a new version each time
    // Dodgy comes back on screen, not only at launch.
    onRegisteredSW(_url, r) {
      if (!r) return;
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void r.update().catch(() => {});
      });
    },
    onNeedRefresh() {
      waiting = true;
      tell();
      if (lockIdle) updateNow();
    },
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && waiting && held === false) updateNow();
  });
}

/** The app calls this whenever it knows whether an event is Live. */
export function holdUpdates(live: boolean) {
  held = live;
  tell();
}

/** The lock is showing. `idle` is false while a name is being typed: an update then waits until Dodgy is out of sight. */
export function lockShowing(idle: boolean): () => void {
  lockIdle = idle;
  holdUpdates(false);
  if (idle && waiting) updateNow();
  return () => {
    lockIdle = false;
    held = undefined; // back to not known, until the app has checked for a Live event
  };
}

/** Whether a waiting update is being held for a Live event. */
export const updateHeld = () => held !== false;

export function updateNow() {
  void apply?.(true);
}

/** True while a new version is downloaded and waiting. */
export function useUpdateWaiting(): boolean {
  return useSyncExternalStore(
    (f) => {
      seen.add(f);
      return () => seen.delete(f);
    },
    () => waiting,
  );
}
