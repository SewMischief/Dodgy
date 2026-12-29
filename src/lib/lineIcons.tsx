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
  picture: ic(<path d="M4 5h16v14H4zM4 16l4.5-4.5 3.5 3.5 3-3 5 5M14.5 9h.01" />),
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
  note: ic(<path d="M5 4h10l4 4v12H5zM8 12h8M8 16h6" />),
  eye: ic(
    <>
      <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </>,
  ),
  mic: ic(<path d="M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" />),
  calendar: ic(<path d="M4 6h16v14H4zM4 10.5h16M8 3.5V8M16 3.5V8" />),
  place: ic(
    <>
      <path d="M12 21s7-6.5 7-11.5a7 7 0 0 0-14 0C5 14.5 12 21 12 21z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </>,
  ),
  compass: ic(
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M15.5 8.5l-2 5-5 2 2-5z" />
    </>,
  ),
  scale: ic(<path d="M12 4v16M8 20h8M5 7h14M5 7l-2.5 6h5zM19 7l-2.5 6h5z" />),
  pin: ic(<path d="M9 3.5h6l-1 6 3 3.5H7l3-3.5zM12 13v7.5" />),
  tv: ic(<path d="M3 6h18v11H3zM8 20.5h8" />),
  lock: ic(<path d="M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4" />),
  edit: ic(<path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" />),
  film: ic(<path d="M4 5h16v14H4zM8.5 5v14M15.5 5v14M4 9.5h4.5M4 14.5h4.5M15.5 9.5H20M15.5 14.5H20" />),
  warn: ic(<path d="M12 4l9 16H3zM12 10v4.5M12 17.5h.01" />),
  check: ic(<path d="M5 12.5l4.5 4.5L19 7.5" />),
  star: ic(<path d="M12 4l2.5 5.2 5.7.8-4.1 4 1 5.6-5.1-2.7-5.1 2.7 1-5.6-4.1-4 5.7-.8z" />),
  starOn: ic(<path fill="currentColor" d="M12 4l2.5 5.2 5.7.8-4.1 4 1 5.6-5.1-2.7-5.1 2.7 1-5.6-4.1-4 5.7-.8z" />),
  play: ic(<path fill="currentColor" d="M8 5.5v13l10.5-6.5z" />),
  prev: ic(<path fill="currentColor" d="M16 5.5v13L5.5 12z" />),
  triUp: ic(<path fill="currentColor" d="M5.5 16h13L12 7z" />),
  triDown: ic(<path fill="currentColor" d="M5.5 8h13L12 17z" />),
  pause: ic(<path strokeWidth={4} d="M8.5 6v12M15.5 6v12" />),
  dot: ic(<circle fill="currentColor" cx="12" cy="12" r="5" />),
  dots: ic(<path strokeWidth={3} d="M5 12h.01M12 12h.01M19 12h.01" />),
  search: ic(<path d="M4.5 10.5a6 6 0 1 0 12 0 6 6 0 1 0-12 0M15 15l5 5" />),
  flip: ic(<path d="M4 8.5h15M15 4.5l4 4-4 4M20 15.5H5M9 11.5l-4 4 4 4" />),
  turn: ic(<path d="M20 5v5h-5M19.4 10a8 8 0 1 0 .4 4" />),
  up: ic(<path d="M6 15l6-6 6 6" />),
  left: ic(<path d="M15 6l-6 6 6 6" />),
  right: ic(<path d="M9 6l6 6-6 6" />),
  goLeft: ic(<path d="M20 12H5M11 6l-6 6 6 6" />),
  goRight: ic(<path d="M4 12h15M13 6l6 6-6 6" />),
  goUp: ic(<path d="M12 20V5M6 11l6-6 6 6" />),
  goDown: ic(<path d="M12 4v15M6 13l6 6 6-6" />),
  menu: ic(<path d="M4 7h16M4 12h16M4 17h16" />),
  qr: ic(<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.5v2.5H14zM20 14v6h-6" />),
};

export type LineIcon = keyof typeof LINE_ICON;
/** A line icon in a line of text, as tall as the words. */
export const Ic = ({ n }: { n: LineIcon }) => <span className="li-ic">{LINE_ICON[n]}</span>;
