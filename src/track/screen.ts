// Which tracking page is open, remembered so it reopens after Safari closes.
// Kept apart from TrackApp so the home page can check it without loading tracking.
import { upgradeScreen } from '../lib/renames';

export type TrackScreen =
  | { name: 'home' }
  | { name: 'tour'; id: string; tab?: 'matches' | 'teams' | 'breakouts' }
  | { name: 'match'; id: string; back?: TrackScreen }
  | { name: 'breakout'; layoutId: string; id: string; back: TrackScreen }
  | { name: 'stats'; matchId?: string; tab?: 'teams' | 'schedule'; tourId?: string; back?: TrackScreen }
  /** Stats › a team's page (team = its name, lowercased). */
  | { name: 'team'; team: string; player?: string; back?: TrackScreen };

export const KEY = 'dodgy:track:screen';

export function savedTrackScreen(): TrackScreen | null {
  try {
    const s = localStorage.getItem(KEY);
    return s ? upgradeScreen<TrackScreen>(s) : null;
  } catch {
    return null;
  }
}
