// Feature 2: live player tracking. All positions are field feet, same as the layout editor
// (x along the 150 ft length, 0 = left back line; y across the 120 ft width).

import type { Split } from './iconShape';
import type { Mark, Shot, Way } from './runs';
import type { StartBoxes } from '../lib/startBoxes';

export type Side = 'left' | 'right';
export type TeamKey = 'A' | 'B';
/** 0 = breakout, 1 = mid game, 2 = close-out. */
export type Phase = 0 | 1 | 2;
export const PHASES = ['Breakout', 'Mid game', 'Close-out'] as const;

export const POSITIONS = ['Snake', 'Dorito', 'Center', 'Back', 'Attacker'] as const;

export interface Player {
  id: string;
  /** Their permanent Dodgy ID, the same in every tournament (Plan B step 4). Missing when not linked yet. */
  pid?: string;
  /** The first 5 digits of their PBLeagues number, a searchable label (Plan B step 5). The last 4 are never kept. */
  pbl?: string;
  number: string;
  name: string;
  /** Short name under the 2D icon. Unset = the nickname, else the last name. */
  display?: string;
  /** Set up in Build › Rosters (all optional, older files don't have them). */
  position?: string;
  notes?: string;
  /** Small photo (data URL), picked from the iPad's camera or Photos. */
  photo?: string;
  /** Taken off this roster since: named where they played, and offered nowhere. Only on screen (putBack in takenOff.ts). */
  off?: true;
}

export interface Team {
  id: string;
  name: string;
  /** Its permanent Dodgy ID: the Library team's id (Plan B step 4). Missing on teams not linked yet. */
  lib?: string;
  /** Our own team (Seattle Uprising). */
  ours?: boolean;
  players: Player[];
  home?: string;
  coaches?: string[];
  staff?: string[];
}

/** A group of teams: a prelim bracket (A, B, C…) or a Sunday playoff round. */
export interface Bracket {
  id: string;
  name: string;
  kind: 'prelim' | 'sunday';
  teamIds: string[];
}

export interface StaffMember {
  id: string;
  name: string;
}

/** One played game's score, for the scores list on each team. */
export interface Game {
  /** Prelim bracket name ("Bracket A") or Sunday round ("Quarterfinals"). */
  round: string;
  /** Team ids. */
  a: string;
  b: string;
  sa: number;
  sb: number;
  /** Schedule details from PBLeagues (Build › Schedule). */
  day?: string;
  time?: string;
  field?: string;
  /** Not played yet: no score (sa and sb are 0 and don't count). */
  upcoming?: boolean;
}

/** One scout's whole log, put right for the combined game. */
export interface LogFix {
  /** Left out. */
  off?: boolean;
  /** Bunkers this scout has the other way round. */
  swap?: Array<[string, string]>;
  /** Bunkers that looked mixed up, and aren't: "a|b". */
  keep?: string[];
}

/** Games that have a final score. */
export const playedGames = (games?: Game[]): Game[] => (games ?? []).filter((g) => !g.upcoming);

/** What one file of an event said when it was sent: its place, dates, each player's number and name by id, and its games (gamesSaid). */
export interface Said {
  at: number;
  place?: string;
  dates?: string;
  players: Record<string, [string, string]>;
  games: string[];
}

/** One division at one tournament: its layout and the rosters typed in for it. */
export interface Tournament {
  id: string;
  name: string;
  /** Groups the divisions of one event together (e.g. World Cup 2026). Unset = the name. */
  event?: string;
  /** Final scores, when they're known. */
  games?: Game[];
  layoutId?: string;
  /** e.g. Pro X-Ball. */
  division?: string;
  teams: Team[];
  brackets?: Bracket[];
  /** When its games were last planned another way (not when a score came in), on whichever device that was. See mixSchedules.ts. */
  scheduleAt?: number;
  /** What the last file of this whole event from each device said: what differs now was changed since. See events/fromFile.ts. */
  got?: Record<string, Said>;
  /** Every team, player, and game this device ever sent or got in such a file: one it no longer has was taken off here, so it doesn't come back. */
  had?: string[];
  /** Teams and players taken off since, that a scouted game may still name: only who they were. See takenOff.ts. */
  past?: Team[];
  /** Deleted, and kept only for those names. loadTournaments leaves it out. */
  gone?: true;
  createdAt: number;
  updatedAt: number;
}

