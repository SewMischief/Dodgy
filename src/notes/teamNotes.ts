// Quick notes on a team or a player live in the team's own file, with the notes written on its page.
import { norm } from '../lib/names.ts';
import type { LayoutNote } from '../lib/types';
import type { TeamFile, TeamNote } from '../track/teams';

/** A team's file with a quick note added or changed, on the team or on one player. One with no words is taken out. */
export function fileWithNote(f: TeamFile, player: string | undefined, n: LayoutNote): TeamFile {
  const list = (player ? f.players?.[player]?.notes : f.notes) ?? [];
  const old = list.find((x) => x.id === n.id);
  const next = !n.text.trim() ? list.filter((x) => x.id !== n.id) : old ? list.map((x) => (x === old ? { ...x, text: n.text } : x)) : [{ id: n.id, text: n.text, at: n.at, mine: true }, ...list];
  return player ? { ...f, players: { ...f.players, [player]: { notes: next } } } : { ...f, notes: next };
}

/** Team and player notes as the quick notes list shows them. */
export const asQuick = (list: TeamNote[]): LayoutNote[] => list.map((n) => ({ id: n.id, text: n.text, at: n.at }));

interface Listed { name: string; seen: Array<{ tour: { name: string; event?: string; createdAt: number } }> }
/** A tournament's year, from its name: old ones are often added after new ones. */
const yearOf = ({ name, event, createdAt }: Listed['seen'][number]['tour']) => Number(`${name} ${event ?? ''}`.match(/\b20\d\d\b/)?.[0] ?? new Date(createdAt).getFullYear());

/** The last year a team played. */
export const lastYear = (t: Listed) => Math.max(...t.seen.map((s) => yearOf(s.tour)));

/** Teams as they are now: when an old tournament has its own copy of a team, only the newest year's is kept.
 * Newest first: an old team can have another name (Moscow Red Legion, now Red Legion). */
export function teamsNow<T extends Listed>(dir: T[]): T[] {
  const newest = new Map<string, number>();
  for (const t of dir) newest.set(norm(t.name), Math.max(lastYear(t), newest.get(norm(t.name)) ?? 0));
  return dir.filter((t) => lastYear(t) === newest.get(norm(t.name))).sort((a, b) => lastYear(b) - lastYear(a));
}
