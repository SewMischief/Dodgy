/** Icons for the square buttons in the top-left corner of the home page. */

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

export function SyncIcon() {
  return (
    <svg viewBox="0 0 40 40" width="30" height="30" aria-hidden="true">
      <path {...S} d="M31 15.5A12 12 0 0 0 9.4 13" />
      <path {...S} d="M9 7v6.4h6.4" />
      <path {...S} d="M9 24.5A12 12 0 0 0 30.6 27" />
      <path {...S} d="M31 33v-6.4h-6.4" />
    </svg>
  );
}

export type RulebookLook = 'a' | 'b' | 'c' | 'd';

/** The rulebook icon. 'b' (book with the ref's flag) is the one in use; the others are the alternatives Goldy was shown. */
export function RulebookIcon({ look = 'b' }: { look?: RulebookLook }) {
  if (look === 'b') {
    // Closed book with the ref's yellow penalty flag as a bookmark.
    return (
      <svg viewBox="0 0 40 40" width="30" height="30" aria-hidden="true">
        <path d="M10 6h18a3 3 0 0 1 3 3v25H12.5A2.5 2.5 0 0 1 10 31.5Z" fill="var(--accent-2, #6c8cff)" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
        <path {...S} d="M10 31.5A2.5 2.5 0 0 1 12.5 29H31" />
        <path d="M24 3v14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <path d="M24 4h9l-2.5 3.5L33 11h-9Z" fill="#f2c14e" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        <path {...S} strokeWidth="2" d="M15 14h5M15 19h8" />
      </svg>
    );
  }
  if (look === 'c') {
    // Open book with a whistle in front.
    return (
      <svg viewBox="0 0 40 40" width="30" height="30" aria-hidden="true">
        <path {...S} d="M20 10c-4-3-9-3.5-15-2.5v21c6-1 11-.5 15 2.5 4-3 9-3.5 15-2.5v-21c-6-1-11-.5-15 2.5Z" />
        <path {...S} d="M20 10v21" />
        <circle cx="26" cy="27" r="6.5" fill="#f2c14e" stroke="currentColor" strokeWidth="2.2" />
        <path d="M30 22.5h6.5v4h-4" fill="#f2c14e" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
        <circle cx="26" cy="27" r="1.8" fill="currentColor" />
      </svg>
    );
  }
  if (look === 'd') {
    // Open book with a big check mark: "is this legal?"
    return (
      <svg viewBox="0 0 40 40" width="30" height="30" aria-hidden="true">
        <path {...S} d="M20 11c-4-3-9-3.5-15-2.5v21c6-1 11-.5 15 2.5 4-3 9-3.5 15-2.5v-21c-6-1-11-.5-15 2.5Z" />
        <path {...S} d="M20 11v21" />
        <path d="M11 19.5l3.5 3.5L22 14" fill="none" stroke="var(--ok, #3ccf7a)" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  // 'a': open book with a magnifying glass, "search the rules".
  return (
    <svg viewBox="0 0 40 40" width="30" height="30" aria-hidden="true">
      <path {...S} d="M20 10c-4-3-9-3.5-15-2.5v21c6-1 11-.5 15 2.5 4-3 9-3.5 15-2.5v-21c-6-1-11-.5-15 2.5Z" />
      <path {...S} d="M20 10v13" />
      <path {...S} strokeWidth="2" d="M9 14h6.5M9 18.5h6.5M24.5 14H31" />
      <circle cx="27.5" cy="25" r="5.5" fill="var(--panel-2, #1b2f40)" stroke="currentColor" strokeWidth="2.4" />
      <path {...S} strokeWidth="3" d="M31.5 29l4.5 4.5" />
    </svg>
  );
}
