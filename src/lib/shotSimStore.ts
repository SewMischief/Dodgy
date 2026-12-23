import { useSyncExternalStore } from 'react';
import type { ShotSim } from '../physics/shotSim.ts';

/** The shot set up on each field, kept on this device like Opps. 2D and 3D share it, so a drag in one shows in the other. */
const key = (layoutId: string) => `dodgy:shot-sim:${layoutId}`;
const live = new Map<string, ShotSim | null>();
const listeners = new Set<() => void>();

const NUMS = ['x', 'y', 'height', 'tx', 'ty', 'th', 'spread'] as const;
export function readSim(raw: string | null): ShotSim | null {
  try {
    const s = raw ? (JSON.parse(raw) as ShotSim) : null;
    return s && NUMS.every((k) => Number.isFinite(s[k])) && [0, 1, 2].includes(s.spread) ? s : null;
  } catch {
    return null;
  }
}

function get(layoutId: string): ShotSim | null {
  if (!live.has(layoutId)) {
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(key(layoutId));
    } catch {
      /* private mode */
    }
    live.set(layoutId, readSim(raw));
  }
  return live.get(layoutId) ?? null;
}

/** `final` false while a finger is still dragging: shown, but not saved yet. */
export function setSim(layoutId: string, s: ShotSim | null, final = true) {
  live.set(layoutId, s);
  for (const f of listeners) f();
  if (!final) return;
  try {
    if (s) localStorage.setItem(key(layoutId), JSON.stringify(s));
    else localStorage.removeItem(key(layoutId));
  } catch {
    /* private mode: just don't remember */
  }
}

const subscribe = (f: () => void) => (listeners.add(f), () => void listeners.delete(f));
export const useSim = (layoutId: string) => useSyncExternalStore(subscribe, () => get(layoutId));
