// Who played a point, put together from several scouts' copies.
// - "I don't know" is never a vote: a scout who named a player fills it in. So one scout per team makes one whole game.
// - When the scouts named more players than fit on the field, someone is wrong. More than half wins. Else only the ones
//   everybody agrees on are named, until someone picks.
// - What was logged for someone who isn't in the final five goes to the player it has to be about. When that could be
//   more than one, it's left out and counted, never guessed.
// Pure, so it's tested on its own.
import { OPEN } from './blend.ts';
import { MAX_ON_FIELD, isUnknown, namedIn } from './unknown.ts';

export interface FiveCopy {
  id: string;
  /** Who this scout had on the field, blanks and all. */
  ids: string[];
  /** Short because of a penalty. */
  short?: number;
  /** Where each player broke to, for those they logged. */
  at: Map<string, { x: number; y: number }>;
  /** Everyone they logged something for. */
  did: Set<string>;
}
export interface Five {
  ids: string[];
  /** For each copy: who each of its players really is. Null = nobody can say. Anyone missing is themselves. */
  who: Map<string, Map<string, string | null>>;
  /** Who played is in doubt: each version, with only the players that differ. */
  split?: { options: Array<{ copies: string[]; players: string[] }>; pick?: string };
}

const within = (a: string[], b: string[]) => a.every((x) => b.includes(x));

/** `same` = two spots are the same place. `pick` = the copy someone said is right. */
export function mixFive(copies: FiveCopy[], same: (a: { x: number; y: number }, b: { x: number; y: number }) => boolean, pick?: string): Five {
  const names = copies.map((c) => ({ id: c.id, named: namedIn(c.ids) })).filter((c) => c.named.length);
  const filled = copies.filter((c) => c.ids.length);
  const size = Math.max(0, ...filled.map((c) => c.ids.length));
  // All the same size: that's how many there were. Else someone stopped early, and there's room for a full team.
  const room = filled.every((c) => c.ids.length === size) ? size : Math.max(size, MAX_ON_FIELD - Math.min(MAX_ON_FIELD, ...filled.map((c) => c.short ?? 0)));
  let final = [...new Set(names.flatMap((c) => c.named))];
  let split: Five['split'];
  if (final.length > room) {
    // Someone who named fewer sides with a version that has all of theirs. With two such versions, they say nothing.
    const versions = names.filter((c, i) => !names.some((o, k) => within(c.named, o.named) && (o.named.length > c.named.length || k < i)));
    const sides = versions.map((v) => ({ named: v.named, copies: names.filter((c) => versions.filter((o) => within(c.named, o.named)).length === 1 && within(c.named, v.named)).map((c) => c.id) })).sort((a, b) => b.copies.length - a.copies.length);
    const all = sides[0].named.filter((x) => sides.every((s) => s.named.includes(x)));
    const most = sides[0].copies.length * 2 > sides.reduce((n, s) => n + s.copies.length, 0) ? sides[0] : undefined;
    const picked = most ?? sides.find((s) => pick && s.copies.includes(pick));
    if (!most) split = { options: sides.map((s) => ({ copies: s.copies, players: s.named.filter((x) => !all.includes(x)) })), ...((picked || pick === OPEN) && { pick }) };
    final = picked?.named ?? all;
  }
  const ids = [...final, ...Array.from({ length: Math.max(0, size - final.length) }, (_, i) => `?${i + 1}`)];

  // Where each of the final five was seen to break, and which blanks already stand for someone.
  const seen = new Map<string, Array<{ x: number; y: number }>>();
  const taken = new Set<string>();
  const saw = (player: string, at: { x: number; y: number } | undefined) => at && seen.set(player, [...(seen.get(player) ?? []), at]);
  for (const c of copies) for (const x of namedIn(c.ids)) if (final.includes(x)) saw(x, c.at.get(x));
  const who: Five['who'] = new Map();
  for (const c of copies) {
    const mine = new Map<string, string | null>();
    let lost = c.ids.filter((x) => isUnknown(x) || !final.includes(x));
    let free = ids.filter((x) => isUnknown(x) || !c.ids.includes(x));
    const put = (x: string, to: string) => {
      mine.set(x, to);
      lost = lost.filter((q) => q !== x);
      free = free.filter((q) => q !== to);
      if (isUnknown(to)) taken.add(to);
      saw(to, c.at.get(x));
    };
    const there = (f: string, at: { x: number; y: number }) => !!seen.get(f)?.some((s) => same(s, at));
    // Broke to the same place, and everyone else it could be was seen somewhere else.
    for (const x of [...lost]) {
      const at = c.at.get(x);
      if (!at || lost.some((q) => q !== x && c.at.has(q) && same(c.at.get(q)!, at))) continue;
      const fits = free.filter((f) => there(f, at));
      if (fits.length === 1 && free.every((f) => f === fits[0] || seen.has(f))) put(x, fits[0]);
    }
    // One left over on each side: it's them.
    if (lost.length === 1 && free.length === 1 && c.ids.length === ids.length) put(lost[0], free[0]);
    // Nobody else has said anything about these blanks, and nobody with a name could be them.
    if (free.every(isUnknown)) {
      const open = free.filter((f) => !taken.has(f));
      if (open.length === free.length) lost.filter((x) => c.did.has(x)).forEach((x, i) => open[i] && put(x, open[i]));
    }
    for (const x of lost) mine.set(x, null);
    who.set(c.id, mine);
  }
  return { ids, who, split };
}
