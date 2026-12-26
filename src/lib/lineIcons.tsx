import type { ReactNode } from 'react';

/** Line icons for the pages' own menu items and lists, drawn like the section icons (Goldy, Dec 26: no emoji in menus). */
const ic = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);

export const LINE_ICON = {
  plus: ic(<path d="M12 5v14M5 12h14" />),
  down: ic(<path d="M6 9l6 6 6-6" />),
  cross: ic(<path d="M6 6l12 12M18 6L6 18" />),
  list: ic(<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />),
  tiles: ic(<path d="M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z" />),
  paste: ic(<path d="M8 5H5v16h14V5h-3M8 3h8v4H8z" />),
  brackets: ic(<path d="M4 5h6v5H4zM4 14h6v5H4zM10 7.5h4v9h-4M14 12h6" />),
  trophy: ic(<path d="M8 4h8v6a4 4 0 0 1-8 0zM8 6H4.5c0 3 1.5 4.5 3.7 4.5M16 6h3.5c0 3-1.5 4.5-3.7 4.5M12 14v4M8.5 20.5h7M10 18h4" />),
  bricks: ic(<path d="M3 7h18v10H3zM3 12h18M12 7v5M8 12v5M16 12v5" />),
  import: ic(<path d="M12 4v11M7 10l5 5 5-5M5 20h14" />),
  camera: ic(
    <>
      <path d="M4 7h4l1.5-2.5h5L16 7h4v12H4z" />
      <circle cx="12" cy="13" r="3.5" />
    </>,
  ),
  share: ic(<path d="M12 15V4M7 9l5-5 5 5M5 14v6h14v-6" />),
  reset: ic(<path d="M4 5v5h5M4.6 10a8 8 0 1 1-.4 4" />),
  printer: ic(<path d="M7 9V3.5h10V9M7 17H4V9h16v8h-3M7 14h10v6.5H7z" />),
  copy: ic(<path d="M9 9h11v11H9zM5 15H4V4h11v1" />),
  lanes: ic(<path d="M4 19L19 5M14 5h5v5M4 19h.01M11 20h9" />),
  trash: ic(<path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13" />),
  target: ic(
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4" />
      <path d="M12 12h.01" />
    </>,
  ),
  sun: ic(
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
    </>,
  ),
};
