import type { ReactNode } from 'react';

/**
 * The section icons (Goldy's picks, Dec 23): Field = a Dorito and a can in 3D, Plan = dotted breakout arrows from
 * the start, Scout = an eye, Review = a screen with a play button. Home, Library, Rules, and Profile = Goldy's pick Sec-I (house with a chimney, layers, checklist, person).
 * Used on Home, in the Dodgy menu, and Fields' Plan mode.
 */
const ic = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);

export const SECTION_ICON = {
  field: ic(
    <>
      <path d="M6.9 7.6c.6-1 2-1 2.6 0l4.6 10.6c.3.7-.2 1.3-.9 1.3H3.2c-.7 0-1.2-.6-.9-1.3z" />
      <path d="M9.4 7.8l2.6 4.2" opacity={0.5} />
      <ellipse cx="18.4" cy="9.2" rx="2.9" ry="1.1" />
      <path d="M15.5 9.2v9.1c0 .7 1.3 1.2 2.9 1.2s2.9-.5 2.9-1.2V9.2" />
    </>,
  ),
  plan: ic(
    <>
      <rect x="2" y="4" width="20" height="16" rx="1.5" />
      <circle cx="4.9" cy="12" r="1.2" fill="currentColor" />
      <path d="M7 11L14.2 7.4M7 13l7.2 3.6" strokeDasharray="0.1 2.4" strokeWidth={2.1} />
      <path d="M12.4 6.6l3 .3-1.2 2.8M12.4 17.4l3-.3-1.2-2.8" />
    </>,
  ),
  scout: ic(
    <>
      <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </>,
  ),
  review: ic(
    <>
      <rect x="3" y="4" width="18" height="13" rx="1.5" />
      <path d="M10 8v5l4.5-2.5z" />
      <path d="M8 21h8M12 17v4" />
    </>,
  ),
  team: ic(
    <>
      <circle cx="12" cy="8.5" r="3.2" />
      <path d="M6 20v-1.5a4.5 4.5 0 0 1 4.5-4.5h3a4.5 4.5 0 0 1 4.5 4.5V20" />
      <path d="M5.6 11.2a2.4 2.4 0 1 1 .9-4.6M2 17.5a3.6 3.6 0 0 1 3-3.4M18.4 11.2a2.4 2.4 0 1 0-.9-4.6M22 17.5a3.6 3.6 0 0 0-3-3.4" />
    </>,
  ),
  home: ic(
    <>
      <path d="M3 11l9-7 9 7" />
      <path d="M5 9.5V20h14V9.5M16 6.5V3.5h2.5v5M10 20v-5h4v5" />
    </>,
  ),
  library: ic(<path d="M12 3l9 4.5-9 4.5-9-4.5zM3 12l9 4.5 9-4.5M3 16.5L12 21l9-4.5" />),
  rules: ic(<path d="M10 6h10M10 12h10M10 18h10M3.5 6l1.5 1.5 2.5-3M3.5 12l1.5 1.5 2.5-3M3.5 18l1.5 1.5 2.5-3" />),
  profile: ic(
    <>
      <circle cx="12" cy="7.5" r="4" />
      <path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" />
    </>,
  ),
};
