import type { Player } from './types';
import { teamLogo } from './teamLogos';
import './rosters.css';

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

const logoUrl = (file: string) => import.meta.env.BASE_URL + 'teams/' + file;
/** Uprising's second logo, the skull (Goldy, Dec 13). */
export const builtInAltLogo = (name: string) => (teamLogo(name)?.file === 'uprising.webp' ? logoUrl('uprising-alt.webp') : undefined);

/** A team's own logo, or nothing when the app has none for it. */
export function TeamLogo({ name, size }: { name: string; size: number }) {
  const logo = teamLogo(name);
  return logo ? <img className="ro-badge" src={logoUrl(logo.file)} alt="" loading="lazy" decoding="async" width={size} height={size} style={{ width: size, height: size, objectFit: 'contain', background: logo.bg }} /> : null;
}

export function TeamBadge({ name, size = 40, photo }: { name: string; size?: number; photo?: string }) {
  if (photo) return <img className="ro-badge" src={photo} alt="" style={{ width: size, height: size, objectFit: 'cover' }} />;
  if (teamLogo(name)) return <TeamLogo name={name} size={size} />;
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
