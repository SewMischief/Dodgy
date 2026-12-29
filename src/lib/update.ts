// App updates (Plan B step 1). A new version downloads in the background, then waits:
// - no event Live: it goes in the next time Dodgy is out of sight (switched away from or locked), so it never
//   reloads in the middle of what's on screen;
// - the lock screen showing: it goes in right away, or a phone would keep an old lock until Dodgy is fully closed;
// - a match in Play, a scouted game, or slides not sent yet: it waits until that's closed or sent, because a restart
//   loses the match, the game's Undo, and the slides;
// - an event Live: it waits until the event closes, or until someone taps Update now on Your profile.
// Until the app has checked for a Live event, updates wait too, so a launch mid-event never updates.
// While one waits, the Dodgy is red and Update is first in its menu (Goldy, Dec 26), during a Live event too: there it
// goes in only on a tap.
// Note: if every Dodgy window is closed, the browser itself may start the new version on the next open.
import { useEffect, useSyncExternalStore } from 'react';
import { registerSW } from 'virtual:pwa-register';

/** Told just before a new version goes in. */
let goingIn: (() => void) | undefined;
let apply: ((reload?: boolean) => Promise<void>) | undefined;
let waiting = false;
/** The waiting version's number, like v3.73, once known. */
let release = '';
/** undefined = not known yet, so hold. */
let held: boolean | undefined;
let lockIdle = false;
const seen = new Set<() => void>();
const tell = () => seen.forEach((f) => f());

export function startUpdates(before?: () => void) {
  goingIn = before;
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
      // Never kept offline, so it's always the new one's (vite.config.ts).
      void fetch('./release.txt', { cache: 'no-store' })
        .then((r) => (r.ok ? r.text() : ''))
        .then((t) => {
          if (/^v[\d.]{1,12}$/.test(t.trim())) release = t.trim();
          tell();
        })
        .catch(() => {});
      if (lockIdle) updateNow();
    },
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && waiting && held === false && !kept.size) updateNow();
  });
}

const kept = new Set<string>();
/** Something open that a restart would lose, or no longer there. */
export const wouldLose = (what: string, open: boolean) => void (open ? kept.add(what) : kept.delete(what));
/** The same, for as long as this page is open. */
export const useKeep = (what: string) =>
  useEffect(() => {
    wouldLose(what, true);
    return () => wouldLose(what, false);
  }, [what]);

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
  goingIn?.();
  // The plugin restarts the app only if it opened from the offline copy, which a first visit didn't.
  navigator.serviceWorker?.addEventListener('controllerchange', () => location.reload(), { once: true });
  void apply?.(true);
}

const subscribe = (f: () => void) => {
  seen.add(f);
  return () => void seen.delete(f);
};
/** True while a new version is downloaded and waiting. */
export const useUpdateWaiting = () => useSyncExternalStore(subscribe, () => waiting);
export const useWaitingRelease = () => useSyncExternalStore(subscribe, () => release);