export type EventKind = 'move' | 'aim' | 'out' | 'penalty' | 'note' | 'cover';
/** Small things worth counting, said by voice: see FACT_INFO in voiceWords.ts. */
export type Fact = 'top' | 'soup' | 'ref' | 'wire' | 'highway';
export type PenaltyLevel = 'minor' | 'major' | 'gross';
export const PENALTY_LABEL: Record<PenaltyLevel, string> = { minor: 'Minor', major: 'Major', gross: 'Gross major' };
export const PENALTY_PULLED: Record<PenaltyLevel, number> = { minor: 1, major: 2, gross: 3 };

export const OUT_CAUSES = ['Shot', 'Pulled on penalty', 'Out of bounds', 'Wiping', 'Did not touch start', 'Other'] as const;

export interface TrackEvent {
  id: string;
  phase: Phase;
  beat: number;
  kind: EventKind;
  team: TeamKey;
  player: string;
  /** move: where they ended up. out/penalty: where they were. aim: where they were aiming from. */
  x: number;
  y: number;
  /** move: the route they took, when traced (flat x,y list, ending at x,y). */
  path?: number[];
  /** move: moved while shooting (two-finger drag). */
  shooting?: boolean;
  /** cover: how they split between two lanes until they move (unset = one way). */
  split?: Split;
  /** aim: where the line points. */
  tx?: number;
  ty?: number;
  /**
   * aim: a shot, and which part of the run it was fired on (see Shot in runs.ts). In points
   * with `steps` it has no target: `way` says which way they shot, as they face up the field. */
  shot?: { a: number; b: number; still?: boolean; way?: Way };
  /** When it was tapped: ms since the point began. Only in points with `steps`, and only when that's really known. */
  t?: number;
  /** out: where it happened isn't known (logged from commentary, or hit on a run). Still counted in stats, left off heat maps. */
  spotUnknown?: boolean;
  /** out: who shot them, if anyone was credited. */
  by?: { team: TeamKey; player: string };
  cause?: string;
  level?: PenaltyLevel;
  /** penalty: teammates pulled with the player. */
  pulled?: string[];
  text?: string;
  /** note: one of the things worth counting. `text` says it too, so an older Dodgy still shows it. `spotUnknown` = where isn't known. */
  fact?: Fact;
  /** Which staff member logged it. */
  staff?: string;
  /** Came from a saved breakout. */
  fromBreakout?: string;
}

export type PointWinner = TeamKey | 'none';
export const POINT_CAUSES = ['Buzzer', 'Concede', 'Penalty', 'Time'] as const;

export interface Point {
  id: string;
  /** Which side team A starts on this point. */
  sideA: Side;
  lineupA: string[];
  lineupB: string[];
  /** Players short because of a penalty from the last point. */
  shortA?: number;
  shortB?: number;
  breakoutA?: string;
  breakoutB?: string;
  events: TrackEvent[];
  winner?: PointWinner;
  cause?: string;
  /**
   * Each player's own steps (Goldy, Dec 27), keyed "A:player": when each one was Set, in ms since the point began,
   * or null when the time isn't known. The first is the breakout, which everyone runs at once, so it's always null.
   * With this set, there are no team moments: an action's `beat` is that player's own step, and says nothing about
   * when it was next to anyone else's. See ownSteps.ts. Unset = a point tracked before v3.89.
   */
  steps?: Record<string, Array<number | null>>;
  /** Scouted from video, which can be paused and rewound, so no times are saved. */
  film?: boolean;
  /** The game clock was stopped or moved during this point, so how long things lasted isn't known. */
  cut?: boolean;
  /** Where the game clock was stopped, while nothing has been scouted since: the point's end, if the result is next. */
  stopped?: number;
  /** Whose copy each player's steps came from, when several scouts' copies are combined. */
  from?: Record<string, string>;
  /** Combined copies only: what the scouts disagree about for a player, keyed the same way, until someone picks. */
  open?: Record<string, { spot?: true; out?: true }>;
  /** Combined copies only: the scouts disagree about who won, so nobody has it until someone picks. */
  tied?: true;
  /** The layout's start boxes, when they aren't at the ends (startBoxes.ts). Kept here so replays and stats put everyone where they began. */
  startBoxes?: StartBoxes;
  /** Highest beat used in each phase (so empty beats are kept). */
  beats: [number, number, number];
  started?: boolean;
  done?: boolean;
  /**
   * The time of day (ms since 1970) Start was tapped, and the point ended, on this scout's own device. Live only. It
   * tells which points in two scouts' copies are the same one, and nothing else: how long things lasted is `clock`'s.
   */
  began?: number;
  ended?: number;
  /** Where this point starts in the game's video, in seconds (Plan B step 3, optional). */
  stream?: number;
  /** The score [team A, team B] when this point started, as on the scoreboard. Unset = counted from earlier points. */
  start?: [number, number];
  /** Where this point ends in the game's video, in seconds (E3: with stream, the point's true length). */
  streamEnd?: number;
  /**
   * Who was fully watched, and when (E3, Goldy Dec 15: no false data). Only watched stretches feed percents;
   * anything else is "not seen", never "didn't do it".
   */
  watch?: WatchSpan[];
  /**
   * The game clock (ms) when each beat began, keyed "phase:beat", plus "end" when the point ended. Stamped only
   * while the game clock is running; a beat with no stamp is simply not timed.
   */
  clock?: Record<string, number>;
}

