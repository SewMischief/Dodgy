// The three modes (Plan B step 2): Prep, Live, and Review. Every screen belongs to one mode, or to the top bar
// (Library, Fields, Rules, and Your profile), which every mode can reach. docs/plan-b/screens.md is the table.
import type { TrackScreen } from '../track/screen';
import type { SECTION_ICON } from '../lib/sectionIcons';

export type Mode = 'prep' | 'live' | 'review';
export type Place = Mode | 'start' | 'library' | 'sandbox' | 'rules' | 'profile' | 'team';

export type TeamPage = 'trip' | 'info' | 'chat' | 'money';

export type Screen =
  /** Home (Goldy's pick H, Dec 15): the live event's layout during a tournament, Fields on normal days. */
  | { name: 'start' }
  | { name: 'home' }
  /** Event setup: events, their layouts, and new events (Fields step 4: Plan and Field walk lists are gone). */
  | { name: 'layouts' }
  | { name: 'library'; from?: 'libhome' }
  | { name: 'libhome' }
  | { name: 'archive' }
  /** `game`: that game's combined view, by its key, or the practice one. */
  | { name: 'review'; game?: string }
  | { name: 'profile' }
  | { name: 'track'; start?: TrackScreen; title?: string }
  | { name: 'rules' }
  /** Our own team's pages, from Home: the trip, the chat, and the money, beside our roster (Goldy, Dec 23). */
  | { name: 'team'; page?: TeamPage }
  | { name: 'rosters'; from?: 'team' }
  | { name: 'teams'; team?: string; player?: string }
  | { name: 'event'; id: string }
  /** Team plans (src/plans), from Plan (`from`: the open layout) or from the red Dodgy's menu, whose tap also gets the newer ones. */
  | { name: 'plans'; from?: { id: string; name: string }; get?: number }
  /** `back`: the page the field was opened from, for the way back up in its menu. */
  | { name: 'sandbox'; open: 'last' | 'shelf' | { id: string; mode: 'make' | 'walk' | 'plan' }; back?: Screen };

/** What the way back up to a page says: the page's own title. Home needs none, since its button is always in the menu. */
export function wayBack(s: Screen, live: boolean): string | undefined {
  if (s.name === 'home') return live ? 'Now' : 'Next up';
  return s.name === 'event' ? 'Event' : s.name === 'layouts' ? 'Events' : undefined;
}

/** Where a screen lives. Home is the Live page while an event is Live, and Prep's event page otherwise. */
export function placeOf(s: Screen, live: boolean): Place {
  switch (s.name) {
    case 'start':
      return 'start';
    case 'home':
      return live ? 'live' : 'prep';
    case 'rosters':
      return s.from ?? 'prep';
    case 'event':
    case 'teams':
      return 'prep';
    case 'layouts':
      return 'prep';
    case 'track':
      return s.title === 'Stats' || s.start?.name === 'stats' || s.start?.name === 'combined' || s.start?.name === 'team' ? 'review' : 'live';
    case 'archive':
    case 'review':
      return 'review';
    case 'library':
    case 'libhome':
      return 'library';
    case 'sandbox':
    case 'plans':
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
  icon: keyof typeof SECTION_ICON;
  screen: Screen;
}

/** The pages inside each mode, and inside Team, in the order the team works: round buttons beside Home in the Dodgy menu (Goldy, Dec 26). */
export function modeTabs(mode: Mode | 'team', live: { id: string; tournamentId?: string; layoutIds?: string[] } | null): ModeTab[] {
  const tour = live?.tournamentId;
  if (mode === 'prep')
    return [
      { key: 'events', label: 'Events', icon: 'events', screen: { name: 'home' } },
      { key: 'rosters', label: 'Rosters', icon: 'rosters', screen: { name: 'rosters' } },
      { key: 'teams', label: 'Teams', icon: 'team', screen: { name: 'teams' } },
    ];
  if (mode === 'team')
    return [
      { key: 'trip', label: 'Trip', icon: 'trip', screen: { name: 'team', page: 'trip' } },
      { key: 'chat', label: 'Chat', icon: 'chat', screen: { name: 'team', page: 'chat' } },
      { key: 'money', label: 'Money', icon: 'money', screen: { name: 'team', page: 'money' } },
      { key: 'rosters', label: 'Roster', icon: 'profile', screen: { name: 'rosters', from: 'team' } },
    ];
  if (mode === 'live')
    return [
      ...(live ? [{ key: 'now', label: 'Now', icon: 'now', screen: { name: 'home' } } as ModeTab] : []),
      { key: 'track', label: 'Scout', icon: 'scout', screen: { name: 'track', start: tour ? { name: 'tour', id: tour } : { name: 'home' }, title: 'Scout' } },
    ];
  return [
    { key: 'games', label: 'Games', icon: 'review', screen: { name: 'review' } },
    { key: 'stats', label: 'Stats', icon: 'stats', screen: { name: 'track', start: { name: 'stats', tourId: tour }, title: 'Stats' } },
    { key: 'archive', label: 'Archive', icon: 'archive', screen: { name: 'archive' } },
  ];
}

/** Which tab a screen sits under, so the menu can light it. */
export function tabOf(s: Screen, live: boolean): string | undefined {
  switch (s.name) {
    case 'home':
      return live ? 'now' : 'events';
    case 'event':
      return 'events';
    case 'layouts':
      return 'events';
    case 'rosters':
    case 'teams':
      return s.name;
    case 'track':
      return placeOf(s, live) === 'review' ? 'stats' : 'track';
    case 'archive':
      return 'archive';
    case 'review':
      return 'games';
    case 'team':
      return s.page === 'chat' || s.page === 'money' ? s.page : 'trip';
    default:
      return undefined;
  }
}
