import type { Opp } from './sight';

/** The opps on each field, kept on this device like the shot sim. Apart from sight.ts, so deleting a field doesn't load its math. */
const key = (layoutId: string) => `dodgy:opps:${layoutId}`;
export const MAX_OPPS = 5;

export function loadOpps(layoutId: string): Opp[] {
  try {
    const raw = localStorage.getItem(key(layoutId));
    const list = raw ? (JSON.parse(raw) as Opp[]) : [];
    return Array.isArray(list) ? list.filter((w) => w && Number.isFinite(w.x) && Number.isFinite(w.y)).slice(0, MAX_OPPS) : [];
  } catch {
    return [];
  }
}

export function saveOpps(layoutId: string, list: Opp[]) {
  try {
    if (list.length) localStorage.setItem(key(layoutId), JSON.stringify(list));
    else localStorage.removeItem(key(layoutId));
  } catch {
    /* private mode: just don't remember */
  }
}
