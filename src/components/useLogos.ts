import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { kitOf, kitPicks, loadOwnLogos, loadPicks, NO_PICKS, openPicks, pickLater, savePicks, SET_LOGOS, wornLogos, type ChangePicks, type LogoPic, type LogoPicks } from '../lib/logos';
import { LOGO_UPLOADS } from '../lib/solo';
import { usesTeam } from '../plans/gate';
import type { Layout } from '../lib/types';

/** The team's logos. Field Day has none of their code. */
export const teamLogos = import.meta.env.MODE === 'field' ? null : () => import('../lib/teamLogos');

/** What each open field shows for the added logos, so all of them hear of a change made for one that's been left. */
const readers = new Set<(own: LogoPic[]) => void>();
const readOwn = async () => {
  if (!LOGO_UPLOADS) return;
  const own = await loadOwnLogos();
  for (const show of readers) show(own);
};

const NONE: LogoPic[] = [];
const NOBODY: Record<string, string> = {};

/** The open field's logos: what's picked, which there are, and which bunker wears which. `onPick` gets the picks from before each pick, for Undo. */
export function useLogos(layout: Layout | null, look: string | undefined, onPick: (was: LogoPicks) => void) {
  const [picks, setPicks] = useState<LogoPicks>(NO_PICKS);
  const [own, setOwn] = useState<LogoPic[]>(NONE);
  const id = layout?.id;
  const eventId = layout?.eventId;
  const now = useRef(picks);
  now.current = picks;

  useEffect(() => {
    readers.add(setOwn);
    void readOwn().catch(() => {});
    return () => void readers.delete(setOwn);
  }, []);
  /** Gets the team's logos, and whether this person may add some. */
  const askTeam = useCallback(() => {
    if (teamLogos && usesTeam()) void teamLogos().then((t) => t.checkLogos()).then(readOwn).catch(() => {});
  }, []);
  const put = useCallback((p: LogoPicks) => {
    if (!id) return;
    now.current = p;
    setPicks(p);
    void savePicks({ id, eventId }, p).catch(() => {});
  }, [id, eventId]);

  const record = useRef(onPick);
  record.current = onPick;
  const pickNow = useCallback((p: LogoPicks) => {
    if (p === now.current) return;
    record.current(now.current);
    put(p);
  }, [put]);
  /** New picks, or a change to whatever they are by then, for one that had to wait for the team's app. */
  const pick = useCallback((to: LogoPicks | ChangePicks) => {
    if (typeof to !== 'function') pickNow(to);
    else if (id) void pickLater({ id, eventId }, to).catch(() => {});
  }, [id, eventId, pickNow]);

  useEffect(() => {
    setPicks(NO_PICKS);
    if (!id) return;
    let alive = true;
    const ready = loadPicks({ id, eventId }).then((p) => {
      if (alive) setPicks((now.current = p));
    }).catch(() => {});
    const shut = openPicks({ id, eventId }, { ready, pick: (to) => pickNow(to(now.current)) });
    return () => {
      alive = false;
      shut();
    };
  }, [id, eventId, pickNow]);

  const pics = useMemo(() => [...SET_LOGOS, ...own], [own]);
  const bunkers = layout?.bunkers;
  const kit = kitOf(picks, look);
  const worn = useMemo(() => {
    const p = kitPicks(picks, kit);
    if (!bunkers || (!p.on.length && !Object.keys(p.own).length)) return NOBODY;
    const w = wornLogos(bunkers, p, (x) => pics.some((p) => p.id === x));
    return Object.keys(w).length ? w : NOBODY;
  }, [bunkers, picks, kit, pics]);
  return { picks, kit, now, put, pick, pics, worn, readOwn, askTeam };
}
