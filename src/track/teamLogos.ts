import { norm } from '../lib/names.ts';

/**
 * Logos that ship with the app (public/teams, 192 px), used when no photo was picked: the 20 pro teams of 2026, NY
 * Wrecking Crew, and Blast Camp (Goldy, Dec 23). Matched by whole name, with the names a club used before, so a club
 * that only shares a word (New Orleans Hurricanes, Baltimore Arsenal, Collision II) never gets another club's logo.
 */
const FILES: Record<string, string[]> = {
  uprising: ['Seattle Uprising', 'Uprising'],
  'atlanta-jungle-cats': ['Atlanta Jungle Cats', 'Jungle Cats'],
  'blast-camp': ['Blast Camp'],
  'chicago-aftershock': ['Chicago Aftershock', 'Aftershock'],
  'chicago-distortion': ['Chicago Distortion'],
  'ck-hurricanes': ['CK Hurricanes'],
  'detroit-infamous': ['Detroit Infamous', 'Los Angeles Infamous', 'Infamous'],
  'edmonton-impact': ['Edmonton Impact', 'Impact'],
  'houston-heat': ['Houston Heat', 'Heat'],
  'los-angeles-collision': ['Los Angeles Collision', 'LA Collision'],
  'los-angeles-ironmen': ['Los Angeles Ironmen', 'LA Ironmen', 'Ironmen'],
  'new-jersey-leverage': ['New Jersey Leverage', 'NJ Leverage', 'Leverage'],
  'new-york-wrecking-crew': ['New York Wrecking Crew', 'NY Wrecking Crew'],
  'new-york-xtreme': ['New York Xtreme', 'NY Xtreme'],
  paintballfit: ['PaintballFIT', 'Paintball FIT'],
  'perris-asg-aftermath': ['Perris ASG Aftermath', 'ASG Aftermath', 'San Diego Aftermath', 'Aftermath'],
  'red-legion': ['Red Legion', 'Moscow Red Legion'],
  'royal-city-seadogs': ['Royal City Seadogs', 'Seadogs'],
  'san-antonio-x-factor': ['San Antonio X-Factor', 'X-Factor'],
  'san-diego-dynasty': ['San Diego Dynasty', 'Dynasty'],
  'tampa-bay-damage': ['Tampa Bay Damage', 'Damage'],
  'tonton-arsenal': ['TonTon Arsenal'],
};
const BY_NAME = new Map(Object.entries(FILES).flatMap(([file, names]) => names.map((n) => [norm(n), file] as const)));
/** Logos made for a dark background; the rest read best on white. */
const DARK = new Set(['detroit-infamous', 'new-york-wrecking-crew']);

/** A team's logo file (in public/teams) and the color it sits on, or nothing when it has none. */
export function teamLogo(name: string): { file: string; bg: string } | undefined {
  const key = norm(name);
  // Any Uprising squad is ours.
  const id = BY_NAME.get(key) ?? (/\buprising\b/.test(key) ? 'uprising' : undefined);
  return id ? { file: id + '.webp', bg: DARK.has(id) ? '#000' : '#fff' } : undefined;
}
