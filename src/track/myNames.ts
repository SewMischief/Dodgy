// A scout's own names for bunkers (Goldy, Dec 29: read our codes, "but also add their own that they're used to").
// They stay on this device, by layout, and never touch the layout or our codes.
import type { Layout, PlacedBunker } from '../lib/types';
import { keep, waitingFor } from './unsaved';

const KEY = 'dodgy:mynames';
export const MINE_MAX = 24;
/** Bunker id to name. */
export type Mine = Record<string, string>;

const all = (): Record<string, Mine> => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
};
export const loadMine = (layoutId: string): Mine => waitingFor<Mine>(KEY + layoutId) ?? all()[layoutId] ?? {};
/** With no room for them, they wait (unsaved.ts). */
export const saveMine = (layoutId: string, m: Mine) => keep(KEY + layoutId, m, async () => localStorage.setItem(KEY, JSON.stringify({ ...all(), [layoutId]: m })));

/** Names a bunker and its mirrored twin. An empty name takes it off. */
export function nameMine(m: Mine, b: Pick<PlacedBunker, 'id' | 'twinId'>, name: string): Mine {
  const next = { ...m };
  for (const id of [b.id, b.twinId]) {
    if (!id) continue;
    if (name.trim()) next[id] = name.slice(0, MINE_MAX);
    else delete next[id];
  }
  return next;
}

/** The names drawn on Scout's field: our code, and the scout's own. */
export interface NameTag {
  id: string;
  x: number;
  y: number;
  ours: string;
  mine: string;
}

export function tagsOf(layout: Layout | null, mine: Mine): NameTag[] {
  return (layout?.bunkers ?? []).flatMap((b) => {
    // Our code from its own end, as that end's players say it.
    const [near, far] = b.x > 75 ? [b.name2, b.name] : [b.name, b.name2];
    const tag = { id: b.id, x: b.x, y: b.y, ours: near?.trim() || far?.trim() || '', mine: mine[b.id]?.trim() ?? '' };
    return tag.ours || tag.mine ? [tag] : [];
  });
}
