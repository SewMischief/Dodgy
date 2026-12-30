// Refresh site (Goldy, Dec 15): get the newest Dodgy right now. It drops the saved offline copy of the app's files
// (service worker and its caches) and reloads on Home. Saved layouts, events, rosters, and settings live in the
// device's database and local storage, which this never touches.

import { PLACE_KEY } from '../shell/place.ts';
import { isAppCopy } from './offlineCaches.ts';
import { anyUnsaved } from './wouldLose.ts';

type Deps = {
  online: () => boolean;
  /** Can the site be reached right now? (So the offline copy is never dropped while there's no internet.) */
  reachable: () => Promise<boolean>;
  unregister: () => Promise<unknown>;
  clearCaches: () => Promise<unknown>;
  goHome: () => void;
  reload: () => void;
};

/** 'unsaved': something isn't saved yet, and a restart would lose it. */
export type RefreshResult = 'reloading' | 'offline' | 'unsaved';

export async function refreshSite(d: Deps = browser()): Promise<RefreshResult> {
  if (anyUnsaved()) return 'unsaved';
  if (!d.online() || !(await d.reachable().catch(() => false))) return 'offline';
  await d.unregister().catch(() => {});
  await d.clearCaches().catch(() => {});
  d.goHome();
  d.reload();
  return 'reloading';
}

function browser(): Deps {
  return {
    online: () => navigator.onLine,
    reachable: async () => (await fetch('./index.html', { cache: 'no-store' })).ok,
    // Only this app's own copy: Dodgy and Field Day share an address, and refreshing one must not take the other
    // offline. The big saved downloads (voice, physics deck) stay too.
    unregister: async () => (await navigator.serviceWorker?.getRegistration())?.unregister(),
    clearCaches: async () => ('caches' in window ? Promise.all((await caches.keys()).filter((k) => isAppCopy(k, new URL('./', document.baseURI).href)).map((k) => caches.delete(k))) : []),
    // A reload reopens the saved place (src/shell/place.ts), so save Home as the place first.
    goHome: () => localStorage.setItem(PLACE_KEY, JSON.stringify({ name: 'start' })),
    reload: () => location.reload(),
  };
}
