// Events: one record per Pro event that holds its layouts, tournament, checklist, and trip together.
// See docs/restructure-plan.md, section 4. Dates are information only: nothing here ever changes by date.
import type { MarkLayer, ViewStyle } from '../lib/types';
import type { Player } from '../track/types';

export type EventStatus = 'setup' | 'live' | 'closed';
// 'setup'  = created, being filled in (default)
// 'live'   = the weekend is on; Home turns into Track (set by the Go live button only)
// 'closed' = packed into the Archive (set by Close out only); Reopen puts it back to 'setup'

export interface DodgyEvent {
  id: string;
  name: string; // "World Cup 2026", always with its year
  place?: string; // same as Layout.event.place
  notes?: string; // same as Layout.event.notes
  start?: string; // YYYY-MM-DD, information only, never triggers anything
  end?: string;
  status: EventStatus;
  createdAt: number;
  updatedAt: number;
  liveAt?: number;
  closedAt?: number;
  templateId?: string;
  /** First one is the main field. */
  layoutIds: string[];
  /** The existing Pro Tournament record (rosters, games, brackets, matches point at it). */
  tournamentId?: string;
  /** Phase 3+: Library team ids entered in this event, with the roster as played. */
  entries?: Entry[];
  checklist: ChecklistItem[];
  trip?: Trip;
  shortcuts?: EventShortcuts;
  /**
   * Its trip in the team's app (teamTrip.ts). `was`: what both had when they were last brought together, so it's clear
   * later which side changed. Version 0: sent, but the answer never came.
   */
  teamTrip?: { id: string; version: number; was?: TripInfo };
  /** Set by the move to events: where this event came from. */
  migratedFrom?: { layoutIds?: string[]; tournamentIds?: string[]; names?: string[] };
}

/** What an event and its trip have in common: all that ever goes to the team's app. */
export interface TripInfo {
  name: string;
  place: string;
  /** YYYY-MM-DD, or empty. */
  start: string;
  end: string;
  /** Names only, never players. */
  teams: string[];
}

/** The short version kept in the events list, so the list loads without opening every event. */
export interface EventSummary {
  id: string;
  name: string;
  status: EventStatus;
  start?: string;
  end?: string;
  updatedAt: number;
  layouts: number;
}

export interface Entry {
  teamId: string; // Library team id
  roster: Player[]; // the roster as played at this event (snapshot)
}

export interface ChecklistItem {
  id: string;
  text: string;
  done?: boolean;
  doneAt?: number;
  by?: string; // staff name
  due?: string; // optional YYYY-MM-DD, only shown, never enforced
  opens?: 'layouts' | 'teams' | 'schedule' | 'travel' | 'track' | 'notes';
}

export interface Trip {
  people: TripPerson[];
  days: { label: string; text: string }[];
  packing: { id: string; text: string; done?: boolean }[];
  costs: { id: string; label: string; amount?: number }[];
  splitPerPlayer?: boolean;
  hotel?: string;
  notes?: string;
  updatedAt: number;
}

export interface TripPerson {
  id: string;
  name: string;
  role: 'player' | 'staff';
  playerId?: string;
  flightIn?: string;
  flightOut?: string;
  booked?: boolean;
  room?: string;
  ride?: string;
}

export interface EventShortcuts {
  /** Where the app opens while this event is live. Ignored in setup and closed. */
  openTo: 'home' | 'event' | 'track-next' | 'walk3d' | 'schedule' | 'last';
  walkSpot?: { x: number; y: number; heading: number };
  /** Up to 4 pages pinned to the top bar while the event is current. */
  pins: Array<{ kind: 'breakout' | 'team' | 'walk3d' | 'schedule' | 'layout' | 'stats'; ref?: string; label: string }>;
  track: { watching: 'ours' | 'both' | 'opponent'; prefillLineup: boolean; bigButtons: boolean };
  field: { keepAwake: boolean; sunTheme?: ViewStyle; reviewLayers?: Partial<Record<MarkLayer, boolean>> };
  offline: { savedAt?: number; bytes?: number };
  quickNote: { target: 'team' | 'personal'; tagOpponent: boolean };
}
