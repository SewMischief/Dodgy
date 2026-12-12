import type { Tournament } from './types';

/** Drops fields older versions saved but the app no longer uses (players' shooting hand). */
export function dropOldFields(t: Tournament): Tournament {
  if (!t.teams?.some((tm) => tm.players?.some((p) => 'hand' in p))) return t;
  return {
    ...t,
    teams: t.teams.map((tm) => ({
      ...tm,
      players: tm.players.map((p) => {
        if (!('hand' in p)) return p;
        const { hand: _hand, ...rest } = p as typeof p & { hand?: unknown };
        return rest;
      }),
    })),
  };
}
