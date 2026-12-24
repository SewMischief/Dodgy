// The three modes (Plan B step 2): Prep, Live, and Review. Every screen belongs to one mode, or to the top bar
// (Library, Fields, Rules, and Your profile), which every mode can reach. docs/plan-b/screens.md is the table.
import type { TrackScreen } from '../track/screen';

export type Mode = 'prep' | 'live' | 'review';
export type Place = Mode | 'start' | 'library' | 'sandbox' | 'rules' | 'profile' | 'team';

export type Screen =
  /** Home (Goldy's pick H, Dec 15): the live event's layout during a tournament, Fields on normal days. */
  | { name: 'start' }
  | { name: 'home' }
  /** Event setup: events, their layouts, and new events (Fields step 4: Plan and Field walk lists are gone). */
  | { name: 'layouts' }
  /** A field open in the editor. It lives in Fields, except Live's view of the live event's field. */
  | { name: 'editor'; id: string; walk?: boolean; review?: boolean; live?: boolean }
  | { name: 'library'; from?: 'libhome' }
  | { name: 'libhome' }
  | { name: 'archive' }
  | { name: 'review' }
  | { name: 'profile' }
  | { name: 'track'; start?: TrackScreen; title?: string }
  | { name: 'rules' }
  /** Our own team's page, from Home: messages, logistics, expenses, and our roster (Goldy, Dec 23). */
  | { name: 'team' }
  | { name: 'rosters'; from?: 'team' }
  | { name: 'hometile' }
  | { name: 'teams'; team?: string }
  | { name: 'event'; id: string }
  | { name: 'sandbox'; open: 'last' | 'shelf' | { id: string; mode: 'make' | 'walk' | 'plan' } };

export const MODE_NAMES: Record<Mode, string> = { prep: 'Prep', live: 'Live', review: 'Review' };

/** Where a screen lives. Home is the Live page while an event is Live, and Prep's event page otherwise. */
export function placeOf(s: Screen, live: boolean): Place {
  switch (s.name) {
    case 'start':
      return 'start';
    case 'home':
      return live ? 'live' : 'prep';
    case 'event':
    case 'rosters':
    case 'teams':
    case 'hometile':
      return 'prep';
    case 'layouts':
      return 'prep';
    case 'editor':
      // Live's field view (the live event's layout, view only) stays in Live; every other field is in Fields.
      return s.live ? 'live' : 'sandbox';
    case 'track':
      return s.title === 'Stats' || s.start?.name === 'stats' || s.start?.name === 'team' ? 'review' : 'live';
    case 'archive':
    case 'review':
      return 'review';
    case 'library':
    case 'libhome':
      return 'library';
    case 'sandbox':
      return 'sandbox';
    case 'rules':
      return 'rules';
    case 'profile':
      return 'profile';
    case 'team':
      return 'team';
  }
}

export interface ModeTab {
  key: string;
  label: string;
  screen: Screen;
}

/** The pages inside each mode, in the order the team works. */
export function modeTabs(mode: Mode, live: { id: string; tournamentId?: string; layoutIds?: string[] } | null): ModeTab[] {
  const tour = live?.tournamentId;
  if (mode === 'prep')
    return [
      { key: 'events', label: 'Events', screen: { name: 'home' } },
      { key: 'rosters', label: 'Rosters', screen: { name: 'rosters' } },
      { key: 'teams', label: 'Team pages', screen: { name: 'teams' } },
    ];
  if (mode === 'live')
    return [
      ...(live ? [{ key: 'now', label: 'Now', screen: { name: 'home' } } as ModeTab] : []),
      { key: 'track', label: 'Scout', screen: { name: 'track', start: tour ? { name: 'tour', id: tour } : { name: 'home' }, title: 'Scout' } },
    ];
  return [
    { key: 'games', label: 'Games', screen: { name: 'review' } },
    { key: 'stats', label: 'Stats', screen: { name: 'track', start: { name: 'stats', tourId: tour }, title: 'Stats' } },
    { key: 'archive', label: 'Archive', screen: { name: 'archive' } },
  ];
}

/** Which tab a screen sits under, so the tab strip can light it. */
export function tabOf(s: Screen, live: boolean): string | undefined {
  switch (s.name) {
    case 'home':
      return live ? 'now' : 'events';
    case 'event':
      return 'events';
    case 'layouts':
      return 'events';
    case 'editor':
      return s.live ? 'now' : undefined;
    case 'rosters':
    case 'teams':
      return s.name;
    case 'hometile':
      return 'events';
    case 'track':
      return placeOf(s, live) === 'review' ? 'stats' : 'track';
    case 'archive':
      return 'archive';
    case 'review':
      return 'games';
    default:
      return undefined;
  }
}
