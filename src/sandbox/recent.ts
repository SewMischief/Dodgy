import type { LayoutSummary } from '../lib/store';

export type Recent = LayoutSummary & { free: boolean };

/** Two layouts to walk: the free fields changed last, then the newest event layouts (so a first visit has some too). */
export function recentLayouts(free: LayoutSummary[], all: LayoutSummary[], n = 2): Recent[] {
  const ids = new Set(free.map((l) => l.id));
  const mine = [...free].sort((a, b) => b.updatedAt - a.updatedAt).map((l) => ({ ...l, free: true }));
  const events = all
    .filter((l) => !ids.has(l.id) && l.count > 0)
    .sort((a, b) => (b.start ?? '').localeCompare(a.start ?? '') || b.updatedAt - a.updatedAt)
    .map((l) => ({ ...l, free: false }));
  return [...mine, ...events].slice(0, n);
}
