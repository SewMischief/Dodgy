/**
 * The team's default layout (Goldy, Dec 22): built into Dodgy, so every device follows it once it updates, with no Sync.
 * A device's own pick still wins. It has to be a layout that comes with Dodgy, since those have the same id everywhere.
 * World Cup 2026 is Goldy's pick (Dec 22). null = none: follow the active tournament.
 */
export const TEAM_DEFAULT: string | null = 'worldcup-2026';
/** What its event is called. The team leads with that one until someone picks another tournament (events/teamTournament.ts). */
export const TEAM_DEFAULT_EVENT = 'World Cup 2026';
