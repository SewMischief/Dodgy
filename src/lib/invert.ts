/**
 * Inverted controls (Goldy, Dec 27): each one flips by itself, all off until turned on, and kept on this device.
 * Looking counts in the 3D view and in Play (whose Settings has the same two); the sticks are the 3D view's.
 */
const KEY = 'dodgy:invert';

export const INVERTS = [
  { key: 'lookY', label: 'Look up and down' },
  { key: 'lookX', label: 'Look left and right' },
  { key: 'moveY', label: 'Move ahead and back' },
  { key: 'moveX', label: 'Move left and right' },
  { key: 'height', label: 'Height stick' },
] as const;
export type InvertKey = (typeof INVERTS)[number]['key'];

type Inverts = Partial<Record<InvertKey, boolean>>;
const read = (): Inverts => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {};
  } catch {
    return {};
  }
};
// Read at first use, never as this file loads: Field Day's saves get their own names only after its imports have run.
let on: Inverts | undefined;
const now = (): Inverts => (on ??= read());
// Play is a page of its own, so a change made there (or in another tab) arrives this way.
if (typeof window !== 'undefined') window.addEventListener('storage', () => (on = undefined));

export const inverted = (k: InvertKey): boolean => now()[k] === true;

/** Which way a control goes: -1 while it's inverted. */
export const sign = (k: InvertKey): 1 | -1 => (inverted(k) ? -1 : 1);

export function setInverted(k: InvertKey, v: boolean) {
  on = { ...now(), [k]: v };
  try {
    localStorage.setItem(KEY, JSON.stringify(on));
  } catch {
    /* private mode */
  }
}
