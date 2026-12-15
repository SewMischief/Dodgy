// The three modes (Plan B step 2): Prep, Live, and Review. Every screen belongs to one mode, or to the top bar
// (Library, Fields, Rules, and Your profile), which every mode can reach. docs/plan-b/screens.md is the table.
import type { TrackScreen } from '../track/screen';

export type Mode = 'prep' | 'live' | 'review';
export type Place = Mode | 'library' | 'sandbox' | 'rules' | 'profile';

export type Screen =
  | { name: 'home' }
  | { name: 'layouts'; mode: 'build' | 'plan' | 'review' }
  | { name: 'editor'; id: string; walk?: boolean; review?: boolean; from?: 'build' | 'plan' | 'review' | 'fields'; live?: boolean }
  | { name: 'library'; from?: 'libhome' }
  | { name: 'libhome' }
  | { name: 'archive' }
  | { name: 'review' }
  | { name: 'profile' }
  | { name: 'track'; start?: TrackScreen; title?: string }
  | { name: 'rules' }
  | { name: 'rosters' }
  | { name: 'hometile' }
  | { name: 'teams'; team?: string }
  | { name: 'event'; id: string }
  | { name: 'sandbox'; open: 'last' | 'shelf' | { id: string; mode: 'make' | 'walk' | 'plan' } };

export const MODE_NAMES: Record<Mode, string> = { prep: 'Prep', live: 'Live', review: 'Review' };

/** Where a screen lives. Home is the Live page while an event is Live, and Prep's event page otherwise. */
export function placeOf(s: Screen, live: boolean): Place {
  switch (s.name) {
    case 'home':
      return live ? 'live' : 'prep';
    case 'event':
    case 'rosters':
    case 'teams':
    case 'hometile':
      return 'prep';
    case 'layouts':
      return s.mode === 'review' ? 'review' : 'prep';
    case 'editor':
      // Live › Field: the live event's layout, view only. Opened from Fields: it stays in Fields.
      if (s.from === 'fields') return 'sandbox';
      return s.live ? 'live' : s.review || s.from === 'review' ? 'review' : 'prep';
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
  const field = live?.layoutIds?.[0];
  if (mode === 'prep')
    return [
      { key: 'events', label: 'Events', screen: { name: 'home' } },
      { key: 'build', label: 'Layouts', screen: { name: 'layouts', mode: 'build' } },
      { key: 'plan', label: 'Plan', screen: { name: 'layouts', mode: 'plan' } },
      { key: 'rosters', label: 'Rosters', screen: { name: 'rosters' } },
      { key: 'teams', label: 'Team pages', screen: { name: 'teams' } },
    ];
  if (mode === 'live')
    return [
      ...(live ? [{ key: 'now', label: 'Now', screen: { name: 'home' } } as ModeTab] : []),
      { key: 'track', label: 'Track', screen: { name: 'track', start: tour ? { name: 'tour', id: tour } : { name: 'home' }, title: 'Track' } },
      ...(field ? [{ key: 'field', label: 'Field', screen: { name: 'editor', id: field, walk: true, review: true, live: true } } as ModeTab] : []),
    ];
  return [
    { key: 'games', label: 'Games', screen: { name: 'review' } },
    { key: 'stats', label: 'Stats', screen: { name: 'track', start: { name: 'stats', tourId: tour }, title: 'Stats' } },
    { key: 'walk', label: 'Field walk', screen: { name: 'layouts', mode: 'review' } },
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
      return s.mode === 'review' ? 'walk' : s.mode;
    case 'editor':
      return s.live ? 'field' : s.review || s.from === 'review' ? 'walk' : s.walk ? 'plan' : 'build';
    case 'rosters':
    case 'teams':
      return s.name;
    case 'hometile':
      return 'build';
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

/** Where Dodgy opens on a fresh start: the mode follows the event. */
export function startMode(events: Array<{ status: string }>): Mode {
  if (events.some((e) => e.status === 'live')) return 'live';
  if (events.some((e) => e.status === 'setup')) return 'prep';
  return 'review';
}
