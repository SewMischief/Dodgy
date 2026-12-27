import { UPRISING } from '../track/uprising.ts';

/**
 * Dodgy's lock, with no passwords. For now any name opens it (Goldy, Dec 26: "allow people in for the time being").
 * With this off, only Seattle Uprising's players, coaches, and staff get in, other names get the refusals, and a device
 * that opened with another name locks again.
 */
export const ANYONE = true as boolean;

/**
 * Holding the Dodgy logo for 3 full seconds (10 until Dec 25) also opens it, with no countdown or hint. After a name or
 * a hold, this device stays open.
 */
export const HOLD_MS = 3_000;
const ME = 'dodgy:guest';
const HELD = 'held-logo';
const NAMED = 'name';

export const NAMES: readonly string[] = [...UPRISING.players, ...UPRISING.coaches, ...UPRISING.staff];

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\s+/g, ' ');

/** The Uprising name someone typed: their full name, or a first or last name only one person has. */
export function whoIs(typed: string): string | undefined {
  const t = plain(typed);
  const fits = NAMES.filter((n) => plain(n) === t || plain(n).split(' ').includes(t));
  return fits.length === 1 ? fits[0] : undefined;
}

/** Whether this device was opened before, by a name that still gets in or by holding the logo. */
export function isOpen(store: Pick<Storage, 'getItem'>, anyone = ANYONE): boolean {
  try {
    const me = JSON.parse(store.getItem(ME) ?? 'null') as { key?: string; name?: string } | null;
    return me?.key === HELD || (me?.key === NAMED && (anyone || NAMES.includes(me.name ?? '')));
  } catch {
    return false;
  }
}

/** The name this device was opened with, if it was a name and not a hold. */
export function nameTyped(store: Pick<Storage, 'getItem'>): string | undefined {
  try {
    const me = JSON.parse(store.getItem(ME) ?? 'null') as { key?: string; name?: string } | null;
    return (me?.key === NAMED && me.name) || undefined;
  } catch {
    return undefined;
  }
}

/** Remember on this device that it's open: for this name, or for whoever held the logo. */
export function letIn(store: Pick<Storage, 'setItem'>, name?: string): void {
  store.setItem(ME, JSON.stringify(name ? { key: NAMED, name } : { key: HELD }));
}

const TOLD = 'dodgy:refused';
/** Refused names one device can email Goldy in a day. */
export const TELL_MAX = 20;

/** Whether to email Goldy this refused name: each one once a day from a device, so tapping Open again sends nothing. */
export function tellRefused(store: Pick<Storage, 'getItem' | 'setItem'>, name: string, day = new Date().toDateString()): boolean {
  let names: string[] = [];
  try {
    const told = JSON.parse(store.getItem(TOLD) ?? 'null') as { day?: string; names?: string[] } | null;
    if (told?.day === day && Array.isArray(told.names)) names = told.names;
  } catch { /* unreadable: start over */ }
  const who = plain(name);
  if (names.includes(who) || names.length >= TELL_MAX) return false;
  store.setItem(TOLD, JSON.stringify({ day, names: [...names, who] }));
  return true;
}

/** What the Name box says each time, in turn (Goldy, Dec 18: "cycle through some funny refusal notices"). */
export const REFUSALS: readonly string[] = [
  "Nope. That name's been bunkered.",
  'Shot out on the break. Walk it off.',
  "The ref says that's a no.",
  "Bounce. Didn't break.",
  'That name is playing on.',
  'Penalty. One for one.',
  'Nice try. Wipe check failed.',
  'Not on the list. Not even on the layout.',
];

/** The refusal for the nth try (0, 1, 2…), going round the list. */
export const refusal = (n: number) => REFUSALS[n % REFUSALS.length];
