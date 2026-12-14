// The Library: what stays the same from event to event (docs/restructure-plan.md, Phase 3).
import type { Player } from '../track/types';

export interface LibraryTeam {
  id: string;
  /** Normalized name, the same key team pages use (src/track/badges.ts norm), so notes and pages line up. */
  key: string;
  name: string;
  /** Seattle Uprising. */
  ours?: boolean;
  /** 'Pro X-Ball' (the default when missing), 'Semi-Pro X-Ball', or 'WNXL Pro X-Ball', as PBLeagues names them. */
  division?: string;
  /** Its PBLeagues number: a searchable label only. The Dodgy ID (id) never changes (Plan B step 5). */
  pbl?: string;
  players: Player[];
  /** People from older rosters, kept so their notes and stats still line up (Plan B step 4). */
  former?: Player[];
  home?: string;
  coaches?: string[];
  staff?: string[];
  updatedAt: number;
}

export interface EventTemplate {
  id: string;
  name: string; // "NXL Pro event"
  checklist: string[];
  packing: string[];
}
