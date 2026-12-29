import { useEffect, useMemo, useState } from 'react';
import type { SightBlocker } from './sight';
import type { BunkerType, PlacedBunker } from './types';

type Make = typeof import('./realBlockers').blockersOf;
let ready: Make | null = null;

/** The bunkers' real shapes for 2D screens, which load the 3D shapes only when something needs them. */
export const loadBlockers = async (): Promise<Make> => (ready ??= (await import('./realBlockers')).blockersOf);

/** What the bunkers block, or null while `on` is false or the shapes are still loading. */
export function useBlockers(bunkers: PlacedBunker[], library: BunkerType[], on: boolean): SightBlocker[] | null {
  const [make, setMake] = useState<Make | null>(() => ready);
  useEffect(() => {
    let live = true;
    if (on && !make) void loadBlockers().then((f) => live && setMake(() => f), () => {});
    return () => void (live = false);
  }, [on, make]);
  return useMemo(() => (on && make ? make(bunkers, library) : null), [on, make, bunkers, library]);
}
