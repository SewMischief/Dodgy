// What's left to settle in a combined game, in the order that clears the most first, and what's saved for each answer.
// Pure, so it's tested on its own.
import { BOTH, OPEN } from '../track/blend.ts';
import type { Combined, Conflict } from '../track/merge';
import type { LogFix, Match, TeamKey } from '../track/types';

/** The made-up game to practice on: never saved. */
export const PRACTICE_KEY = 'practice-logs';

/** One thing to ask: about a scout's whole log, or one spot. */
export type Ask = { kind: 'mixed'; copyId: string } | { kind: 'spot'; id: string };

const ORDER: Array<Conflict['what']> = ['same', 'five', 'won', 'breakout', 'out', 'when', 'log', 'spot'];
/** Whole logs, whether two points are one, and who played first, since one answer can clear many spots. Then who won, breakouts, outs, and later spots, point by point. */
export function toSettle(c: Combined, team?: TeamKey): Ask[] {
  const spots = c.conflicts.filter((k) => !k.settled && (!team || !k.team || k.team === team));
  return [
    ...c.logs.filter((l) => l.mixed).map((l): Ask => ({ kind: 'mixed', copyId: l.copyId })),
    ...[...spots].sort((a, b) => ORDER.indexOf(a.what) - ORDER.indexOf(b.what) || a.pointIndex - b.pointIndex).map((k): Ask => ({ kind: 'spot', id: k.id })),
  ];
}
/** Whether it still needs an answer: a fix to a whole log can clear a spot on its own. */
export const stillOpen = (c: Combined, a: Ask): boolean => (a.kind === 'mixed' ? c.logs.some((l) => l.copyId === a.copyId && l.mixed) : c.conflicts.some((k) => k.id === a.id));

/** Whose word is right: one side, both in the order they went, or nobody's. */
export const pickOf = (k: Conflict, sides: number[] | 'open'): string => (sides === 'open' ? OPEN : sides.map((i) => k.options[i].copyIds[0]).join(BOTH));
/** Which sides count now, in order. Empty = left open, or not settled. */
export const sidesOf = (k: Conflict): number[] => (k.chosen === OPEN ? [] : k.chosen.split(BOTH).map((c) => k.options.findIndex((o) => o.copyIds.includes(c))).filter((i) => i >= 0));

// Answers are kept on one copy of the game (the first), never in what anyone logged.
export const withPick = (m: Match, id: string, pick: string): Match => ({ ...m, picks: { ...m.picks, [id]: pick } });
const withFix = (m: Match, copyId: string, fix: LogFix): Match => ({ ...m, fixes: { ...m.fixes, [copyId]: { ...m.fixes?.[copyId], ...fix } } });
export const withSwap = (m: Match, copyId: string, ids: [string, string]) => withFix(m, copyId, { swap: [...(m.fixes?.[copyId]?.swap ?? []), ids] });
export const withKeep = (m: Match, copyId: string, ids: [string, string]) => withFix(m, copyId, { keep: [...(m.fixes?.[copyId]?.keep ?? []), [...ids].sort().join('|')] });
/** Takes back a swap or a "leave it as is", so it's asked again if it still looks mixed up. */
export const withoutFix = (m: Match, copyId: string, kind: 'swap' | 'keep', i: number) => withFix(m, copyId, { [kind]: (m.fixes?.[copyId]?.[kind] as unknown[]).filter((_, k) => k !== i) });
export const withOff = (m: Match, copyId: string, off: boolean) => withFix(m, copyId, { off });

/** Names short enough for a small cell: "dorito 1" is D1, "mini brick 2" is Mini B2, and "temple" is Temple. */
export function shortPlace(name: string | undefined): string {
  const m = name?.match(/^(dorito|snake)(?: (\d+))?$/i);
  if (m) return m[1][0].toUpperCase() + (m[2] ?? '1');
  if (!name) return 'Spot';
  const [first, next, ...rest] = name.split(' ');
  const n = rest.at(-1) ?? '';
  return bigName(first).slice(0, next ? 6 : 7) + (next ? ' ' + next[0].toUpperCase() + (/^\d+$/.test(n) ? n : '') : '');
}
export const bigName = (s: string) => s && s[0].toUpperCase() + s.slice(1);
