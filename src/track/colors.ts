// Team colors for the 2D player icons, picked on each team's page.
import type { TeamKey } from './types';

export interface TeamColors {
  primary?: string;
  secondary?: string;
  /** Used for the arrow and shooting marks on the icon when it stands out on the primary color. */
  accent?: string;
}

/**
 * Starting colors for teams Goldy named (Dec 12 2026). A team's page can change them. Checkerboard and
 * pinstripe looks are left out: they don't read at icon size.
 */
export const DEFAULT_TEAM_COLORS: Record<string, TeamColors> = {
  'seattle uprising': { primary: '#1a1a1a', secondary: '#b8bcc2', accent: '#ffffff' },
  'edmonton impact': { primary: '#6b4226', secondary: '#e9dcc0' },
  'san diego dynasty': { primary: '#2463c9' },
  'tampa bay damage': { primary: '#1a3f86' },
  'red legion': { primary: '#c8102e', secondary: '#1f3f8f', accent: '#ffffff' },
  'los angeles ironmen': { primary: '#c8102e', secondary: '#1a1a1a' },
  'royal city seadogs': { primary: '#6ec6f0', secondary: '#ffffff' },
  'new york xtreme': { primary: '#132a5e', secondary: '#ffffff', accent: '#ffffff' },
  paintballfit: { primary: '#bf0a30', secondary: '#ffffff', accent: '#002868' },
  'san antonio x-factor': { primary: '#14a3a3', secondary: '#1a2f6b' },
  'houston heat': { primary: '#d2232a', secondary: '#ffffff' },
};

/** A team's colors: what was saved on its page, else the starting colors for its name. */
export function teamColorsFor(name: string | undefined, saved?: TeamColors): TeamColors | undefined {
  if (saved) return saved;
  return name ? DEFAULT_TEAM_COLORS[name.toLowerCase().replace(/\s+/g, ' ').trim()] : undefined;
}

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (h: string) => {
  const [r, g, b] = rgb(h).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

/** Too alike to tell apart on the field. */
export function tooClose(a: string, b: string): boolean {
  const [x, y] = [rgb(a), rgb(b)];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) < 80;
}

/**
 * Each side's color in a match: the team's primary color, else the default. When both look alike, the
 * second team uses its secondary color, else its default.
 */
export function matchColors(base: Record<TeamKey, string>, a?: TeamColors, b?: TeamColors): Record<TeamKey, string> {
  const A = a?.primary ?? base.A;
  let B = b?.primary ?? base.B;
  if (tooClose(A, B)) B = b?.secondary && !tooClose(A, b.secondary) ? b.secondary : !tooClose(A, base.B) ? base.B : base.A;
  return { A, B };
}

/** Dark text whenever it reads well on the fill (as on the default blue and orange), else white. */
export function textOn(fill: string): string {
  return contrast(fill, '#05121c') >= 3 ? '#05121c' : '#ffffff';
}

/** Color for the arrow and shooting marks: the accent when it stands out, else black or white. */
export function inkOn(fill: string, accent?: string): string {
  if (accent && contrast(accent, fill) >= 3) return accent;
  return textOn(fill) === '#ffffff' ? '#ffffff' : '#111111';
}
