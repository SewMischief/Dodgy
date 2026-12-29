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

/** Whether this device asks the team's app for anything (plans, trips): once it has seen the team's plans, or its app was opened here. */
export const usesTeam = (store: Store = localStorage) => !!(store.getItem(USED) || tickerState(store));
export const setUsesPlans = (on: boolean, store: Store = localStorage) => flip(USED, on, store);
/** A plan is waiting on this device for signal. */
export const plansWaiting = (store: Store = localStorage) => !!store.getItem(WAITING);
export const setPlansWaiting = (on: boolean, store: Store = localStorage) => flip(WAITING, on, store);

/* Whether the Dodgy is red: there's a newer plan, or something to know about one of yours (news.ts). */
let news = false;
const subs = new Set<() => void>();
export const hasPlanNews = () => news;
export function setPlanNews(on: boolean) {
  if (on === news) return;
  news = on;
  subs.forEach((f) => f());
}
export const onPlanNews = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};

let opened = false;
/**
 * Looks for newer plans, and sends any that waited: as Dodgy opens, when it comes back on screen or signal comes back, and
 * on Home now and then. Other pages, Live above all, never look on a timer. A device that doesn't use plans loads nothing.
 */
export function watchPlans(home: boolean): () => void {
  const go = () => {
    if (document.hidden) return;
    if (usesTeam()) void import('./plans').then((m) => m.look()).catch(() => {});
    else if (plansWaiting()) void import('./plans').then((m) => m.plans.sendWaiting()).catch(() => {});
  };
  if (home || !opened) go();
  // The team's rulebooks and bunker logos rarely change, so once each time Dodgy opens is enough. They have to be here before the signal goes.
  if (!opened && usesTeam()) void import('../rules/team').then((t) => t.checkTeam()).catch(() => {});
  if (!opened && usesTeam()) void import('../lib/teamLogos').then((t) => t.checkLogos()).catch(() => {});
  opened = true;
  const t = home ? setInterval(go, 120_000) : undefined;
  document.addEventListener('visibilitychange', go);
  window.addEventListener('online', go);
  return () => {
    clearInterval(t);
    document.removeEventListener('visibilitychange', go);
    window.removeEventListener('online', go);
  };
}
