/**
 * Bunkers left out of the Build picker (Goldy, Dec 20: the 2027 kit has no tall cake). Their shapes stay in the
 * library, so saved layouts that use them still open and draw them.
 */
export const NOT_IN_KIT: ReadonlySet<string> = new Set(['tallcake']);

/** Bunker types the Build picker offers: everything but the start boxes and the ones out of the kit. */
export const inPicker = (t: { id: string }) => t.id !== 'startbase' && !NOT_IN_KIT.has(t.id);
