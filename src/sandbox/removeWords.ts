/** What the menu and the "are you sure" say. Field Day's built-in examples start over instead of being deleted. */
export function removeWords(name: string, example: boolean): { menu: string; title: string; message: string; ok: string } {
  return example
    ? { menu: 'Start this field over', title: 'Start over?', message: `“${name}” goes back to how it came. Your changes to it are removed.`, ok: 'Start over' }
    : { menu: 'Delete this field', title: 'Delete field?', message: `“${name}” will be removed from this device.`, ok: 'Delete' };
}
