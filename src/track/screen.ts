// Track's pages. Where Track is open is saved with the app's one saved place (src/shell/place.ts).

export type TrackScreen =
  | { name: 'home' }
  | { name: 'tour'; id: string; tab?: 'matches' | 'teams' | 'breakouts' }
  | { name: 'match'; id: string; back?: TrackScreen }
  | { name: 'breakout'; layoutId: string; id: string; back: TrackScreen }
  /** ended: opened by Game over, so the page shows the game-over bar with Back to Live. */
  | { name: 'stats'; matchId?: string; tab?: 'teams' | 'schedule' | 'combine'; tourId?: string; back?: TrackScreen; ended?: boolean }
  /** One game put together from every scout's log. */
  | { name: 'combined'; key: string; back?: TrackScreen }
  /** Stats › a team's page (team = its name, lowercased). */
  | { name: 'team'; team: string; player?: string; back?: TrackScreen };
