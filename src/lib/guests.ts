/**
 * Dodgy's lock (Goldy, Dec 18): the screen asks for a name, but no name opens Dodgy. The only way in is holding
 * the Dodgy logo for 3 full seconds (10 until Dec 25), with no countdown or hint. After that, this device stays open.
 *
 * Honest limit: the code is public, so this keeps out people who wander in, not a determined coder.
 */
export const HOLD_MS = 3_000;
const ME = 'dodgy:guest';
const HELD = 'held-logo';

/** Whether someone already held the logo on this device. */
export function isOpen(store: Pick<Storage, 'getItem'>): boolean {
  try {
    return (JSON.parse(store.getItem(ME) ?? 'null') as { key?: string } | null)?.key === HELD;
  } catch {
    return false;
  }
}

/** Someone held the logo long enough: remember it on this device. */
export function letIn(store: Pick<Storage, 'setItem'>): void {
  store.setItem(ME, JSON.stringify({ key: HELD }));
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
