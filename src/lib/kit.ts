/**
 * Bunkers left out of the Build picker (Goldy, Dec 20: the 2027 kit has no tall cake). Their shapes stay in the
 * library, so saved layouts that use them still open and draw them.
 */
export const NOT_IN_KIT: ReadonlySet<string> = new Set(['tallcake']);

/** Bunker types the Build picker offers: everything but the start boxes and the ones out of the kit. */
export const inPicker = (t: { id: string }) => t.id !== 'startbase' && !NOT_IN_KIT.has(t.id);

/**
 * The Build picker's order (Goldy, Dec 20): big and small of each kind side by side in the 2-wide cards,
 * then the Can and Pin. Types not named here follow, in library order.
 */
export const PICKER_ORDER = ['giantbrick', 'brick', 'giantwedge', 'wedge', 'dorito', 'babydorito', 'maya', 'temple', 'clover', 'miniwall', 'cake', 'snake', 'can', 'pin'];

export function pickerSort<T extends { id: string }>(types: T[]): T[] {
  const at = (id: string) => {
    const i = PICKER_ORDER.indexOf(id);
    return i < 0 ? PICKER_ORDER.length : i;
  };
  return types.map((t, i) => [t, i] as const).sort((a, b) => at(a[0].id) - at(b[0].id) || a[1] - b[1]).map(([t]) => t);
}
