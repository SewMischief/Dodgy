// Section names in one place, so a rename is a one-line change (docs/restructure-plan.md, section 2).
// Sandbox is decided; Events, Library, and Archive may still be renamed.
export const NAMES = {
  events: 'Events',
  library: 'Library',
  sandbox: 'Fields',
  archive: 'Archive',
  build: 'Build',
  plan: 'Plan',
  review: 'Review',
  track: 'Scout',
  stats: 'Stats',
} as const;

/** A name as a matching key: lowercase, single spaces, trimmed ("NY  Xtreme " → "ny xtreme"). */
export const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

/** The year in a name or a date, if it has one. */
export const yearIn = (s?: string) => s?.match(/\b(19|20)\d\d\b/)?.[0];

/** Events are always told apart by year (Goldy): a name without one gets the first day's year, or this year's. */
export function nameWithYear(name: string, start?: string): string {
  const n = name.trim() || 'New event';
  return yearIn(n) ? n : `${n} ${yearIn(start) ?? new Date().getFullYear()}`;
}

/** Two events of one name whose first days are more than two weeks apart aren't the same one. */
export const farApart = (a?: string, b?: string) => !!a && !!b && Math.abs(Date.parse(a) - Date.parse(b)) > 14 * 86_400_000;

/** In a sentence: "Heat, Impact, and Dynasty". */
export const listText = (words: string[]) => (words.length < 3 ? words.join(' and ') : `${words.slice(0, -1).join(', ')}, and ${words.at(-1)}`);
