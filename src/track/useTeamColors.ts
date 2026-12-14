import { useEffect, useState } from 'react';
import { inkOn, matchColors, teamColorsFor, type TeamColors } from './colors';
import { loadTeamFile, teamKey } from './teams';
import type { Team, TeamKey } from './types';

/**
 * The two sides' colors for a match, from each team's page (or its starting colors). `ink` is the
 * arrow and shooting-mark color for each side. High contrast keeps its own pair and black ink.
 */
export function useTeamColors(base: Record<TeamKey, string>, teamA: Team | undefined, teamB: Team | undefined, highContrast = false): { colors: Record<TeamKey, string>; ink: Record<TeamKey, string> } {
  const nameA = teamA?.name;
  const nameB = teamB?.name;
  const keyA = teamA && teamKey(teamA);
  const keyB = teamB && teamKey(teamB);
  const [saved, setSaved] = useState<{ a?: TeamColors; b?: TeamColors }>({});
  useEffect(() => {
    let live = true;
    void (async () => {
      const [a, b] = await Promise.all([keyA ? loadTeamFile(keyA) : undefined, keyB ? loadTeamFile(keyB) : undefined]);
      if (live) setSaved({ a: a?.colors, b: b?.colors });
    })();
    return () => {
      live = false;
    };
  }, [keyA, keyB]);
  if (highContrast) return { colors: base, ink: { A: '#111111', B: '#111111' } };
  const a = teamColorsFor(nameA, saved.a);
  const b = teamColorsFor(nameB, saved.b);
  const colors = matchColors(base, a, b);
  return { colors, ink: { A: inkOn(colors.A, a?.accent), B: inkOn(colors.B, b?.accent) } };
}
