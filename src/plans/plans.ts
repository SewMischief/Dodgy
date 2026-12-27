import { useEffect, useState, useSyncExternalStore } from 'react';
import { createStore, del, entries, get, set, type UseStore } from 'idb-keyval';
import { plansApi } from './api';
import { fields } from './fields';
import { setPlanNews, setPlansWaiting, setUsesPlans } from './gate';
import { planNews } from './news';
import { makePlans, type Kv, type State } from './sync';

const kv = (store?: UseStore): Kv => ({
  get: (k) => get(k, store),
  set: (k, v) => set(k, v, store),
  del: (k) => del(k, store),
  all: async <T,>(prefix: string) => (await entries<IDBValidKey, T>(store)).filter(([k]) => typeof k === 'string' && k.startsWith(prefix)).map(([, v]) => v),
});

let now: State | null = null;
const subs = new Set<() => void>();

export const plans = makePlans({
  api: plansApi(),
  beside: kv(),
  own: kv(createStore('dodgy-plans', 'plans')),
  fields,
  changed: (s) => {
    now = s;
    if (s.reach === 'ok') setUsesPlans(true);
    // Not on the team, or never signed in here: Dodgy stops asking by itself. The Team plans page still does.
    if (s.reach === 'not-allowed' || (s.reach === 'signed-out' && !s.list)) setUsesPlans(false);
    setPlansWaiting(s.waiting.some((i) => !i.refused));
    setPlanNews(!!planNews(s));
    subs.forEach((f) => f());
  },
});

let looking: Promise<unknown> | undefined;
/** Looks for newer plans, once at a time however many ask. */
export function look() {
  // Before the answer: if Dodgy closes during its first look ever, it still looks the next time.
  setUsesPlans(true);
  return (looking ??= plans.check().finally(() => (looking = undefined)));
}

/**
 * Team plans as this device knows them (null until read). With `looks`, it looks for newer ones now, when Dodgy comes back
 * on screen, when signal comes back, and every 2 minutes while it stays open. Looking never changes a plan.
 */
export function usePlans(looks = true): State | null {
  const [first, setFirst] = useState<State | null>(now);
  const live = useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => now);
  useEffect(() => {
    let on = true;
    void plans.state().then((s) => on && setFirst(s));
    if (!looks) return () => void (on = false);
    const ask = () => !document.hidden && void look().catch(() => {});
    ask();
    const t = setInterval(ask, 120_000);
    document.addEventListener('visibilitychange', ask);
    window.addEventListener('online', ask);
    return () => {
      on = false;
      clearInterval(t);
      document.removeEventListener('visibilitychange', ask);
      window.removeEventListener('online', ask);
    };
  }, [looks]);
  return live ?? first;
}
