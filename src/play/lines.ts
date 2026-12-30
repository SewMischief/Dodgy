// The lines you draw to teach the game's players (Goldy, Dec 29): where they run, and where they shoot, from the start box
// or from any bunker, and how often. Each layout has its own. You draw them for your side, and both teams use them, each
// from its own end.

export type Spot = [number, number];
export interface Line {
  k: 'run' | 'shoot';
  /** The middle of the bunker it starts at. Left out for the start box. */
  from?: Spot;
  /** The middle of the bunker they run to, or the spot they shoot at. */
  to: Spot;
  /** 0 is sometimes, 1 is often, and 2 is most of the time. */
  often: 0 | 1 | 2;
  /** Why, or when, in your own words. The game doesn't use it. */
  note?: string;
}

const KEY = 'dodgy:fps:lines';
const all = (): Record<string, Line[]> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}') || {};
  } catch {
    return {};
  }
};
export const loadLines = (layout: string): Line[] => all()[layout] ?? [];
/** False if the device has no room for it. */
export function saveLines(layout: string, lines: Line[]): boolean {
  const o = all();
  if (lines.length) o[layout] = lines;
  else delete o[layout];
  try {
    localStorage.setItem(KEY, JSON.stringify(o));
    return true;
  } catch {
    return false;
  }
}

/** Two spots on the same bunker. A bunker that was nudged since still counts. */
export const same = (a?: Spot, b?: Spot) => (a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) < 2.5 : !a && !b);
const flip = (s: Spot): Spot => [150 - s[0], s[1]];
/** The lines as the other team runs them, from the other end. */
export const otherEnd = (lines: Line[]): Line[] => lines.map((l) => ({ ...l, ...(l.from && { from: flip(l.from) }), to: flip(l.to) }));

/** On the break, each line happens or not by itself: this much of the time. */
export const HAPPENS = [0.25, 0.55, 0.85];
export const onBreak = (lines: Line[], rnd = Math.random) => lines.filter((l) => !l.from && rnd() < HAPPENS[l.often]);

/** After the break, a player takes one line, or none and does their own thing. On its own, a line gets 25, 50, or 75% of the choices. */
const PULL = [1, 3, 9], OWN = 3;
export function choose(lines: Line[], rnd = Math.random): Line | null {
  let r = rnd() * lines.reduce((n, l) => n + PULL[l.often], OWN);
  for (const l of lines) if ((r -= PULL[l.often]) < 0) return l;
  return null;
}

/** What Send shares: plain text, so it can be pasted into a chat. */
export const asText = (name: string, lines: Line[]) => `Dodgy AI lines for ${name}\n${JSON.stringify(lines)}`;
