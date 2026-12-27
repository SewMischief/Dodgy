// One saved place (Plan B step 2): the screen Dodgy reopens to, kept in one spot. Before, the app and Track
// each kept their own ('dodgy:lastScreen' for the session and 'dodgy:track:screen'), and they could disagree.
import { upgradeScreen } from '../lib/renames.ts';
import type { Screen } from './modes.ts';

export const PLACE_KEY = 'dodgy:place';
const OLD_TRACK_KEY = 'dodgy:track:screen';
/** Set for as long as this tab is open, so a reload can tell itself apart from a fresh start. */
const SESSION_KEY = 'dodgy:open';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** The saved place, if any. A Track page saved by an older Dodgy is taken over once. */
export function loadPlace(local: Store): Screen | null {
  try {
    const old = local.getItem(OLD_TRACK_KEY);
    if (old) {
      local.removeItem(OLD_TRACK_KEY);
      const start = upgradeScreen<NonNullable<Extract<Screen, { name: 'track' }>['start']>>(old);
      const place: Screen = { name: 'track', start, title: 'Scout' };
      local.setItem(PLACE_KEY, JSON.stringify(place));
      return place;
    }
    const s = local.getItem(PLACE_KEY);
    const place = s ? upgradeScreen<Screen & { title?: string }>(s) : null;
    // Tracking was called Track from Dec 11 and is Scout again everywhere (Goldy, Dec 16).
    if (place?.name === 'track' && place.title === 'Track') place.title = 'Scout';
    return place && fieldsPlace(place);
  } catch {
    return null;
  }
}

export function savePlace(local: Store, s: Screen) {
  try {
    local.setItem(PLACE_KEY, JSON.stringify(s));
  } catch {
    /* private mode: the app still works, it just won't reopen here */
  }
}

export function forgetPlace(local: Store) {
  local.removeItem(PLACE_KEY);
  local.removeItem(OLD_TRACK_KEY);
}

/** True if this tab was already open (a reload), and marks it open. */
export function reopened(session: Store): boolean {
  const was = session.getItem(SESSION_KEY) === '1';
  session.setItem(SESSION_KEY, '1');
  return was;
}

/** Where to open: a reload, or a game being tracked, goes back to the saved place; otherwise the event decides. */
export function openAt(place: Screen | null, reload: boolean): Screen | null {
  if (!place) return null;
  if (reload) return place;
  return place.name === 'track' && place.start?.name === 'match' ? place : null;
}

/**
 * Fields step 4 (Dec 15): the Plan and Field walk lists are gone and every field opens in Fields. A place saved before
 * that reopens in Fields instead (the Build list is now Event setup).
 */
export function fieldsPlace(place: Screen): Screen {
  const p = place as { name: string; id: string; mode?: string; walk?: boolean; review?: boolean };
  // The Home tile page is gone (v3.66). It was opened from Event setup.
  if (p.name === 'hometile') return { name: 'layouts' };
  if (p.name === 'layouts') return p.mode && p.mode !== 'build' ? { name: 'sandbox', open: 'shelf' } : { name: 'layouts' };
  // An event's layout had a page of its own until v3.67. Now it opens where every field does.
  if (p.name === 'editor') return { name: 'sandbox', open: { id: p.id, mode: p.review ? 'walk' : p.walk === false ? 'make' : 'plan' } };
  return place;
}
