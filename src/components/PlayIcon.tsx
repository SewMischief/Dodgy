import { useId } from 'react';

/** Game controller icons for Play, drawn in the same line style as the other icons. Goldy picks one; PLAY_ICON is the one in use. */
export type PlayIconStyle = 'pad' | 'solid' | 'retro' | 'arcade';
export const PLAY_ICON: PlayIconStyle = 'solid';

const BODY = 'M7 6.5h10a5 5 0 0 1 4.9 4.1l1 5.4a2.7 2.7 0 0 1-4.7 2.2L15.8 15.8H8.2l-2.4 2.4a2.7 2.7 0 0 1-4.7-2.2l1-5.4A5 5 0 0 1 7 6.5z';

export default function PlayIcon({ style = PLAY_ICON, size = 20 }: { style?: PlayIconStyle; size?: number }) {
  const mask = 'play-icon-' + useId().replace(/:/g, '');
  const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <svg className="play-icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      {style === 'pad' && (
        <>
          <path d={BODY} {...line} />
          <path d="M7 10v4M5 12h4" {...line} />
          <circle cx="15.6" cy="10.6" r="1.25" fill="currentColor" />
          <circle cx="18.2" cy="13.2" r="1.25" fill="currentColor" />
        </>
      )}
      {style === 'solid' && (
        <>
          <mask id={mask}>
            <path d={BODY} fill="#fff" />
            <path d="M7 10v4M5 12h4" stroke="#000" strokeWidth="2" strokeLinecap="round" />
            <circle cx="15.6" cy="10.6" r="1.3" fill="#000" />
            <circle cx="18.2" cy="13.2" r="1.3" fill="#000" />
          </mask>
          <rect width="24" height="24" fill="currentColor" mask={`url(#${mask})`} />
        </>
      )}
      {style === 'retro' && (
        <>
          <rect x="1.5" y="7" width="21" height="10.5" rx="2.5" {...line} />
          <path d="M6.5 10v5M4 12.5h5" {...line} />
          <path d="M11 14.5h2" {...line} />
          <circle cx="16" cy="13.3" r="1.3" fill="currentColor" />
          <circle cx="19" cy="11.3" r="1.3" fill="currentColor" />
        </>
      )}
      {style === 'arcade' && (
        <>
          <path d="M3 16.5h18v3.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" {...line} />
          <path d="M9.5 16.5V9.5" {...line} />
          <circle cx="9.5" cy="6.5" r="3" fill="currentColor" />
          <path d="M15 16.5v-1.2a1.8 1.8 0 0 1 3.6 0v1.2" {...line} />
        </>
      )}
    </svg>
  );
}
