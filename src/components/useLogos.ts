import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { loadOwnLogos, loadPicks, NO_PICKS, savePicks, SET_LOGOS, wornLogos, type LogoPic, type LogoPicks } from '../lib/logos';
import { LOGO_UPLOADS } from '../lib/solo';
import { usesTeam } from '../plans/gate';
import type { Layout } from '../lib/types';

const NONE: LogoPic[] = [];
const NOBODY: Record<string, string> = {};

/** The open field's logos: what's picked, which there are, and which bunker wears which. */
export function useLogos(layout: Layout | null) {
  const [picks, setPicks] = useState<LogoPicks>(NO_PICKS);
  const [own, setOwn] = useState<LogoPic[]>(NONE);
  const id = layout?.id;
  const eventId = layout?.eventId;
  const now = useRef(picks);
  now.current = picks;

  const readOwn = useCallback(async () => {
    if (LOGO_UPLOADS) setOwn(await loadOwnLogos());
  }, []);
  useEffect(() => void readOwn().catch(() => {}), [readOwn]);
  /** Gets the team's logos, and whether this person may add some. */
  const askTeam = useCallback(() => {
    if (LOGO_UPLOADS && usesTeam()) void import('../lib/teamLogos').then((t) => t.checkLogos()).then(readOwn).catch(() => {});
  }, [readOwn]);
  useEffect(() => {
    setPicks(NO_PICKS);
    if (!id) return;
    let alive = true;
    void loadPicks({ id, eventId }).then((p) => alive && setPicks(p)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [id, eventId]);

  const put = useCallback((p: LogoPicks) => {
    if (!id) return;
    now.current = p;
    setPicks(p);
    void savePicks({ id, eventId }, p).catch(() => {});
  }, [id, eventId]);

  const pics = useMemo(() => [...SET_LOGOS, ...own], [own]);
  const bunkers = layout?.bunkers;
  const worn = useMemo(() => {
    if (!bunkers || (!picks.on.length && !Object.keys(picks.own).length)) return NOBODY;
    const w = wornLogos(bunkers, picks, (x) => pics.some((p) => p.id === x));
    return Object.keys(w).length ? w : NOBODY;
  }, [bunkers, picks, pics]);
  return { picks, now, put, pics, worn, readOwn, askTeam };
}
