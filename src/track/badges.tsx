import type { Player } from './types';

// Team badges and player pictures, shared by Build › Rosters and the team pages in Stats.

const HUES = [8, 210, 140, 30, 280, 350, 190, 50, 100, 240, 320, 170];
export const hueOf = (n: string) => HUES[[...n].reduce((a, c) => a + c.charCodeAt(0), 0) % HUES.length];
export const initials = (n: string) =>
  n
    .split(/\s+/)
    .filter((w) => /^[\p{L}\d]/u.test(w))
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || '?';
/** Same team name typed slightly differently ("NY  xtreme") still counts as one team. */
export const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

/** Logos that ship with the app (public/teams), used when no photo was picked. Uprising: fist main, skull alternate (Goldy, Dec 13). */
const BUILT_IN: Array<{ match: RegExp; main: string; alt?: string }> = [{ match: /\buprising\b/, main: 'uprising.webp', alt: 'uprising-alt.webp' }];
const logoUrl = (file: string) => import.meta.env.BASE_URL + 'teams/' + file;
const builtIn = (name: string) => BUILT_IN.find((b) => b.match.test(norm(name)));
export const builtInLogo = (name: string) => { const b = builtIn(name); return b && logoUrl(b.main); };
export const builtInAltLogo = (name: string) => { const b = builtIn(name); return b?.alt && logoUrl(b.alt); };

export function TeamBadge({ name, size = 40, photo }: { name: string; size?: number; photo?: string }) {
  if (photo) return <img className="ro-badge" src={photo} alt="" style={{ width: size, height: size, objectFit: 'cover' }} />;
  const logo = builtInLogo(name);
  if (logo) return <img className="ro-badge" src={logo} alt="" loading="lazy" decoding="async" width={size} height={size} style={{ width: size, height: size, objectFit: 'contain', background: '#fff' }} />;
  const h = hueOf(name || '?');
  return (
    <span
      className="ro-badge"
      style={{ width: size, height: size, fontSize: size * 0.36, background: `linear-gradient(145deg, hsl(${h} 55% 45%), hsl(${h} 55% 28%))` }}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}

export function Avatar({ p, size = 44 }: { p: Player; size?: number }) {
  if (p.photo) return <img className="ro-av" src={p.photo} alt="" style={{ width: size, height: size }} />;
  return (
    <span className="ro-av" style={{ width: size, height: size, fontSize: size * 0.38, background: `hsl(${hueOf(p.name || '?')} 35% 32%)` }}>
      {initials(p.name)}
    </span>
  );
}
