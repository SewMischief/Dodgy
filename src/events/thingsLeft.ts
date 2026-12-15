// Prep's "things left" card (Plan B step 6): worked out from the event's real data, never from dates, and never
// a reminder. Each item says where to fix it. The event's own to-do list stays separate.
import type { Tournament } from '../track/types';

export type Fix = 'add-layout' | 'build' | 'plan' | 'rosters' | 'schedule';

export interface Left {
  id: string;
  text: string;
  detail?: string;
  fix: Fix;
}

export interface PrepInput {
  /** The event's main layout, or none yet. */
  main?: { bunkers: number; breakouts: number };
  tour?: Tournament;
}

const list = (names: string[]) => (names.length > 3 ? `${names.slice(0, 3).join(', ')}, and ${names.length - 3} more` : names.length === 3 ? `${names[0]}, ${names[1]}, and ${names[2]}` : names.join(' and '));

export function thingsLeft({ main, tour }: PrepInput): Left[] {
  const out: Left[] = [];
  if (!main) out.push({ id: 'layout', text: 'Add the layout', fix: 'add-layout' });
  else if (!main.bunkers) out.push({ id: 'bunkers', text: 'Put the bunkers on the layout', fix: 'build' });
  else if (!main.breakouts) out.push({ id: 'breakouts', text: 'Draw our breakouts', detail: 'Plan › Breakouts on the main layout', fix: 'plan' });
  const teams = tour?.teams ?? [];
  const ours = teams.find((t) => t.ours);
  if (!teams.length) out.push({ id: 'teams', text: 'Add the teams', fix: 'rosters' });
  else {
    if (!ours) out.push({ id: 'ours', text: 'Add our team', fix: 'rosters' });
    else if (!ours.players.length) out.push({ id: 'our-roster', text: 'Set our roster', fix: 'rosters' });
    const empty = teams.filter((t) => !t.ours && !t.players.length).map((t) => t.name);
    if (empty.length) out.push({ id: 'rosters', text: empty.length === 1 ? '1 roster is empty' : `${empty.length} rosters are empty`, detail: list(empty), fix: 'rosters' });
  }
  if (!tour?.games?.length) out.push({ id: 'schedule', text: 'Add the schedule', fix: 'schedule' });
  return out;
}
