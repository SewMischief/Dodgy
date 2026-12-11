// Which tracking page is open, remembered so it reopens after Safari closes.
// Kept apart from TrackApp so the home page can check it without loading tracking.
export type TrackScreen =
  | { name: 'home' }
  | { name: 'tour'; id: string; tab?: 'matches' | 'teams' | 'breakouts' }
  | { name: 'match'; id: string; back?: TrackScreen }
  | { name: 'breakout'; layoutId: string; id: string; back: TrackScreen }
  | { name: 'review'; matchId?: string; back?: TrackScreen };

export const KEY = 'dodgy:track:screen';

export function savedTrackScreen(): TrackScreen | null {
  try {
    const s = localStorage.getItem(KEY);
    return s ? (JSON.parse(s) as TrackScreen) : null;
  } catch {
    return null;
  }
}
