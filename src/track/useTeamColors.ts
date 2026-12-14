import { useEffect, useState } from 'react';
import { norm } from '../lib/names';
import { inkOn, matchColors, teamColorsFor, type TeamColors } from './colors';
import { loadTeamFile } from './teams';
import type { TeamKey } from './types';

/**
 * The two sides' colors for a match, from each team's page (or its starting colors). `ink` is the
 * arrow and shooting-mark color for each side. High contrast keeps its own pair and black ink.
 */
export function useTeamColors(base: Record<TeamKey, string>, nameA: string | undefined, nameB: string | undefined, highContrast = false): { colors: Record<TeamKey, string>; ink: Record<TeamKey, string> } {
  const [saved, setSaved] = useState<{ a?: TeamColors; b?: TeamColors }>({});
  useEffect(() => {
    let live = true;
    void (async () => {
      const [a, b] = await Promise.all([nameA ? loadTeamFile(norm(nameA)) : undefined, nameB ? loadTeamFile(norm(nameB)) : undefined]);
      if (live) setSaved({ a: a?.colors, b: b?.colors });
    })();
    return () => {
      live = false;
    };
  }, [nameA, nameB]);
  if (highContrast) return { colors: base, ink: { A: '#111111', B: '#111111' } };
  const a = teamColorsFor(nameA, saved.a);
  const b = teamColorsFor(nameB, saved.b);
  const colors = matchColors(base, a, b);
  return { colors, ink: { A: inkOn(colors.A, a?.accent), B: inkOn(colors.B, b?.accent) } };
}
