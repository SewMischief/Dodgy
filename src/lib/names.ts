// Section names in one place, so a rename is a one-line change (docs/restructure-plan.md, section 2).
// Sandbox is decided; Events, Library, and Archive may still be renamed.
export const NAMES = {
  events: 'Events',
  library: 'Library',
  sandbox: 'The Field',
  archive: 'Archive',
  build: 'Build',
  plan: 'Plan',
  review: 'Review',
  track: 'Track',
  stats: 'Stats',
} as const;

/** A name as a matching key: lowercase, single spaces, trimmed ("NY  Xtreme " → "ny xtreme"). */
export const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