/** A stretch of a point someone fully watched. No team = everyone on the field. From/until are beat order numbers (phase * 1000 + beat), or ms since the point began in a point with `steps`; until is the first beat not watched. */
export interface WatchSpan {
  team?: TeamKey;
  player?: string;
  from: number;
  until?: number;
}

export interface Match {
  id: string;
  /** Same for every staff member's copy of the same match, so their logs can be combined. */
  key: string;
  tournamentId: string;
  layoutId?: string;
  /** Team ids from the tournament roster. */
  teamA: string;
  teamB: string;
  /** Pit side of team A; first point starts there (rule 9.3.11). */
  pitA: Side;
  points: Point[];
  timeoutsA: number;
  timeoutsB: number;
  /** Who logged this copy, and which team they were assigned to watch. */
  staff?: string;
  staffName?: string;
  watching?: TeamKey | 'both';
  label?: string;
  createdAt: number;
  /** Only the day in createdAt is known (built-in broadcast matches), so no screen shows a time. */
  dayOnly?: boolean;
  updatedAt: number;
  /** Last time this copy was shared to the other staff. */
  sharedAt?: number;
  /** Imported from another staff member's device. */
  imported?: boolean;
  /** What was picked where scouts disagreed: conflict id -> the copy that's right (or two, or nobody: see blend.ts). */
  picks?: Record<string, string>;
  /** How whole copies are read in the combined game, by copy id. The copies themselves never change. */
  fixes?: Record<string, LogFix>;
  /** Whether another log, by its id, is of this same game, for logs whose game has another name. The newest word wins. */
  same?: Record<string, { yes: boolean; at: number }>;
  /** When Game over was tapped (Plan B step 2). Undo game over clears it. */
  endedAt?: number;
  /** The game's video link (YouTube or any link), so Review can open it at a point's stream time. */
  video?: string;
  /** How this game is being scouted: from video, or live. Unset = not asked yet. */
  film?: boolean;
  /** The big game clock at the top of Track: ms counted so far, and when it last started running (unset = paused). */
  gameClock?: { acc: number; at?: number };
}

/** What one player does in one moment (`beat`) of a breakout. */
export interface BreakoutStep {
  beat: number;
  /** Where they end up. */
  x: number;
  y: number;
  /** The drawn route [x, y, ...], first point first. Unset = straight there. */
  path?: number[];
  /** Their shots. Once a step has these, `fire`, `burst`, and their target are gone from it. */
  shots?: Shot[];
  /** Where Play's bots slide, dive, crawl, and run again. Unset = they run it all. */
  marks?: Mark[];
  /** An aim line. Without `fire` or `burst` it can mean only looking, so it never becomes a shot. */
  tx?: number;
  ty?: number;
  shooting?: boolean;
  /** Before v3.87: shoots at tx,ty once there. */
  fire?: boolean;
  /** Before v3.87: which stretches of the run they shoot on: from, to, from, to… as parts of it (0 to 1). */
  burst?: number[];
}

/** A saved breakout for our own team: a set of beats for five slots, drawn for the left side. */
export interface Breakout {
  id: string;
  layoutId: string;
  name: string;
  /** Whose breakout this is (team name). Unset = Seattle Uprising (Goldy, Dec 11). */
  team?: string;
  /** Up to 5 slots; each slot is a list of moves (beat order) and optional aim. */
  slots: Array<{ label: string; steps: BreakoutStep[] }>;
  /**
   * Each player goes on to their next step as soon as they finish one. Unset = everyone waits for each moment, as in
   * every breakout made before v3.87.
   */
  own?: boolean;
  /** Whether Play's bots take turns with this one. Unset = they do if it's ours. */
  ai?: boolean;
  updatedAt: number;
}

export interface TrackPrefs {
  staff: StaffMember[];
  me?: string;
  highContrast?: boolean;
  /** Hide the name pills under the 2D player icons. */
  hideNames?: boolean;
  /** Hide the bunker names on Scout's field. */
  hideBunkerNames?: boolean;
}
