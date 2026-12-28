// The team's default tournament (Goldy, Dec 28), as this device last heard it: only what Prep needs before it draws. The
// rest is in teamTournament.ts. No "dodgy:" in front, so it stays out of backups: it's about who is signed in here.
import { useSyncExternalStore } from 'react';

const KEY = 'team-tournament';

export interface TeamPick {
  /** The default: a trip's id, '' for the one built into Dodgy, or nothing until the team's app says. */
  id?: string;
  /** Whether this person may send trips, and so pick the default. Set per person in Logistics. */
  can: boolean;
  /** The one this device already switched to. */
  on: string;
  /** The event Home made here for it, with nobody asked. */
  made?: string;
}

const raw = () => localStorage.getItem(KEY) ?? '{}';
const read = (s: string): TeamPick => ({ can: false, on: '', ...(JSON.parse(s) as Partial<TeamPick>) });
export const teamPick = () => read(raw());

const subs = new Set<() => void>();
export function rememberPick(more: Partial<TeamPick>): void {
  localStorage.setItem(KEY, JSON.stringify({ ...teamPick(), ...more }));
  subs.forEach((f) => f());
}

export const useTeamPick = (): TeamPick =>
  read(
    useSyncExternalStore((f) => {
      subs.add(f);
      return () => void subs.delete(f);
    }, raw),
  );
