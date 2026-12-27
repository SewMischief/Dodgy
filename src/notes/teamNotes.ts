// Quick notes on a team or a player live in the team's own file, with the notes written on its page.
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
