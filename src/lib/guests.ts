/**
 * Dodgy's guest list (Goldy's pick Name-A, Dec 17): only names Goldy has approved open Dodgy. Each person types
 * their name once per device, no password, and that name is who they are in Dodgy.
 *
 * The names are kept here only as stretched hashes (see nameKey), so the list isn't sitting in plain sight in the
 * public code. To add someone: run `node scripts/guest-key.mjs "Their Name"` and add the line it prints.
 * Goldy keeps the plain list of names.
 *
 * Honest limit: the code is public, so this keeps out people who wander in, not a determined coder.
 */
export const GUESTS: readonly string[] = [
  '2f2e2fa2afbf9d246df0b12fc1ed7e2a42b830abff264d29169c2ffaf8d11e66', // Goldy
];

export const GUEST_SALT = 'dodgy-guest-v1';
export const GUEST_ROUNDS = 210_000;
const ME = 'dodgy:guest';
/** Goldy's back door (Dec 18): holding the Dodgy logo on the lock for 10 full seconds lets you in, no name needed. */
export const HOLD_MS = 10_000;
const HELD = 'held-logo';

/** Case, extra spaces, and spaces at the ends don't matter: "Nick  Last " is "nick last". */
export const plainName = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

/** A name, stretched (PBKDF2, SHA-256) so the list is slow to guess from. */
export async function nameKey(name: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(plainName(name)), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(GUEST_SALT), iterations: GUEST_ROUNDS }, key, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export interface Guest {
  key: string;
  name: string;
}

/** Who is signed in on this device, if they're still on the list (taking a name off the list locks them out). */
export function signedIn(store: Pick<Storage, 'getItem'>, list: readonly string[] = GUESTS): Guest | null {
  try {
    const g = JSON.parse(store.getItem(ME) ?? 'null') as Guest | null;
    return g && (list.includes(g.key) || g.key === HELD) ? g : null;
  } catch {
    return null;
  }
}

/** Checks a name against the list; on a match, remembers it on this device. */
export async function signIn(name: string, store: Pick<Storage, 'setItem'>, list: readonly string[] = GUESTS): Promise<Guest | null> {
  const key = await nameKey(name);
  if (!list.includes(key)) return null;
  const g = { key, name: name.trim().replace(/\s+/g, ' ') };
  store.setItem(ME, JSON.stringify(g));
  return g;
}

/** The back door: someone held the logo for 10 seconds. Remembered on this device like a name. */
export function letIn(store: Pick<Storage, 'setItem'>): Guest {
  const g = { key: HELD, name: '' };
  store.setItem(ME, JSON.stringify(g));
  return g;
}
