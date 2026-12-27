// The only part of team plans that loads with Dodgy: whether there's a reason to load the rest. A device where nobody
// ever signed in to the team's app never asks for plans. No "dodgy:" in front, so these stay out of backups.
import { tickerState } from '../lib/ticker.ts';

const USED = 'team-plans';
const WAITING = 'team-plans-waiting';
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const flip = (key: string, on: boolean, store: Store) => {
  try {
    if (on) store.setItem(key, '1');
    else store.removeItem(key);
  } catch {
    /* private mode */
  }
};

/** Home looks for newer plans once this device has seen the team's plans, or its app was opened here. */
export const asksForPlans = (store: Store = localStorage) => !!(store.getItem(USED) || tickerState(store));
export const setUsesPlans = (on: boolean, store: Store = localStorage) => flip(USED, on, store);
/** A plan is waiting on this device for signal. */
export const plansWaiting = (store: Store = localStorage) => !!store.getItem(WAITING);
export const setPlansWaiting = (on: boolean, store: Store = localStorage) => flip(WAITING, on, store);

/** Sends a plan that was waiting, as Dodgy opens and when signal comes back. */
export function watchPlans(): () => void {
  const go = () => {
    if (plansWaiting()) void import('./plans').then((m) => m.plans.sendWaiting()).catch(() => {});
  };
  go();
  window.addEventListener('online', go);
  return () => window.removeEventListener('online', go);
}
