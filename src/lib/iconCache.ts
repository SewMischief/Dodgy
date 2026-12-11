import { get, set } from 'idb-keyval';
import type { BunkerType } from './types';
import { palette } from './library';

// The sidebar's little 3D bunker pictures take about a second to draw (and need the whole 3D engine),
// so they're drawn once and kept: in memory for this visit, and on the iPad for the next launch.
// They're drawn again only when a bunker or the bunker colors change.
const KEY = 'bunker-icons';
const VERSION = 1;
let memo: { sig: string; icons: Record<string, string> } | null = null;

function signature(lib: BunkerType[]): string {
  return JSON.stringify([VERSION, palette.body, palette.cap, lib]);
}

export async function bunkerIcons(lib: BunkerType[]): Promise<Record<string, string>> {
  const sig = signature(lib);
  if (memo?.sig === sig) return memo.icons;
  try {
    const saved = (await get(KEY)) as typeof memo | undefined;
    if (saved?.sig === sig) return (memo = saved).icons;
  } catch {
    /* draw them instead */
  }
  const { renderBunkerIcons } = await import('./icons3d');
  const icons = await renderBunkerIcons(lib);
  memo = { sig, icons };
  void set(KEY, memo).catch(() => {});
  return icons;
}

/** Already drawn for this library and colors (no waiting needed). */
export function cachedBunkerIcons(lib: BunkerType[]): Record<string, string> | null {
  return memo?.sig === signature(lib) ? memo.icons : null;
}
